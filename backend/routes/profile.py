from fastapi import APIRouter, Header

from backend.database import db
from backend.models.schemas import ProfileData

router = APIRouter(prefix="/api", tags=["profile"])


@router.get("/profile")
def get_profile(x_profile_id: str | None = Header(default=None)):
    """Return the saved profile for this browser (or null if none saved yet)."""
    pid = db.valid_profile_id(x_profile_id)
    return {"profile_id": pid, "profile": db.get_profile(pid)}


@router.post("/profile")
def save_profile(body: ProfileData, x_profile_id: str | None = Header(default=None)):
    pid = db.valid_profile_id(x_profile_id)
    saved = db.save_profile(pid, body.model_dump())
    return {"profile_id": pid, "profile": saved}
