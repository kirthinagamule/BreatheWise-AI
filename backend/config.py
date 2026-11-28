"""Central configuration. All secrets come from environment variables / .env."""
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent

# Load .env from the project root first, then backend/.env (optional override).
load_dotenv(ROOT_DIR / ".env")
load_dotenv(BACKEND_DIR / ".env", override=True)


def _float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, default))
    except ValueError:
        return default


def _clean_key(value: str | None) -> str:
    """Treat the placeholder text from .env.example as 'not configured'."""
    value = (value or "").strip()
    if not value or value.startswith("your_") or value.endswith("_here"):
        return ""
    return value


@dataclass(frozen=True)
class Settings:
    openaq_api_key: str
    gemini_api_key: str
    gemini_model: str
    gemini_fallback_model: str
    frontend_origins: list[str]
    database_path: Path
    aqi_cache_seconds: float
    aqi_delayed_after_hours: float
    aqi_max_age_hours: float
    openaq_base_url: str = "https://api.openaq.org/v3"
    geocoding_url: str = "https://geocoding-api.open-meteo.com/v1/search"


def load_settings() -> Settings:
    db_path = Path(os.getenv("DATABASE_PATH", "backend/breathewise.db"))
    if not db_path.is_absolute():
        db_path = ROOT_DIR / db_path
    origins = [
        o.strip().rstrip("/")
        for o in os.getenv("FRONTEND_ORIGINS", "http://localhost:5173").split(",")
        if o.strip()
    ]
    return Settings(
        openaq_api_key=_clean_key(os.getenv("OPENAQ_API_KEY")),
        gemini_api_key=_clean_key(os.getenv("GEMINI_API_KEY")),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip(),
        gemini_fallback_model=os.getenv("GEMINI_FALLBACK_MODEL", "gemini-2.5-flash").strip(),
        frontend_origins=origins,
        database_path=db_path,
        aqi_cache_seconds=_float("AQI_CACHE_SECONDS", 600),
        aqi_delayed_after_hours=_float("AQI_DELAYED_AFTER_HOURS", 3),
        aqi_max_age_hours=_float("AQI_MAX_AGE_HOURS", 24),
    )


settings = load_settings()
