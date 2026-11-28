"""Test fixtures. External services (OpenAQ, Open-Meteo, Gemini) are replaced with
mocks that follow the documented response schemas, so the real service code runs."""
import dataclasses
import os
import tempfile
from datetime import datetime, timedelta, timezone

# Must be set BEFORE importing the backend (config reads env at import time).
_TMP = tempfile.mkdtemp()
os.environ["OPENAQ_API_KEY"] = "test-openaq-key"
os.environ["GEMINI_API_KEY"] = "test-gemini-key"
os.environ["DATABASE_PATH"] = os.path.join(_TMP, "test.db")
os.environ["FRONTEND_ORIGINS"] = "http://localhost:5173"

import httpx  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402
from backend.services import aqi_service, gemini_service, geocoding  # noqa: E402


def iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def dtobj(dt):
    return {"utc": iso(dt), "local": (dt + timedelta(hours=5, minutes=30)).strftime("%Y-%m-%dT%H:%M:%S+05:30")}


class FakeWorld:
    """Configurable mock of the three HTTP services."""

    def __init__(self):
        self.reset()

    def reset(self):
        self.now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        self.openaq_calls: list[httpx.Request] = []
        self.openaq_status: int | None = None          # force an error status
        self.latest_age_hours = 1                        # age of the newest observation
        self.hours_available = 24                       # hourly points returned per sensor
        self.pm25 = 100.0                                # ug/m3 for every hourly point
        self.pm10 = 180.0
        self.no2 = 60.0
        self.stale_station_only = False
        self.geocode_results: dict[str, list[dict]] = {
            "delhi": [{"name": "Delhi", "admin1": "Delhi", "country_code": "IN", "latitude": 28.65, "longitude": 77.23, "timezone": "Asia/Kolkata", "population": 11000000}],
            "mumbai": [{"name": "Mumbai", "admin1": "Maharashtra", "country_code": "IN", "latitude": 19.07, "longitude": 72.88}],
            "gurugram": [{"name": "Gurugram", "admin1": "Haryana", "country_code": "IN", "latitude": 28.46, "longitude": 77.03}],
        }

    # ---- OpenAQ pieces
    def _locations(self):
        fresh_dt = self.now - timedelta(hours=self.latest_age_hours)
        old_dt = self.now - timedelta(days=40)
        sensors_full = [
            {"id": 11, "name": "pm25 µg/m³", "parameter": {"id": 2, "name": "pm25", "units": "µg/m³", "displayName": "PM2.5"}},
            {"id": 12, "name": "pm10 µg/m³", "parameter": {"id": 1, "name": "pm10", "units": "µg/m³", "displayName": "PM10"}},
            {"id": 13, "name": "no2 µg/m³", "parameter": {"id": 7, "name": "no2", "units": "µg/m³", "displayName": "NO₂"}},
        ]
        base = {"timezone": "Asia/Kolkata", "country": {"id": 9, "code": "IN", "name": "India"},
                "owner": {"id": 1, "name": "CPCB"}, "provider": {"id": 5, "name": "CPCB via Test"},
                "isMobile": False, "instruments": [], "licenses": [{"id": 1, "name": "CC BY 4.0", "attribution": {"name": "CPCB", "url": None}}]}
        locs = [
            {**base, "id": 100, "name": "Old Station", "locality": "Delhi", "isMonitor": True,
             "sensors": sensors_full, "coordinates": {"latitude": 28.64, "longitude": 77.22},
             "datetimeFirst": dtobj(old_dt), "datetimeLast": dtobj(old_dt)},
            {**base, "id": 200, "name": "Mobile Thing", "locality": "Delhi", "isMonitor": False, "isMobile": True,
             "sensors": sensors_full[:1], "coordinates": {"latitude": 28.65, "longitude": 77.23},
             "datetimeFirst": dtobj(fresh_dt), "datetimeLast": dtobj(fresh_dt)},
        ]
        if not self.stale_station_only:
            locs.append({**base, "id": 300, "name": "Anand Vihar", "locality": "Delhi", "isMonitor": True,
                         "sensors": sensors_full, "coordinates": {"latitude": 28.65, "longitude": 77.31},
                         "datetimeFirst": dtobj(old_dt), "datetimeLast": dtobj(fresh_dt)})
        return locs

    def _latest(self, loc_id):
        if loc_id != 300:
            return []
        t = dtobj(self.now - timedelta(hours=self.latest_age_hours))
        return [{"datetime": t, "value": self.pm25, "coordinates": {"latitude": 28.65, "longitude": 77.31}, "sensorsId": 11, "locationsId": 300},
                {"datetime": t, "value": self.pm10, "coordinates": {"latitude": 28.65, "longitude": 77.31}, "sensorsId": 12, "locationsId": 300},
                {"datetime": t, "value": self.no2, "coordinates": {"latitude": 28.65, "longitude": 77.31}, "sensorsId": 13, "locationsId": 300}]

    def _rows(self, sensor_id, count, step_hours):
        meta = {11: ("pm25", self.pm25), 12: ("pm10", self.pm10), 13: ("no2", self.no2)}[sensor_id]
        rows = []
        for i in range(count):
            end = self.now - timedelta(hours=i * step_hours)
            start = end - timedelta(hours=step_hours)
            rows.append({"value": meta[1], "flagInfo": {"hasFlags": False},
                         "parameter": {"id": 1, "name": meta[0], "units": "µg/m³", "displayName": meta[0]},
                         "period": {"label": "1hour", "interval": "01:00:00", "datetimeFrom": dtobj(start), "datetimeTo": dtobj(end)}})
        return rows

    def handler(self, request: httpx.Request) -> httpx.Response:
        host, path = request.url.host, request.url.path
        if host == "geocoding-api.open-meteo.com":
            name = request.url.params.get("name", "").lower()
            assert request.url.params.get("countryCode") == "IN"
            return httpx.Response(200, json={"results": self.geocode_results.get(name, [])} if name in self.geocode_results else {})
        assert host == "api.openaq.org", host
        assert request.headers.get("X-API-Key") == "test-openaq-key"
        self.openaq_calls.append(request)
        if self.openaq_status:
            return httpx.Response(self.openaq_status, json={"detail": "forced"})
        if path == "/v3/locations":
            assert request.url.params["coordinates"].count(",") == 1
            assert int(request.url.params["radius"]) <= 25000
            return httpx.Response(200, json={"meta": {}, "results": self._locations()})
        if path.startswith("/v3/locations/") and path.endswith("/latest"):
            return httpx.Response(200, json={"meta": {}, "results": self._latest(int(path.split("/")[3]))})
        if path.startswith("/v3/sensors/") and path.endswith("/hours"):
            sid = int(path.split("/")[3])
            n = min(self.hours_available, 100)
            return httpx.Response(200, json={"meta": {}, "results": self._rows(sid, min(n, int(request.url.params.get("limit", 100))), 1)})
        if path.startswith("/v3/sensors/") and path.endswith("/days"):
            sid = int(path.split("/")[3])
            return httpx.Response(200, json={"meta": {}, "results": self._rows(sid, 14, 24)})
        return httpx.Response(404, json={"detail": "not found"})


class FakeGemini:
    """Stands in for genai.Client; returns schema-shaped JSON and records prompts."""

    def __init__(self):
        self.calls = []
        self.fail_with = None

        outer = self

        class _Models:
            async def generate_content(self, model, contents, config):
                outer.calls.append({"model": model, "contents": contents, "config": config})
                if outer.fail_with:
                    raise outer.fail_with
                schema = config.response_schema.__name__
                text = {
                    "RecommendationResult": '{"summary":"Test summary","data_basis_note":"Based on live data.","recommendations":[{"action":"Use a mask outdoors","reason":"PM2.5 is high","expected_benefit":"Lower exposure","basis":"live_measurement","priority":"high"}]}',
                    "ChatAnswer": '{"answer":"Test answer","used_live_data":true,"follow_up_questions":["Q1","Q2"]}',
                    "CommuteResult": '{"summary":"Take the metro","options":[{"mode":"Metro","suitability":"recommended","why":"Fewer vehicles","tips":["Travel off-peak"],"basis":"general_guidance"}],"trip_chaining_tips":["Combine errands"],"exposure_note":"Avoid busy roads","environmental_note":"Fewer cars means less traffic pollution"}',
                    "IndoorResult": '{"summary":"Indoor summary","topics":[{"topic":"Ventilation","advice":"Ventilate briefly","why":"Dilutes indoor pollutants","basis":"general_guidance"}],"myth_note":"Houseplants do not reliably purify air"}',
                }[schema]

                class R:
                    pass

                r = R()
                r.text = text
                return r

        class _Aio:
            models = _Models()

        self.aio = _Aio()


@pytest.fixture()
def world(monkeypatch):
    w = FakeWorld()
    transport = httpx.MockTransport(w.handler)
    monkeypatch.setattr(aqi_service, "_TRANSPORT", transport)
    monkeypatch.setattr(geocoding, "_TRANSPORT", transport)
    aqi_service.clear_cache()
    yield w
    aqi_service.clear_cache()


@pytest.fixture()
def gemini(monkeypatch):
    fake = FakeGemini()
    monkeypatch.setattr(gemini_service, "_client", lambda: fake)
    return fake


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def no_keys(monkeypatch):
    for mod in (aqi_service, gemini_service):
        monkeypatch.setattr(mod, "settings", dataclasses.replace(mod.settings, openaq_api_key="", gemini_api_key=""))
