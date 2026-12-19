"""Road level traffic and monsoon flood checks on stored road routes.

No live traffic is used. Each step of a stored route belongs to a named road; each named corridor has its own
peak factor on free flow time. The corridor factors are our assumptions: we found no public per road figures.
The city wide factor 2.2 is kept for every other road.
"""
import math

# Corridors named in the problem statement. key -> (label, substrings of the OSM road name, peak factor)
CORRIDORS = {
    'weh': ('Western Express Highway', ('western express',), 2.5),
    'eeh': ('Eastern Express Highway', ('eastern express',), 2.3),
    'lbs': ('LBS Marg', ('lal bahadur shastri', 'lbs marg'), 2.7),
    'jvlr': ('JVLR', ('jogeshwari - vikhroli', 'jogeshwari-vikhroli', 'jogeshwari vikhroli'), 2.7),
    'sion_panvel': ('Sion Panvel Highway', ('sion panvel', 'sion-panvel'), 2.2),
}
BASE_PEAK = 2.2
BASE_DAY = 1.5
FLOOD_PENALTY = 1.5   # assumption: used only when no dry route was found
SAMPLE_M = 40


def corridor_of(name):
    low = (name or '').lower()
    for key, (_, needles, _peak) in CORRIDORS.items():
        if any(n in low for n in needles):
            return key
    return None


def factor(corridor, period):
    """Multiplier on free flow time. Day sits between night (1.0) and peak in the same proportion as the city wide figures."""
    if period == 'night':
        return 1.0
    peak = CORRIDORS[corridor][2] if corridor else BASE_PEAK
    if period == 'peak':
        return peak
    return 1.0 + (peak - 1.0) * (BASE_DAY - 1.0) / (BASE_PEAK - 1.0)


def corridor_seconds(steps):
    """steps: [[name, ref, seconds]] -> {corridor or '': seconds}."""
    out = {}
    for name, _ref, seconds in steps:
        key = corridor_of(name) or ''
        out[key] = out.get(key, 0.0) + seconds
    return out


def mean_factor(by_corridor, period):
    total = sum(by_corridor.values())
    if not total:
        return factor(None, period)
    return sum(sec * factor(key or None, period) for key, sec in by_corridor.items()) / total


def _metres(lat1, lon1, lat2, lon2):
    return math.hypot((lat2 - lat1) * 111000.0, (lon2 - lon1) * 105000.0)


def inside(lat, lon, ring):
    """Point in polygon. ring: [[lon, lat], ...] as in GeoJSON."""
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def flooded_on(points, zones):
    """Ids of flood zones the route line ([lat, lon]) enters. The first and last 300 m are ignored:
    a flooded street at the pickup or the hospital door cannot be routed around."""
    if len(points) < 2:
        return []
    start, end = points[0], points[-1]
    samples = []
    for a, b in zip(points, points[1:]):
        n = int(_metres(*a, *b) // SAMPLE_M) + 1
        samples += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]
    samples = [p for p in samples if _metres(*p, *start) >= 300 and _metres(*p, *end) >= 300]
    return [z['id'] for z in zones if any(inside(la, lo, z['ring']) for la, lo in samples)]
