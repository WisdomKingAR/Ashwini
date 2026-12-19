"""What is true right now: the traffic period from the clock and the rain over Mumbai from Open-Meteo.

Rain is a real reading; turning flood mode on at HEAVY_RAIN_MM_H is our own assumption. If the reading fails,
nothing is guessed: rain is None and flood mode stays off unless the crew switches it on.
"""
import datetime
import json
import time
import urllib.request

IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
HEAVY_RAIN_MM_H = 7.5
CACHE_S = 600
URL = ('https://api.open-meteo.com/v1/forecast?latitude=19.07&longitude=72.88'
       '&current=precipitation&timezone=Asia%2FKolkata')
_cache = {'at': 0.0, 'value': None}


def period_at(now):
    hour = now.astimezone(IST).hour
    if 8 <= hour < 11 or 17 <= hour < 21:
        return 'peak'
    return 'day' if 7 <= hour < 22 else 'night'


def _fetch_rain_mm_h():
    with urllib.request.urlopen(URL, timeout=3) as r:
        current = json.load(r)['current']
    return current['precipitation'] * 3600.0 / current['interval']


def rain_mm_h():
    now = time.time()
    if now - _cache['at'] > CACHE_S:
        try:
            value = _fetch_rain_mm_h()
        except Exception:
            value = None
        _cache.update(at=now, value=value)
    return _cache['value']


def flood_auto():
    rain = rain_mm_h()
    return rain is not None and rain >= HEAVY_RAIN_MM_H


def current():
    rain = rain_mm_h()
    return {'period': period_at(datetime.datetime.now(IST)),
            'rain_mm_h': None if rain is None else round(rain, 1),
            'flood_mode': rain is not None and rain >= HEAVY_RAIN_MM_H,
            'source': 'Open-Meteo'}
