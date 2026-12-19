"""Routing: OSRM free flow road times from data/osrm_matrix.json, scaled by a period multiplier.

Multipliers and the slow factor are ASSUMPTIONS (the same ones the simulation uses), not measured traffic.
"""
import json
from functools import lru_cache

from django.conf import settings

from features.registry import service as registry

PERIOD_MULT = {'peak': 2.2, 'day': 1.5, 'night': 1.0}   # sim BASE peak / day / night
SLOW_FACTOR = 1.35                                      # slow case = typical x 1.35 (assumption)

# Preset anchor points; each preset uses the origin NEAREST to these coordinates (named in the label).
PRESET_ANCHORS = [
    ('shimpoli', 'Shimpoli, Borivali', 19.23, 72.85, 'far hospital example'),
    ('central', 'Dadar, central Mumbai', 19.018, 72.848, 'central example'),
    ('eastern', 'Ghatkopar, eastern suburbs', 19.086, 72.908, 'eastern suburbs example'),
    ('dahisar', 'Dahisar East', 19.25, 72.86, 'far hospital example'),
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
    typical = free_flow_min(origin_id, hospital_id) * PERIOD_MULT[period]
    return typical, typical * SLOW_FACTOR
