"""Pydantic models: API request bodies and the structured shapes Gemini must return."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

Basis = Literal["live_measurement", "general_guidance"]


def _clean_list(values: list[str], max_items: int = 12, max_len: int = 60) -> list[str]:
    out = []
    for v in values or []:
        v = (v or "").strip()[:max_len]
        if v and v not in out:
            out.append(v)
    return out[:max_items]


# ------------------------------------------------------------------ requests
class ProfileData(BaseModel):
    city: str = Field("", max_length=80)
    household_type: str = Field("", max_length=60)
    has_children: bool = False
    has_elderly: bool = False
    travel_preference: str = Field("", max_length=60)
    pollution_concerns: list[str] = Field(default_factory=list)
    outdoor_activities: list[str] = Field(default_factory=list)

    @field_validator("city", "household_type", "travel_preference")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("pollution_concerns", "outdoor_activities")
    @classmethod
    def _lists(cls, v: list[str]) -> list[str]:
        return _clean_list(v)


class RecommendationRequest(BaseModel):
    city: str = Field(..., min_length=2, max_length=80)
    household_type: str = Field("Family", max_length=60)
    has_children: bool = False
    has_elderly: bool = False
    commute_method: str = Field("", max_length=60)
    outdoor_activities: list[str] = Field(default_factory=list)
    concerns: list[str] = Field(default_factory=list)

    @field_validator("outdoor_activities", "concerns")
    @classmethod
    def _lists(cls, v: list[str]) -> list[str]:
        return _clean_list(v)


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=2000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    city: str = Field("", max_length=80)
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)
    profile: ProfileData | None = None


class CommuteRequest(BaseModel):
    origin: str = Field(..., min_length=2, max_length=120)
    destination: str = Field(..., min_length=2, max_length=120)
    city: str = Field("", max_length=80)
    current_mode: str = Field("", max_length=60)
    days_per_week: int = Field(5, ge=1, le=7)
    can_carpool: bool = False
    has_children: bool = False
    has_elderly: bool = False


class IndoorRequest(BaseModel):
    city: str = Field(..., min_length=2, max_length=80)
    cooking_fuel: str = Field("", max_length=40)
    has_purifier: bool = False
    has_kitchen_chimney: bool = False
    smoking_indoors: bool = False
    has_children: bool = False
    has_elderly: bool = False
    concerns: list[str] = Field(default_factory=list)

    @field_validator("concerns")
    @classmethod
    def _lists(cls, v: list[str]) -> list[str]:
        return _clean_list(v)


# ------------------------------------------------- structured Gemini outputs
class RecommendationItem(BaseModel):
    action: str = Field(description="One concrete action the household can take.")
    reason: str = Field(description="Why this action matters, referencing supplied data only when basis is live_measurement.")
    expected_benefit: str = Field(description="Qualitative benefit. Do not invent percentages or numbers.")
    basis: Basis = Field(description="live_measurement only if the reason uses the supplied observations; otherwise general_guidance.")
    priority: Literal["high", "medium", "low"]


class RecommendationResult(BaseModel):
    summary: str = Field(description="2-3 sentence plain-language summary for the household.")
    data_basis_note: str = Field(description="One sentence saying whether live measurements were available.")
    recommendations: list[RecommendationItem]


class ChatAnswer(BaseModel):
    answer: str = Field(description="Helpful answer in simple language. No diagnosis.")
    used_live_data: bool = Field(description="True only if the answer relied on the supplied live observations.")
    follow_up_questions: list[str] = Field(description="Up to 3 short follow-up questions the user might ask.")


class CommuteOption(BaseModel):
    mode: str = Field(description="e.g. Metro/train, Bus, Carpool, Walking, Cycling, Combine trips, Reduce trips.")
    suitability: Literal["recommended", "good", "situational", "not_advised_today"]
    why: str
    tips: list[str]
    basis: Basis


class CommuteResult(BaseModel):
    summary: str
    options: list[CommuteOption]
    trip_chaining_tips: list[str]
    exposure_note: str = Field(description="How to limit exposure while travelling, without promising protection.")
    environmental_note: str = Field(description="Qualitative environmental benefit only. No invented emission figures.")


class IndoorTopic(BaseModel):
    topic: str = Field(description="Ventilation, HEPA air purifiers, Damp cleaning, Indoor dust, Cooking smoke, Smoking and combustion, or Windows and outdoor pollution.")
    advice: str
    why: str
    basis: Basis


class IndoorResult(BaseModel):
    summary: str
    topics: list[IndoorTopic]
    myth_note: str = Field(description="Short honest note on what does NOT work reliably, e.g. houseplants for purification.")
