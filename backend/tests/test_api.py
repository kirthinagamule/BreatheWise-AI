"""API tests: real route + service code, mocked OpenAQ / Open-Meteo / Gemini HTTP."""


# ------------------------------------------------------------------ health
def test_health_reports_config_without_leaking_keys(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok" and body["openaq_configured"] and body["gemini_configured"]
    assert "test-openaq-key" not in r.text and "test-gemini-key" not in r.text


def test_cors_preflight_allows_frontend_origin(client):
    r = client.options("/api/profile", headers={
        "Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,x-profile-id"})
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


# ------------------------------------------------------------- air quality
def test_air_quality_live_happy_path(client, world):
    r = client.get("/api/air-quality", params={"city": "Delhi"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["status"] == "live"
    assert d["station"]["name"] == "Anand Vihar"          # fresh reference monitor chosen
    assert d["station"]["provider"] == "CPCB via Test"
    assert d["source"]["name"] == "OpenAQ"
    assert d["aqi"]["value"] == 233 and d["aqi"]["category"] == "Poor"   # PM2.5 24h avg 100 -> 233
    assert d["aqi"]["method"] == "naqi" and d["aqi"]["dominant_pollutant"] == "pm25"
    assert d["observed_at"] is not None
    params = {p["parameter"]: p for p in d["pollutants"]}
    assert set(params) == {"pm25", "pm10", "no2"}
    assert params["pm25"]["avg_hours_available"] >= 16 and params["pm25"]["sub_index"] == 233
    assert d["guidance"]["basis"] == "live_measurement"
    assert d["guidance"]["windows"]["state"] == "closed"
    assert any(s["name"] == "Old Station" and not s["fresh"] for s in d["nearby_stations"])


def test_air_quality_is_cached_and_refresh_bypasses(client, world):
    client.get("/api/air-quality", params={"city": "Delhi"})
    n = len(world.openaq_calls)
    r2 = client.get("/api/air-quality", params={"city": "Delhi"})
    assert r2.json()["cached"] is True and len(world.openaq_calls) == n
    r3 = client.get("/api/air-quality", params={"city": "Delhi", "refresh": "true"})
    assert r3.json()["cached"] is False and len(world.openaq_calls) > n


def test_no_fresh_station_is_reported_as_unavailable_not_guessed(client, world):
    world.stale_station_only = True
    d = client.get("/api/air-quality", params={"city": "Delhi"}).json()
    assert d["status"] == "unavailable" and d["aqi"] is None and d["pollutants"] == []
    assert "unavailable rather than guessed" in d["aqi_unavailable_reason"]
    assert d["guidance"]["basis"] == "general_guidance"


def test_insufficient_hourly_data_gives_no_aqi_but_shows_raw_values(client, world):
    world.hours_available = 5
    d = client.get("/api/air-quality", params={"city": "Delhi"}).json()
    assert d["aqi"] is None
    assert "16 of the last 24 hours" in d["aqi_unavailable_reason"]
    pm25 = next(p for p in d["pollutants"] if p["parameter"] == "pm25")
    assert pm25["latest_value"] == 100.0 and pm25["sub_index"] is None


def test_delayed_observation_is_flagged(client, world):
    world.latest_age_hours = 6
    d = client.get("/api/air-quality", params={"city": "Delhi"}).json()
    assert d["status"] == "delayed" and "hours old" in d["status_message"]


def test_stale_latest_reading_gives_no_aqi(client, world):
    world.latest_age_hours = 30
    d = client.get("/api/air-quality", params={"city": "Delhi"}).json()
    assert d["aqi"] is None
    assert d["status"] in ("stale", "unavailable")


def test_unknown_city_404(client, world):
    r = client.get("/api/air-quality", params={"city": "Atlantis"})
    assert r.status_code == 404 and "couldn't find" in r.json()["detail"]


def test_openaq_bad_key_maps_to_502(client, world):
    world.openaq_status = 401
    r = client.get("/api/air-quality", params={"city": "Delhi"})
    assert r.status_code == 502 and "OPENAQ_API_KEY" in r.json()["detail"]


def test_openaq_rate_limit_maps_to_429(client, world):
    world.openaq_status = 429
    r = client.get("/api/air-quality", params={"city": "Delhi"})
    assert r.status_code == 429


def test_missing_openaq_key_is_clear_503(client, world, no_keys):
    r = client.get("/api/air-quality", params={"city": "Delhi"})
    assert r.status_code == 503 and "OPENAQ_API_KEY" in r.json()["detail"]


def test_validation_error_shape(client):
    r = client.get("/api/air-quality", params={"city": "x"})
    assert r.status_code == 422 and r.json()["code"] == "validation_error"


def test_trends(client, world):
    d = client.get("/api/air-quality/trends", params={"city": "Delhi"}).json()
    assert d["available"] is True
    assert len(d["hourly"]) >= 24 and {"pm25", "pm10"} <= set(d["hourly"][0])
    assert len(d["daily"]) >= 10 and d["daily"][0]["pm25_sub_index"] == 233
    assert d["hourly"] == sorted(d["hourly"], key=lambda r: r["time_utc"])


def test_trends_unavailable_when_no_station(client, world):
    world.stale_station_only = True
    d = client.get("/api/air-quality/trends", params={"city": "Delhi"}).json()
    assert d["available"] is False and d["hourly"] == [] and d["reason"]


def test_location_search(client, world):
    d = client.get("/api/locations/search", params={"q": "Delhi"}).json()
    assert d["results"][0]["name"] == "Delhi"


# ---------------------------------------------------------------------- AI
def _prompt_text(call):
    c = call["contents"]
    return c if isinstance(c, str) else " ".join(p.text for m in c for p in m.parts)


def test_recommendations_use_live_data_and_structured_output(client, world, gemini):
    body = {"city": "Delhi", "household_type": "Family", "has_children": True, "has_elderly": True,
            "commute_method": "Two-wheeler", "outdoor_activities": ["Morning walk"]}
    r = client.post("/api/recommendations", json=body)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["live_data_used"] is True and d["air_quality"]["aqi"]["value"] == 233
    item = d["result"]["recommendations"][0]
    assert {"action", "reason", "expected_benefit", "basis", "priority"} <= set(item)
    assert item["basis"] in ("live_measurement", "general_guidance")
    prompt = _prompt_text(gemini.calls[0])
    assert "Anand Vihar" in prompt and "233" in prompt and "Two-wheeler" in prompt
    assert "BreatheWise AI" in gemini.calls[0]["config"].system_instruction
    assert "Never invent AQI readings" in gemini.calls[0]["config"].system_instruction


def test_recommendations_degrade_to_general_guidance_when_no_live_data(client, world, gemini):
    world.openaq_status = 502
    r = client.post("/api/recommendations", json={"city": "Delhi"})
    assert r.status_code == 200
    d = r.json()
    assert d["live_data_used"] is False and d["air_quality"]["available"] is False
    assert "no measurement was fetched" in _prompt_text(gemini.calls[0])


def test_gemini_not_configured_is_503(client, world, no_keys):
    # OpenAQ key also removed -> AQI degrades, then Gemini raises not-configured
    r = client.post("/api/recommendations", json={"city": "Delhi"})
    assert r.status_code == 503 and "GEMINI_API_KEY" in r.json()["detail"]


def test_gemini_invalid_key_maps_to_502(client, world, gemini):
    from google.genai import errors
    gemini.fail_with = errors.ClientError(403, {"error": {"message": "bad key", "status": "PERMISSION_DENIED"}})
    r = client.post("/api/recommendations", json={"city": "Delhi"})
    assert r.status_code == 502 and "GEMINI_API_KEY" in r.json()["detail"]


def test_gemini_falls_back_to_second_model_when_first_is_unknown(client, world, gemini):
    from google.genai import errors
    first = {"done": False}
    orig = gemini.aio.models.generate_content

    async def flaky(model, contents, config):
        if not first["done"]:
            first["done"] = True
            raise errors.ClientError(404, {"error": {"message": "model not found", "status": "NOT_FOUND"}})
        return await orig(model=model, contents=contents, config=config)

    gemini.aio.models.generate_content = flaky
    r = client.post("/api/recommendations", json={"city": "Delhi"})
    assert r.status_code == 200 and r.json()["model"] == "gemini-2.5-flash"


def test_chat_includes_history_and_live_context(client, world, gemini):
    body = {"message": "Is it safe for a morning walk?", "city": "Delhi",
            "history": [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "hello"}]}
    d = client.post("/api/chat", json=body).json()
    assert d["reply"] == "Test answer" and d["used_live_data"] is True
    assert d["follow_up_questions"] == ["Q1", "Q2"]
    prompt = _prompt_text(gemini.calls[0])
    assert "morning walk" in prompt and "Anand Vihar" in prompt and "hello" in prompt


def test_chat_without_city_has_no_live_data(client, world, gemini):
    d = client.post("/api/chat", json={"message": "What is PM2.5?"}).json()
    assert d["used_live_data"] is False and d["air_quality"]["available"] is False
    assert "no measurement was fetched" in _prompt_text(gemini.calls[0])


def test_chat_rejects_empty_message(client):
    assert client.post("/api/chat", json={"message": ""}).status_code == 422


def test_commute_computes_straight_line_distance(client, world, gemini):
    body = {"origin": "Gurugram", "destination": "Delhi", "city": "Delhi", "days_per_week": 5}
    d = client.post("/api/commute", json=body).json()
    assert 20 < d["straight_line_distance_km"] < 40       # real haversine, not invented
    assert d["result"]["options"][0]["mode"] == "Metro"
    assert "straight_line_distance_km" in _prompt_text(gemini.calls[0]) or "approx_straight_line" in _prompt_text(gemini.calls[0])


def test_commute_with_unlocatable_place_still_works_without_distance(client, world, gemini):
    d = client.post("/api/commute", json={"origin": "Nowhereville", "destination": "Delhi", "city": "Delhi"}).json()
    assert d["straight_line_distance_km"] is None and d["origin"] is None
    assert "Distance unavailable" in _prompt_text(gemini.calls[0])


def test_indoor_returns_rule_based_window_advice(client, world, gemini):
    d = client.post("/api/indoor", json={"city": "Delhi", "cooking_fuel": "LPG"}).json()
    assert d["window_advice"]["state"] == "closed" and d["window_advice"]["basis"] == "live_measurement"
    assert d["result"]["topics"][0]["topic"] == "Ventilation"
    assert "plants" in d["result"]["myth_note"].lower() or "houseplants" in d["result"]["myth_note"].lower()


# ----------------------------------------------------------------- profile
def test_profile_roundtrip_and_isolation(client):
    assert client.get("/api/profile", headers={"X-Profile-Id": "user-aaaaaa"}).json()["profile"] is None
    payload = {"city": "Pune", "household_type": "Family", "has_children": True, "has_elderly": False,
               "travel_preference": "Public transport", "pollution_concerns": ["Dust", "Dust", "Vehicle smoke"],
               "outdoor_activities": ["Cycling"]}
    saved = client.post("/api/profile", json=payload, headers={"X-Profile-Id": "user-aaaaaa"}).json()
    assert saved["profile"]["city"] == "Pune" and saved["profile"]["pollution_concerns"] == ["Dust", "Vehicle smoke"]
    got = client.get("/api/profile", headers={"X-Profile-Id": "user-aaaaaa"}).json()["profile"]
    assert got["city"] == "Pune" and got["updated_at"]
    other = client.get("/api/profile", headers={"X-Profile-Id": "user-bbbbbb"}).json()["profile"]
    assert other is None
    # update in place
    payload["city"] = "Chennai"
    client.post("/api/profile", json=payload, headers={"X-Profile-Id": "user-aaaaaa"})
    assert client.get("/api/profile", headers={"X-Profile-Id": "user-aaaaaa"}).json()["profile"]["city"] == "Chennai"


def test_profile_bad_id_falls_back_to_default(client):
    r = client.post("/api/profile", json={"city": "Goa"}, headers={"X-Profile-Id": "../../etc/passwd"})
    assert r.json()["profile_id"] == "default"
