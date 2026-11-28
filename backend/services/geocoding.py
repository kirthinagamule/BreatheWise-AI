"""Place search for Indian cities/localities using the Open-Meteo Geocoding API
(free, no API key). Docs: https://open-meteo.com/en/docs/geocoding-api
"""
from __future__ import annotations

import math

import httpx

from backend.config import settings
from backend.services.errors import NotFoundError, UpstreamError

# Tests can inject an httpx.MockTransport here.
_TRANSPORT: httpx.AsyncBaseTransport | None = None


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=httpx.Timeout(10.0), transport=_TRANSPORT)


def _shape(item: dict) -> dict:
    return {
        "name": item.get("name"),
        "admin1": item.get("admin1"),
        "admin2": item.get("admin2"),
        "country_code": item.get("country_code"),
        "latitude": item.get("latitude"),
        "longitude": item.get("longitude"),
        "timezone": item.get("timezone"),
        "population": item.get("population"),
    }


async def _query(name: str, count: int) -> list[dict]:
    params = {"name": name, "count": count, "language": "en", "format": "json", "countryCode": "IN"}
    try:
        async with _client() as client:
            resp = await client.get(settings.geocoding_url, params=params)
    except httpx.HTTPError as exc:
        raise UpstreamError(f"Could not reach the place-search service: {exc.__class__.__name__}") from exc
    if resp.status_code != 200:
        raise UpstreamError(f"Place-search service returned HTTP {resp.status_code}.")
    return [_shape(r) for r in (resp.json().get("results") or []) if r.get("country_code") == "IN"]


async def search_places(query: str, count: int = 6) -> list[dict]:
    """Search Indian places. Falls back to the text before a comma if nothing matches."""
    query = query.strip()
    if len(query) < 2:
        return []
    results = await _query(query, count)
    if not results and "," in query:
        results = await _query(query.split(",")[0].strip(), count)
    return results


async def resolve_place(query: str) -> dict:
    results = await search_places(query, count=5)
    if not results:
        raise NotFoundError(f"I couldn't find an Indian place called '{query}'. Try a nearby city name.")
    return results[0]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Straight-line (great-circle) distance in km - NOT road distance."""
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = p2 - p1
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))
