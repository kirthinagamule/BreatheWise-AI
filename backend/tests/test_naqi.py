import pytest

from backend.services import naqi


@pytest.mark.parametrize("param,conc,expected", [
    ("pm25", 0, 0), ("pm25", 30, 50), ("pm25", 45, 75), ("pm25", 60, 100), ("pm25", 90, 200),
    ("pm25", 120, 300), ("pm25", 250, 400), ("pm25", 100, 233),
    ("pm10", 50, 50), ("pm10", 100, 100), ("pm10", 175, 150), ("pm10", 250, 200), ("pm10", 430, 400),
    ("no2", 40, 50), ("no2", 180, 200),
    ("o3", 168, 200), ("co", 2.0, 100), ("co", 10, 200), ("so2", 380, 200), ("nh3", 400, 100),
])
def test_sub_index_known_points(param, conc, expected):
    assert naqi.sub_index(param, conc) == expected


def test_top_band_is_capped_and_severe():
    assert naqi.sub_index("pm25", 400) == 500
    v = naqi.sub_index("pm25", 260)
    assert 400 < v < 500
    assert naqi.category_for(v).label == "Severe"


def test_categories():
    assert naqi.category_for(50).label == "Good"
    assert naqi.category_for(51).label == "Satisfactory"
    assert naqi.category_for(150).label == "Moderate"
    assert naqi.category_for(250).label == "Poor"
    assert naqi.category_for(350).label == "Very Poor"
    assert naqi.category_for(450).label == "Severe"


def test_unit_conversion():
    assert naqi.to_naqi_units("pm25", 40, "µg/m³") == 40
    assert naqi.to_naqi_units("co", 1500, "µg/m³") == pytest.approx(1.5)
    assert naqi.to_naqi_units("co", 1, "ppm") == pytest.approx(1.1456, rel=1e-3)
    assert naqi.to_naqi_units("no2", 10, "ppb") == pytest.approx(18.82, rel=1e-3)
    assert naqi.to_naqi_units("pm25", 5, "weird-unit") is None
    assert naqi.to_naqi_units("pm25", -999, "µg/m³") is None  # invalid sensor output


def test_overall_requires_pm():
    out = naqi.overall_index({"no2": 80, "so2": 50, "o3": 40})
    assert out["value"] is None


def test_overall_full_naqi_with_three_pollutants():
    out = naqi.overall_index({"pm25": 233, "pm10": 190, "no2": 100})
    assert out == {**out, "value": 233, "method": "naqi", "dominant": "pm25", "official": True}


def test_overall_pm_only_is_labelled_unofficial():
    out = naqi.overall_index({"pm25": 120, "pm10": 90})
    assert out["method"] == "pm_only" and out["official"] is False and out["value"] == 120
