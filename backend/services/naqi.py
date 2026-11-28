"""India National Air Quality Index (NAQI, CPCB) calculation.

Methodology (CPCB NAQI):
  * Sub-index per pollutant, by linear interpolation inside the breakpoint band.
  * PM10, PM2.5, NO2, SO2, NH3, Pb use a 24-hour average; O3 and CO use an 8-hour
    average. A sub-index needs a minimum amount of data (16 h for 24 h averages).
  * Overall AQI = the highest sub-index, and is only issued when at least three
    pollutants are available and one of them is PM2.5 or PM10.
  * Bands: 0-50 Good, 51-100 Satisfactory, 101-200 Moderate, 201-300 Poor,
    301-400 Very Poor, 401-500 Severe.

Units: PM, NO2, SO2, O3, NH3, Pb in ug/m3; CO in mg/m3.

Assumptions we make (and document in the README):
  * CPCB only publishes ">X" for the top band. Above the top lower-bound we
    extrapolate with the slope of the preceding band and cap at 500. The category
    (Severe) is exact either way.
  * Gas readings reported in ppm/ppb are converted to ug/m3 at 25 C and 1 atm
    (molar volume 24.45 L/mol).
"""
from __future__ import annotations

from dataclasses import dataclass

# (conc_low, conc_high, index_low, index_high) - contiguous bands.
# The last band's conc_high is only a placeholder; see sub_index().
_BANDS: dict[str, list[tuple[float, float, int, int]]] = {
    "pm10": [(0, 50, 0, 50), (50, 100, 50, 100), (100, 250, 100, 200),
             (250, 350, 200, 300), (350, 430, 300, 400), (430, 530, 400, 500)],
    "pm25": [(0, 30, 0, 50), (30, 60, 50, 100), (60, 90, 100, 200),
             (90, 120, 200, 300), (120, 250, 300, 400), (250, 380, 400, 500)],
    "no2": [(0, 40, 0, 50), (40, 80, 50, 100), (80, 180, 100, 200),
            (180, 280, 200, 300), (280, 400, 300, 400), (400, 520, 400, 500)],
    "o3": [(0, 50, 0, 50), (50, 100, 50, 100), (100, 168, 100, 200),
           (168, 208, 200, 300), (208, 748, 300, 400), (748, 1288, 400, 500)],
    "co": [(0, 1.0, 0, 50), (1.0, 2.0, 50, 100), (2.0, 10, 100, 200),
           (10, 17, 200, 300), (17, 34, 300, 400), (34, 51, 400, 500)],
    "so2": [(0, 40, 0, 50), (40, 80, 50, 100), (80, 380, 100, 200),
            (380, 800, 200, 300), (800, 1600, 300, 400), (1600, 2400, 400, 500)],
    "nh3": [(0, 200, 0, 50), (200, 400, 50, 100), (400, 800, 100, 200),
            (800, 1200, 200, 300), (1200, 1800, 300, 400), (1800, 2400, 400, 500)],
    "pb": [(0, 0.5, 0, 50), (0.5, 1.0, 50, 100), (1.0, 2.0, 100, 200),
           (2.0, 3.0, 200, 300), (3.0, 3.5, 300, 400), (3.5, 4.5, 400, 500)],
}

# averaging window in hours and minimum hourly values required
AVERAGING: dict[str, tuple[int, int]] = {
    "pm25": (24, 16), "pm10": (24, 16), "no2": (24, 16), "so2": (24, 16),
    "nh3": (24, 16), "pb": (24, 16), "o3": (8, 6), "co": (8, 6),
}

NAQI_PARAMETERS = tuple(_BANDS.keys())

CATEGORIES = [
    (50, "Good", "#16a34a"),
    (100, "Satisfactory", "#65a30d"),
    (200, "Moderate", "#ca8a04"),
    (300, "Poor", "#ea580c"),
    (400, "Very Poor", "#dc2626"),
    (500, "Severe", "#7f1d1d"),
]

# Molecular weights (g/mol) for ppm/ppb -> ug/m3 conversion at 25 C, 1 atm.
_MOLECULAR_WEIGHT = {"no2": 46.0055, "so2": 64.066, "o3": 47.9982, "nh3": 17.031, "co": 28.010}
_MOLAR_VOLUME = 24.45


@dataclass(frozen=True)
class Category:
    label: str
    color: str


def category_for(index: float) -> Category:
    for upper, label, color in CATEGORIES:
        if index <= upper:
            return Category(label, color)
    return Category(CATEGORIES[-1][1], CATEGORIES[-1][2])


def to_naqi_units(parameter: str, value: float, units: str | None) -> float | None:
    """Convert a reading to the unit NAQI expects. Returns None if units are unknown."""
    if value is None or value < 0:  # negative values are invalid sensor output
        return None
    u = (units or "").strip().lower().replace("µ", "u").replace("μ", "u").replace("³", "3")
    mw = _MOLECULAR_WEIGHT.get(parameter)

    if parameter == "co":  # NAQI wants mg/m3
        if u in ("mg/m3",):
            return value
        if u in ("ug/m3",):
            return value / 1000.0
        if u == "ppm" and mw:
            return value * mw / _MOLAR_VOLUME
        if u == "ppb" and mw:
            return value * mw / _MOLAR_VOLUME / 1000.0
        return None

    # everything else wants ug/m3
    if u in ("ug/m3", "ug/m^3"):
        return value
    if u == "mg/m3":
        return value * 1000.0
    if u == "ng/m3":
        return value / 1000.0
    if u == "ppm" and mw:
        return value * 1000.0 * mw / _MOLAR_VOLUME
    if u == "ppb" and mw:
        return value * mw / _MOLAR_VOLUME
    return None


def sub_index(parameter: str, concentration: float) -> int | None:
    """NAQI sub-index (0-500) for a concentration in NAQI units."""
    bands = _BANDS.get(parameter)
    if bands is None or concentration is None or concentration < 0:
        return None
    for c_lo, c_hi, i_lo, i_hi in bands[:-1]:
        if concentration <= c_hi:
            return round(i_lo + (i_hi - i_lo) * (concentration - c_lo) / (c_hi - c_lo))
    # top band: extrapolate with the preceding band's slope, cap at 500
    c_lo, _c_hi, i_lo, _i_hi = bands[-1]
    p_lo, p_hi, pi_lo, pi_hi = bands[-2]
    slope = (pi_hi - pi_lo) / (p_hi - p_lo)
    return min(500, round(i_lo + slope * (concentration - c_lo)))


def band_label(parameter: str, concentration: float) -> str | None:
    idx = sub_index(parameter, concentration)
    return category_for(idx).label if idx is not None else None


def overall_index(sub_indices: dict[str, int]) -> dict:
    """Combine sub-indices into an overall result.

    Returns a dict with keys: value, method, dominant, official, note.
      method "naqi"    - CPCB rule satisfied (>=3 pollutants incl. a PM)
      method "pm_only" - fewer pollutants available; highest of the PM sub-indices.
                         This is NOT an official NAQI and is labelled as such.
      value None       - no PM sub-index available.
    """
    valid = {k: v for k, v in sub_indices.items() if v is not None}
    has_pm = "pm25" in valid or "pm10" in valid
    if not has_pm:
        return {"value": None, "method": None, "dominant": None, "official": False,
                "note": "No PM2.5 or PM10 average with enough recent data, so no AQI can be calculated."}
    if len(valid) >= 3:
        dominant = max(valid, key=valid.get)
        return {"value": valid[dominant], "method": "naqi", "dominant": dominant, "official": True,
                "note": "Calculated with the CPCB NAQI method from OpenAQ observations "
                        "(not an official CPCB bulletin)."}
    pm = {k: v for k, v in valid.items() if k in ("pm25", "pm10")}
    dominant = max(pm, key=pm.get)
    return {"value": pm[dominant], "method": "pm_only", "dominant": dominant, "official": False,
            "note": "Fewer than three pollutants are measured at this station, so this is a "
                    "particulate-only index (highest of PM2.5/PM10 sub-indices using NAQI bands). "
                    "It is not a full official NAQI and may understate overall pollution."}
