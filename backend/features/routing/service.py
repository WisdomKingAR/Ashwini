"""Routing: OSRM free flow road times from data/osrm_matrix.json, scaled by a period multiplier.

Multipliers and the slow factor are ASSUMPTIONS (the same ones the simulation uses), not measured traffic.
"""
import json
from functools import lru_cache

from django.conf import settings

from features.registry import service as registry
from features.routing import traffic

PERIOD_MULT = {'peak': 2.2, 'day': 1.5, 'night': 1.0}   # sim BASE peak / day / night
SLOW_FACTOR = 1.35                                      # slow case = typical x 1.35 (assumption)

# Preset anchor points; each preset uses the origin NEAREST to these coordinates (named in the label).
PRESET_ANCHORS = [
    ('shimpoli', 'Shimpoli, Borivali', 19.23, 72.85, 'far hospital example'),
    ('central', 'Dadar, central Mumbai', 19.018, 72.848, 'central example'),
    ('eastern', 'Ghatkopar, eastern suburbs', 19.086, 72.908, 'eastern suburbs example'),
    ('dahisar', 'Dahisar East', 19.25, 72.86, 'far hospital example'),
    ('virar', 'Virar', 19.455, 72.81, 'far north example'),
    ('vasai', 'Vasai', 19.38, 72.83, 'far north example'),
]


@lru_cache(maxsize=1)
def _matrix():
    M = json.loads((settings.BASE_DIR / 'data' / 'osrm_matrix.json').read_text(encoding='utf-8'))
    cols = {registry.id_for_name(n): i for i, n in enumerate(M['hospitals'])}
    ids = ['o%03d' % i for i in range(len(M['origins']))]
    return {
        'cols': cols,
        'ids': ids,
        'index': {oid: i for i, oid in enumerate(ids)},
        'xy': M['origins'],
        'free_flow_s': M['origin_to_hosp_s'],
    }


def periods():
    return list(PERIOD_MULT)


def has_origin(origin_id):
    return origin_id in _matrix()['index']


def _nearest_origin(lat, lon):
    xy = _matrix()['xy']
    i = min(range(len(xy)), key=lambda k: (xy[k][0] - lat) ** 2 + (xy[k][1] - lon) ** 2)
    return _matrix()['ids'][i]


def origins():
    M = _matrix()
    return [{'id': oid, 'lat': M['xy'][i][0], 'lon': M['xy'][i][1], 'label': None} for i, oid in enumerate(M['ids'])]


def presets():
    out = []
    for pid, label, lat, lon, note in PRESET_ANCHORS:
        oid = _nearest_origin(lat, lon)
        # Short label for the app. The note says which data point stands in for the place.
        out.append({'id': pid, 'label': label, 'origin_id': oid,
                    'note': '%s. Nearest data point to %.3f, %.3f' % (note, lat, lon)})
    return out


def free_flow_min(origin_id, hospital_id):
    M = _matrix()
    return M['free_flow_s'][M['index'][origin_id]][M['cols'][hospital_id]] / 60.0


def minutes(origin_id, hospital_id, period):
    """(typical, slow) minutes, unrounded. typical = free flow x period multiplier; slow = typical x 1.35."""
    typical, _info = road_adjusted(free_flow_min(origin_id, hospital_id), period, pair_key(origin_id, hospital_id))
    return typical, typical * SLOW_FACTOR


@lru_cache(maxsize=1)
def _profile():
    """Stored routes per pair (see data/build_route_profile.py). Empty if the file has not been built."""
    path = settings.BASE_DIR / 'data' / 'route_profile.json'
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


@lru_cache(maxsize=1)
def zone_names():
    path = settings.BASE_DIR / 'data' / 'zones.geojson'
    features = json.loads(path.read_text(encoding='utf-8'))['features']
    return {f['properties']['id']: f['properties']['name'] for f in features}


def pair_key(origin_id, hospital_id, from_hospital_id=None):
    cols = _matrix()['cols']
    start = 'h%d' % cols[from_hospital_id] if from_hospital_id else 'o%d' % _matrix()['index'][origin_id]
    return '%s-h%d' % (start, cols[hospital_id])


def road_adjusted(free_flow_minutes, period, key, flood=False):
    """(typical minutes, info) using the named roads on the stored route and, in flood mode, a dry route.

    Without a stored route the flat period multiplier is used and nothing is claimed about roads or water."""
    routes = _profile().get(key)
    info = {'flood': None, 'slow_roads': []}
    if not routes:
        return free_flow_minutes * PERIOD_MULT[period], info
    chosen, seconds, penalty = routes[0], routes[0]['s'], 1.0
    if flood:
        dry = next((r for r in routes if not r['f']), None)
        wet_names = [zone_names().get(z, z) for z in routes[0]['f']]
        if not routes[0]['f']:
            info['flood'] = {'state': 'clear', 'zones': []}
        elif dry:
            chosen, seconds = dry, max(dry['s'], routes[0]['s'])
            info['flood'] = {'state': 'detour', 'zones': wet_names}
        else:
            penalty = traffic.FLOOD_PENALTY
            info['flood'] = {'state': 'flooded_no_detour', 'zones': wet_names}
    typical = free_flow_minutes * (seconds / routes[0]['s'] if routes[0]['s'] else 1.0) * traffic.mean_factor(chosen['c'], period) * penalty
    if chosen is not routes[0]:   # a way around water may use quieter roads, but it never counts as a saving
        typical = max(typical, free_flow_minutes * traffic.mean_factor(routes[0]['c'], period))
    total = sum(chosen['c'].values()) or 1.0
    if period != 'night':
        info['slow_roads'] = [traffic.CORRIDORS[k][0] for k, v in chosen['c'].items() if k and v / total >= 0.25]
    return typical, info
