"""Live air-quality retrieval from OpenAQ API v3 (https://docs.openaq.org).

Facts this module relies on (verified against the official docs):
  * Auth: header  X-API-Key: <key>   (free key from explore.openaq.org)
  * GET /v3/locations?coordinates=lat,lon&radius=<=25000   -> stations + sensors
  * GET /v3/locations/{id}/latest                          -> latest value per sensor
  * GET /v3/sensors/{id}/hours?datetime_from&datetime_to   -> hourly averages
  * GET /v3/sensors/{id}/days                              -> daily averages
  * Timestamps are ISO-8601 and are time-ENDING; each datetime has {utc, local}.
  * Free rate limit: 60 requests/minute, 2,000/hour  -> we cache results.
OpenAQ does not publish an AQI, only concentrations, so the AQI here is computed
with the CPCB NAQI method in naqi.py and is labelled as calculated.
"""
from __future__ import annotations

import asyncio
import time
from datetime import datetime, timedelta, timezone
from statistics import mean

import httpx

from backend.config import settings
from backend.services import naqi
from backend.services.errors import (
    NotConfiguredError,
    NotFoundError,
    RateLimitedError,
    UpstreamError,
)
from backend.services.geocoding import haversine_km, resolve_place

# Tests can inject an httpx.MockTransport here.
_TRANSPORT: httpx.AsyncBaseTransport | None = None

_cache: dict[str, tuple[float, dict]] = {}
_station_ctx: dict[str, dict] = {}

DISPLAY_NAMES = {
    "pm25": "PM2.5", "pm10": "PM10", "pm1": "PM1", "no2": "NO₂", "no": "NO", "nox": "NOx",
    "so2": "SO₂", "o3": "O₃", "co": "CO", "nh3": "NH₃", "pb": "Pb", "bc": "Black carbon",
}
SOURCE = {
    "name": "OpenAQ",
    "url": "https://openaq.org",
    "note": "Observations are aggregated by OpenAQ from the station owner/provider shown below. "
            "Check the provider's licence before commercial reuse.",
}


# ----------------------------------------------------------------- helpers
def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=settings.openaq_base_url,
        headers={"X-API-Key": settings.openaq_api_key, "Accept": "application/json"},
        timeout=httpx.Timeout(20.0, connect=10.0),
        transport=_TRANSPORT,
    )


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _utc(obj: dict | None) -> str | None:
    return (obj or {}).get("utc")


async def _get(client: httpx.AsyncClient, path: str, params: dict | None = None) -> dict:
    try:
        resp = await client.get(path, params=params)
    except httpx.TimeoutException as exc:
        raise UpstreamError("OpenAQ took too long to respond. Please try again.") from exc
    except httpx.HTTPError as exc:
        raise UpstreamError(f"Could not reach OpenAQ ({exc.__class__.__name__}).") from exc
    if resp.status_code in (401, 403):
        raise UpstreamError("OpenAQ rejected the API key. Check OPENAQ_API_KEY in your .env file.")
    if resp.status_code == 429:
        raise RateLimitedError("OpenAQ rate limit reached (free plan: 60/min). Wait a minute and retry.")
    if resp.status_code == 404:
        raise NotFoundError("OpenAQ has no data for that request.")
    if resp.status_code == 422:
        raise UpstreamError("OpenAQ rejected the request parameters.")
    if resp.status_code != 200:
        raise UpstreamError(f"OpenAQ returned HTTP {resp.status_code}.")
    try:
        return resp.json()
    except ValueError as exc:
        raise UpstreamError("OpenAQ returned an unreadable response.") from exc


def _cache_get(key: str) -> dict | None:
    hit = _cache.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    return None


def _cache_set(key: str, value: dict) -> None:
    _cache[key] = (time.time() + settings.aqi_cache_seconds, value)


def clear_cache() -> None:
    _cache.clear()
    _station_ctx.clear()


def _require_key() -> None:
    if not settings.openaq_api_key:
        raise NotConfiguredError(
            "OPENAQ_API_KEY is not set. Create a free key at https://explore.openaq.org/register "
            "and add it to your .env file."
        )


# ------------------------------------------------------- station selection
def _sensor_params(loc: dict) -> dict[int, dict]:
    out = {}
    for s in loc.get("sensors") or []:
        p = s.get("parameter") or {}
        if s.get("id") is not None and p.get("name"):
            out[s["id"]] = {"parameter": p["name"], "units": p.get("units"),
                            "display_name": p.get("displayName") or DISPLAY_NAMES.get(p["name"], p["name"])}
    return out


def _rank_candidates(locations: list[dict], lat: float, lon: float, now: datetime):
    """Return (fresh_ranked, all_summaries). Prefers reference monitors, then nearest."""
    fresh, summaries = [], []
    max_age = timedelta(hours=settings.aqi_max_age_hours)
    for loc in locations:
        coords = loc.get("coordinates") or {}
        if coords.get("latitude") is None or coords.get("longitude") is None:
            continue
        dist = haversine_km(lat, lon, coords["latitude"], coords["longitude"])
        params = {v["parameter"] for v in _sensor_params(loc).values()}
        last = _parse_dt(_utc(loc.get("datetimeLast")))
        is_fresh = bool(last and now - last <= max_age)
        summaries.append({
            "id": loc.get("id"), "name": loc.get("name"), "distance_km": round(dist, 1),
            "last_updated_utc": _utc(loc.get("datetimeLast")), "fresh": is_fresh,
            "is_monitor": bool(loc.get("isMonitor")), "is_mobile": bool(loc.get("isMobile")),
            "parameters": sorted(params),
            "provider": (loc.get("provider") or {}).get("name"),
        })
        if loc.get("isMobile") or not is_fresh or not ({"pm25", "pm10"} & params):
            continue
        fresh.append((not loc.get("isMonitor"), dist, loc))
    fresh.sort(key=lambda t: (t[0], t[1]))
    summaries.sort(key=lambda s: s["distance_km"])
    return [t[2] for t in fresh], summaries


# --------------------------------------------------------- station details
async def _hours(client, sensor_id: int, start: datetime, end: datetime, limit: int = 100) -> list[dict]:
    data = await _get(client, f"/sensors/{sensor_id}/hours", {
        "datetime_from": _iso(start), "datetime_to": _iso(end), "limit": limit})
    return data.get("results") or []


def _point_time(row: dict) -> datetime | None:
    """Time-ending timestamp of an hourly/daily row."""
    period = row.get("period") or {}
    return _parse_dt(_utc(period.get("datetimeTo"))) or _parse_dt(_utc(row.get("datetime")))


async def _evaluate_station(client, loc: dict, now: datetime, query_lat: float, query_lon: float) -> dict:
    sensors = _sensor_params(loc)
    latest_data = await _get(client, f"/locations/{loc['id']}/latest", {"limit": 100})

    # newest latest-reading per parameter (a station can have duplicate sensors)
    best: dict[str, dict] = {}
    for row in latest_data.get("results") or []:
        sid = row.get("sensorsId")
        meta = sensors.get(sid)
        value = row.get("value")
        if meta is None or value is None or value < 0:
            continue
        ts = _parse_dt(_utc(row.get("datetime")))
        if ts is None:
            continue
        cur = best.get(meta["parameter"])
        if cur is None or ts > cur["ts"]:
            best[meta["parameter"]] = {"sensor_id": sid, "value": value, "ts": ts, "row": row, **meta}

    max_age = timedelta(hours=settings.aqi_max_age_hours)
    sem = asyncio.Semaphore(4)

    async def averages(param: str, info: dict) -> tuple[str, dict]:
        window_h, min_count = naqi.AVERAGING[param]
        if now - info["ts"] > max_age:
            return param, {"reason": "latest reading is too old"}
        async with sem:
            rows = await _hours(client, info["sensor_id"], now - timedelta(hours=window_h + 2), now)
        cutoff = now - timedelta(hours=window_h)
        vals = []
        for r in rows:
            ts, v = _point_time(r), r.get("value")
            if ts is None or v is None or ts <= cutoff or ts > now + timedelta(minutes=5):
                continue
            conv = naqi.to_naqi_units(param, v, (r.get("parameter") or {}).get("units") or info["units"])
            if conv is not None:
                vals.append(conv)
        if len(vals) < min_count:
            return param, {"count": len(vals), "reason": f"only {len(vals)} of the last {window_h} hourly values available (need {min_count})"}
        avg = mean(vals)
        return param, {"avg": avg, "count": len(vals), "sub_index": naqi.sub_index(param, avg)}

    tasks = [averages(p, info) for p, info in best.items() if p in naqi.NAQI_PARAMETERS]
    avg_results = dict(await asyncio.gather(*tasks)) if tasks else {}

    pollutants = []
    for param, info in sorted(best.items(), key=lambda kv: (kv[0] not in ("pm25", "pm10"), kv[0])):
        avg = avg_results.get(param, {})
        window_h = naqi.AVERAGING.get(param, (None, None))[0]
        sub = avg.get("sub_index")
        pollutants.append({
            "parameter": param,
            "display_name": info["display_name"],
            "units": info["units"],
            "latest_value": round(info["value"], 3),
            "observed_at_utc": _utc(info["row"].get("datetime")),
            "observed_at_local": (info["row"].get("datetime") or {}).get("local"),
            "avg_value": round(avg["avg"], 2) if "avg" in avg else None,
            "avg_units": "mg/m³" if param == "co" else "µg/m³",
            "avg_hours": window_h,
            "avg_hours_available": avg.get("count"),
            "sub_index": sub,
            "sub_index_category": naqi.category_for(sub).label if sub is not None else None,
            "note": avg.get("reason"),
            "used_for_aqi": sub is not None,
        })

    sub_indices = {p["parameter"]: p["sub_index"] for p in pollutants if p["sub_index"] is not None}
    overall = naqi.overall_index(sub_indices)
    newest = max((i["ts"] for i in best.values()), default=None)
    coords = loc.get("coordinates") or {}
    licenses = loc.get("licenses") or []
    return {
        "loc": loc, "pollutants": pollutants, "overall": overall, "newest": newest,
        "sensor_map": {p: {"id": i["sensor_id"], "units": i["units"]} for p, i in best.items()},
        "station": {
            "id": loc.get("id"), "name": loc.get("name"), "locality": loc.get("locality"),
            "provider": (loc.get("provider") or {}).get("name"),
            "owner": (loc.get("owner") or {}).get("name"),
            "is_reference_monitor": bool(loc.get("isMonitor")),
            "latitude": coords.get("latitude"), "longitude": coords.get("longitude"),
            "distance_km": round(haversine_km(query_lat, query_lon, coords.get("latitude"), coords.get("longitude")), 1),
            "timezone": loc.get("timezone"),
            "license": (licenses[0].get("name") if licenses else None),
            "attribution": ((licenses[0].get("attribution") or {}).get("name") if licenses else None),
        },
    }


# ------------------------------------------------------------ public API
def _status_for(newest: datetime | None, now: datetime) -> tuple[str, str]:
    if newest is None:
        return "unavailable", "No recent readings are available from nearby stations."
    age_h = (now - newest).total_seconds() / 3600
    if age_h <= settings.aqi_delayed_after_hours:
        return "live", "Recent observation from OpenAQ."
    if age_h <= settings.aqi_max_age_hours:
        return "delayed", f"This station's latest reading is {age_h:.1f} hours old. Treat it as indicative only."
    return "stale", f"This station's latest reading is {age_h / 24:.1f} days old, so it is not current."


async def get_air_quality(city: str, refresh: bool = False, place: dict | None = None) -> dict:
    """Current air quality near an Indian city, computed from real OpenAQ observations."""
    _require_key()
    place = place or await resolve_place(city)
    lat, lon = place["latitude"], place["longitude"]
    key = f"{lat:.3f},{lon:.3f}"
    if not refresh and (hit := _cache_get(key)):
        return {**hit, "cached": True}

    now = datetime.now(timezone.utc)
    async with _client() as client:
        data = await _get(client, "/locations", {
            "coordinates": f"{lat:.4f},{lon:.4f}", "radius": 25000, "limit": 100})
        locations = data.get("results") or []
        candidates, summaries = _rank_candidates(locations, lat, lon, now)

        chosen = None
        for loc in candidates[:3]:  # bounded to protect the rate limit
            result = await _evaluate_station(client, loc, now, lat, lon)
            if chosen is None:
                chosen = result
            if result["overall"]["value"] is not None:
                chosen = result
                break

    base = {
        "query": city,
        "place": {k: place.get(k) for k in ("name", "admin1", "country_code", "latitude", "longitude")},
        "source": SOURCE,
        "fetched_at": _iso(now),
        "nearby_stations": summaries[:8],
        "cached": False,
        "methodology": "AQI is calculated by BreatheWise AI from OpenAQ concentrations using the India CPCB "
                       "National AQI method (24-h averages for PM/NO₂/SO₂/NH₃, 8-h for O₃/CO).",
    }

    if chosen is None:
        if not locations:
            reason = (f"OpenAQ lists no monitoring stations within 25 km of {place['name']}. "
                      "Try a larger nearby city.")
        else:
            reason = (f"Stations exist near {place['name']}, but none has a recent PM2.5/PM10 reading "
                      f"(within {settings.aqi_max_age_hours:g} hours). Data is unavailable rather than guessed.")
        result = {**base, "status": "unavailable", "status_message": reason, "aqi": None,
                  "aqi_unavailable_reason": reason, "station": None, "pollutants": [], "observed_at": None}
        _cache_set(key, result)
        return result

    status, status_msg = _status_for(chosen["newest"], now)
    overall = chosen["overall"]
    aqi = None
    unavailable_reason = None
    if overall["value"] is not None and status in ("live", "delayed"):
        cat = naqi.category_for(overall["value"])
        aqi = {"value": overall["value"], "category": cat.label, "color": cat.color,
               "method": overall["method"], "dominant_pollutant": overall["dominant"],
               "dominant_display": DISPLAY_NAMES.get(overall["dominant"], overall["dominant"]),
               "official": overall["official"], "note": overall["note"]}
    else:
        unavailable_reason = overall["note"] if overall["value"] is None else status_msg
        if overall["value"] is None:
            unavailable_reason = (
                "An AQI could not be calculated: this station does not have enough recent hourly "
                "PM2.5/PM10 data (the CPCB method needs 16 of the last 24 hours). Raw readings are shown below.")

    result = {**base, "status": status, "status_message": status_msg, "aqi": aqi,
              "aqi_unavailable_reason": unavailable_reason,
              "station": chosen["station"], "pollutants": chosen["pollutants"],
              "observed_at": _iso(chosen["newest"]) if chosen["newest"] else None}
    _station_ctx[key] = {"sensors": chosen["sensor_map"], "station": chosen["station"], "fetched": now}
    _cache_set(key, result)
    return result


async def get_trends(city: str, refresh: bool = False) -> dict:
    """Hourly (48 h) and daily (14 d) PM2.5/PM10 history for the station chosen for `city`."""
    _require_key()
    current = await get_air_quality(city, refresh=refresh)
    place = current["place"]
    key = f"{place['latitude']:.3f},{place['longitude']:.3f}"
    trend_key = f"trend:{key}"
    if not refresh and (hit := _cache_get(trend_key)):
        return {**hit, "cached": True}

    ctx = _station_ctx.get(key)
    empty = {"city": city, "place": place, "station": current.get("station"), "source": SOURCE,
             "hourly": [], "daily": [], "available": False, "cached": False}
    if not ctx:
        return {**empty, "reason": current.get("aqi_unavailable_reason") or current.get("status_message")}

    now = datetime.now(timezone.utc)
    wanted = [p for p in ("pm25", "pm10") if p in ctx["sensors"]]
    if not wanted:
        return {**empty, "reason": "This station does not report PM2.5 or PM10 history."}

    async with _client() as client:
        async def fetch(param: str):
            sid = ctx["sensors"][param]["id"]
            units = ctx["sensors"][param]["units"]
            hrs = await _hours(client, sid, now - timedelta(hours=48), now, limit=100)
            days_raw = await _get(client, f"/sensors/{sid}/days", {
                "datetime_from": _iso(now - timedelta(days=14)), "datetime_to": _iso(now), "limit": 100})
            return param, units, hrs, days_raw.get("results") or []

        fetched = await asyncio.gather(*[fetch(p) for p in wanted])

    hourly: dict[str, dict] = {}
    daily: dict[str, dict] = {}
    for param, units, hrs, days in fetched:
        for r in hrs:
            ts, v = _point_time(r), r.get("value")
            conv = naqi.to_naqi_units(param, v, (r.get("parameter") or {}).get("units") or units) if v is not None else None
            if ts is None or conv is None:
                continue
            row = hourly.setdefault(_iso(ts), {"time_utc": _iso(ts), "time_local": _utc_local(r)})
            row[param] = round(conv, 2)
        for r in days:
            period = r.get("period") or {}
            start_local = (period.get("datetimeFrom") or {}).get("local") or ""
            v = r.get("value")
            conv = naqi.to_naqi_units(param, v, (r.get("parameter") or {}).get("units") or units) if v is not None else None
            if not start_local or conv is None:
                continue
            day = start_local[:10]
            row = daily.setdefault(day, {"date": day})
            row[param] = round(conv, 2)
            row[f"{param}_sub_index"] = naqi.sub_index(param, conv)

    hourly_list = sorted(hourly.values(), key=lambda r: r["time_utc"])
    daily_list = sorted(daily.values(), key=lambda r: r["date"])
    available = bool(hourly_list or daily_list)
    result = {**empty, "hourly": hourly_list, "daily": daily_list, "available": available,
              "reason": None if available else "OpenAQ returned no recent hourly or daily history for this station.",
              "fetched_at": _iso(now),
              "notes": "Hourly points are time-ending hourly averages. Daily values are OpenAQ daily averages "
                       "(local time); the sub-index uses the CPCB NAQI bands applied to that daily average."}
    _cache_set(trend_key, result)
    return result


def _utc_local(row: dict) -> str | None:
    return ((row.get("period") or {}).get("datetimeTo") or {}).get("local")


def summarize_for_ai(air: dict | None) -> str:
    """Plain-text snapshot of measured facts passed to Gemini. Contains only real data."""
    if not air:
        return "LIVE AIR QUALITY: no measurement was fetched. Do not state any current pollution numbers."
    place = air.get("place") or {}
    lines = [f"Location: {place.get('name')}, {place.get('admin1') or ''}".strip(", ")]
    lines.append(f"Data status: {air.get('status')} - {air.get('status_message')}")
    st = air.get("station")
    if st:
        lines.append(f"Monitoring station: {st['name']} (provider: {st.get('provider')}, "
                     f"{st.get('distance_km')} km from city centre)")
        lines.append(f"Observation time (UTC): {air.get('observed_at')}")
    aqi = air.get("aqi")
    if aqi:
        lines.append(f"Calculated AQI (India NAQI method): {aqi['value']} - {aqi['category']} "
                     f"(dominant: {aqi['dominant_display']}; method: {aqi['method']}; "
                     f"{'full NAQI' if aqi['official'] else 'particulate-only, not a full NAQI'})")
    else:
        lines.append(f"AQI: not available. Reason: {air.get('aqi_unavailable_reason')}")
    for p in air.get("pollutants") or []:
        avg = f", {p['avg_hours']}h average {p['avg_value']} {p['avg_units']}" if p.get("avg_value") is not None else ""
        lines.append(f"- {p['display_name']}: latest {p['latest_value']} {p['units']}{avg}"
                     + (f", sub-index {p['sub_index']} ({p['sub_index_category']})" if p.get("sub_index") is not None else ""))
    return "LIVE AIR QUALITY (measured, from OpenAQ):\n" + "\n".join(lines)
