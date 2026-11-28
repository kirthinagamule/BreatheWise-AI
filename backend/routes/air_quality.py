from fastapi import APIRouter, Query

from backend.services import aqi_service, geocoding, guidance

router = APIRouter(prefix="/api", tags=["air-quality"])


@router.get("/air-quality")
async def air_quality(
    city: str = Query(..., min_length=2, max_length=80, description="Indian city or locality"),
    refresh: bool = Query(False, description="Bypass the cache and fetch fresh observations"),
):
    """Real observations from OpenAQ plus a CPCB-NAQI calculation. Never returns made-up readings."""
    air = await aqi_service.get_air_quality(city, refresh=refresh)
    return {**air, "guidance": guidance.build(air)}


@router.get("/air-quality/trends")
async def air_quality_trends(
    city: str = Query(..., min_length=2, max_length=80),
    refresh: bool = Query(False),
):
    return await aqi_service.get_trends(city, refresh=refresh)


@router.get("/locations/search")
async def search_locations(q: str = Query(..., min_length=2, max_length=80)):
    """Autocomplete for Indian places (Open-Meteo geocoding)."""
    return {"results": await geocoding.search_places(q, count=6)}
