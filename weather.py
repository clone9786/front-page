"""Today's weather for the masthead, from Open-Meteo (free, no key; data CC BY 4.0, credited on the page).

Fetched once per build (every ~30 minutes), never from the reader's browser. A failure just leaves it off.
"""
import time
import urllib.parse

WORDS = [((0,), "clear"), ((1,), "mostly clear"), ((2,), "partly cloudy"), ((3,), "cloudy"), ((45, 48), "fog"),
         ((51, 53, 55, 56, 57), "drizzle"), ((61, 63, 65, 66, 67), "rain"), ((71, 73, 75, 77), "snow"),
         ((80, 81, 82), "showers"), ((85, 86), "snow showers"), ((95, 96, 99), "thunderstorms")]


def word(code):
    for codes, w in WORDS:
        if code in codes:
            return w
    return ""


def fetch(cfg, get_json):
    w = cfg.get("weather") or {}
    if not w.get("lat"):
        return None
    q = urllib.parse.urlencode({
        "latitude": w["lat"], "longitude": w["lon"], "current": "temperature_2m,weather_code",
        "daily": "temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max",
        "temperature_unit": "fahrenheit", "timezone": w.get("tz", "America/New_York"), "forecast_days": 2})
    d = get_json("https://api.open-meteo.com/v1/forecast?" + q)
    cur, day = d["current"], d["daily"]
    return {"place": w.get("place", ""), "now": round(cur["temperature_2m"]), "sky": word(cur["weather_code"]),
            "hi": round(day["temperature_2m_max"][0]), "lo": round(day["temperature_2m_min"][0]),
            "day_sky": word(day["weather_code"][0]), "rain": day.get("precipitation_probability_max", [None])[0],
            "tm": tomorrow(day), "at": time.time()}


def tomorrow(day):
    """Tomorrow's high, low, sky and rain chance, for the evening briefing. None if the answer lacks it."""
    try:
        return {"hi": round(day["temperature_2m_max"][1]), "lo": round(day["temperature_2m_min"][1]),
                "sky": word(day["weather_code"][1]), "rain": (day.get("precipitation_probability_max") or [None, None])[1]}
    except (IndexError, KeyError, TypeError):
        return None
