from fastapi import APIRouter

from backend.config import settings

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
async def health():
    """Liveness + which integrations are configured. Never returns key values."""
    return {
        "status": "ok",
        "service": "BreatheWise AI API",
        "openaq_configured": bool(settings.openaq_api_key),
        "gemini_configured": bool(settings.gemini_api_key),
        "gemini_model": settings.gemini_model,
    }
