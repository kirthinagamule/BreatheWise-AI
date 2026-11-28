"""Rule-based, clearly-labelled general guidance derived from the AQI category.

This is deliberately NOT AI-generated: it works when Gemini is unavailable and is
always marked as general guidance. It never claims protection or diagnoses.
"""
from __future__ import annotations

_OUTDOOR = {
    "Good": ("Fine for outdoor activity", "Air quality is in the lowest band. Normal outdoor activity is generally fine."),
    "Satisfactory": ("Generally fine", "Most people can be outdoors as usual. Unusually sensitive people may prefer shorter, lighter outings."),
    "Moderate": ("Take it easier outdoors", "Children, older adults and people with breathing or heart conditions should consider shorter or lighter outdoor activity."),
    "Poor": ("Limit prolonged outdoor exertion", "Prefer indoor exercise. If you go out, keep it short and avoid busy roads."),
    "Very Poor": ("Avoid outdoor exertion", "Move workouts and walks indoors. Children and older adults should stay indoors as much as practical."),
    "Severe": ("Stay indoors where possible", "Avoid outdoor activity. Keep essential trips short and avoid traffic-heavy routes."),
}

_WINDOWS = {
    "Good": ("Open windows", "open", "Outdoor air is in the best band, so normal ventilation is fine."),
    "Satisfactory": ("Ventilate normally", "open", "Normal ventilation is fine; cooking smoke is better vented out."),
    "Moderate": ("Ventilate briefly", "brief", "Air the house in short bursts, ideally away from rush-hour traffic, and avoid leaving windows open for long."),
    "Poor": ("Keep windows mostly closed", "closed", "Keep windows closed during high-pollution hours. If you have a HEPA purifier, run it in the room you use most."),
    "Very Poor": ("Keep windows closed", "closed", "Keep windows and doors closed. Run a HEPA purifier if you have one, and avoid adding indoor smoke."),
    "Severe": ("Keep windows closed", "closed", "Keep windows and doors closed and avoid indoor combustion (incense, mosquito coils, smoking)."),
}


def build(air: dict | None) -> dict:
    """Return outdoor + window guidance. `basis` tells the UI what it is based on."""
    aqi = (air or {}).get("aqi")
    if not aqi:
        reason = (air or {}).get("aqi_unavailable_reason") or "No live AQI is available right now."
        return {
            "basis": "general_guidance",
            "outdoor": {"headline": "No live reading", "detail": "Without a current measurement, check an official CPCB/SAFAR bulletin before planning strenuous outdoor activity.", "category": None},
            "windows": {"headline": "No live reading", "state": "unknown", "detail": "Without a current measurement we can't say whether outdoor air is clean. Judge by visible haze/smell and ventilate in short bursts.", "category": None},
            "note": reason,
        }
    cat = aqi["category"]
    oh, od = _OUTDOOR[cat]
    wh, ws, wd = _WINDOWS[cat]
    return {
        "basis": "live_measurement",
        "outdoor": {"headline": oh, "detail": od, "category": cat},
        "windows": {"headline": wh, "state": ws, "detail": wd, "category": cat},
        "note": "General guidance matched to the calculated AQI category. It is not medical advice.",
    }
