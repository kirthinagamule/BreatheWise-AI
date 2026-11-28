"""AI-powered endpoints: recommendations, indoor guidance, commute planner, chat.

All of them fetch real air-quality data first. If live data can't be fetched, the
AI is told so explicitly and may only give general guidance.
"""
from datetime import datetime, timezone

from fastapi import APIRouter

from backend.models.schemas import (
    ChatRequest,
    CommuteRequest,
    IndoorRequest,
    RecommendationRequest,
)
from backend.services import aqi_service, gemini_service, geocoding, guidance
from backend.services.errors import NotFoundError, ServiceError

router = APIRouter(prefix="/api", tags=["ai"])


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


async def _safe_air(city: str, place: dict | None = None) -> tuple[dict | None, str | None]:
    """Fetch AQI but degrade gracefully (AI answers with general guidance only)."""
    if not city.strip() and not place:
        return None, "No location was provided."
    try:
        return await aqi_service.get_air_quality(city, place=place), None
    except NotFoundError as exc:
        if "couldn't find" in exc.message:  # unknown place: tell the user
            raise
        return None, exc.message
    except ServiceError as exc:
        return None, exc.message


def _compact(air: dict | None, error: str | None) -> dict:
    if not air:
        return {"available": False, "reason": error}
    aqi = air.get("aqi")
    return {
        "available": aqi is not None,
        "status": air.get("status"),
        "status_message": air.get("status_message"),
        "aqi": aqi,
        "station": (air.get("station") or {}).get("name"),
        "observed_at": air.get("observed_at"),
        "place": air.get("place"),
        "reason": None if aqi else (air.get("aqi_unavailable_reason") or error),
    }


@router.post("/recommendations")
async def recommendations(req: RecommendationRequest):
    air, err = await _safe_air(req.city)
    profile = req.model_dump()
    result, model = await gemini_service.recommendations(aqi_service.summarize_for_ai(air), profile)
    return {
        "city": req.city,
        "air_quality": _compact(air, err),
        "live_data_used": bool(air and air.get("aqi")),
        "result": result.model_dump(),
        "model": model,
        "generated_at": _now(),
    }


@router.post("/indoor")
async def indoor(req: IndoorRequest):
    air, err = await _safe_air(req.city)
    window_rule = guidance.build(air)["windows"]
    home = req.model_dump()
    result, model = await gemini_service.indoor(aqi_service.summarize_for_ai(air), window_rule, home)
    return {
        "city": req.city,
        "air_quality": _compact(air, err),
        "live_data_used": bool(air and air.get("aqi")),
        "window_advice": {**window_rule, "basis": guidance.build(air)["basis"]},
        "result": result.model_dump(),
        "model": model,
        "generated_at": _now(),
    }


@router.post("/commute")
async def commute(req: CommuteRequest):
    origin = destination = None
    try:
        origin = await geocoding.resolve_place(req.origin)
    except NotFoundError:
        pass
    try:
        destination = await geocoding.resolve_place(req.destination)
    except NotFoundError:
        pass

    distance_km = None
    if origin and destination:
        distance_km = round(geocoding.haversine_km(
            origin["latitude"], origin["longitude"], destination["latitude"], destination["longitude"]), 1)

    # AQI for the user's chosen city, else the origin's resolved place
    air, err = await _safe_air(req.city or (origin or {}).get("name", ""), place=None if req.city else origin)

    trip = {
        "origin": req.origin, "destination": req.destination,
        "current_mode": req.current_mode, "days_per_week": req.days_per_week,
        "can_carpool": req.can_carpool, "has_children": req.has_children, "has_elderly": req.has_elderly,
        "approx_straight_line_distance_km": distance_km,
        "distance_note": "Great-circle distance between the two geocoded place centres; real road distance is longer."
        if distance_km is not None else "Distance unavailable: one or both places could not be located.",
    }
    result, model = await gemini_service.commute(aqi_service.summarize_for_ai(air), trip)
    return {
        "origin": origin and {k: origin.get(k) for k in ("name", "admin1", "latitude", "longitude")},
        "destination": destination and {k: destination.get(k) for k in ("name", "admin1", "latitude", "longitude")},
        "straight_line_distance_km": distance_km,
        "air_quality": _compact(air, err),
        "live_data_used": bool(air and air.get("aqi")),
        "result": result.model_dump(),
        "model": model,
        "generated_at": _now(),
    }


@router.post("/chat")
async def chat(req: ChatRequest):
    air, err = await _safe_air(req.city) if req.city.strip() else (None, "No city was selected.")
    history = [t.model_dump() for t in req.history]
    profile = req.profile.model_dump() if req.profile else None
    result, model = await gemini_service.chat(aqi_service.summarize_for_ai(air), history, req.message, profile)
    return {
        "reply": result.answer,
        "used_live_data": bool(result.used_live_data and air and air.get("aqi")),
        "follow_up_questions": result.follow_up_questions[:3],
        "air_quality": _compact(air, err),
        "model": model,
        "generated_at": _now(),
    }
