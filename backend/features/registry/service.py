"""Hospital registry: the only public entry for hospital facts and capability evidence.

Loaded once from data/registry.csv (one row per hospital, with slug, sym, lat, lon) into memory, so the API works before `migrate`.
"""
import csv
import json
from functools import lru_cache

from django.conf import settings

DATA = settings.BASE_DIR / 'data'

SERVICES = ('er', 'trauma', 'cath', 'neuro')

# condition -> simulation service (contract vocabulary)
SERVICE_FOR_CONDITION = {'heart_attack': 'cath', 'stroke': 'neuro', 'injury': 'trauma', 'other': 'er'}

# Registry cell that holds the evidence text for each service.
CSV_COLUMN = {'er': 'emergency_24x7', 'trauma': 'trauma', 'cath': 'cath_lab', 'neuro': 'neurosurgery'}

# Evidence per service now lives in data/registry.csv, column `sym`: four letters in the order er, trauma, cath, neuro
# (Y stated on a page read, P partial, N not found). Same convention as the SYM table in the simulation.
SYM_ORDER = ('er', 'trauma', 'cath', 'neuro')
EVIDENCE = {'Y': 'stated', 'P': 'partial', 'N': 'not_found'}
SYMBOL = {'stated': '\u25cf', 'partial': '\u25d0', 'not_found': '\u25cb'}   # filled, half, empty circle

# Belief priors (sim PRIOR_ER / PRIOR_SP). Emergency: "not found" is weak evidence of absence.
PRIOR_ER = {'stated': .95, 'partial': .80, 'not_found': .60}
PRIOR_SPECIALIST = {'stated': .90, 'partial': .50, 'not_found': .15}


@lru_cache(maxsize=1)
def _load():
    with open(DATA / 'registry.csv', newline='', encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
    out = {}
    for row in rows:
        hid, name, sym = row['slug'], row['hospital'], row['sym']
        services = {}
        for svc, letter in zip(SYM_ORDER, sym):
            ev = EVIDENCE[letter]
            services[svc] = {'evidence': ev, 'symbol': SYMBOL[ev], 'text': row[CSV_COLUMN[svc]]}
        out[hid] = {
            'id': hid, 'name': name, 'area': row['area'], 'owner': row['owner'],
            'lat': float(row['lat']), 'lon': float(row['lon']),
            'mcgm_beds': int(row['mcgm_beds']),
            'services': services,
            'evidence_level': row['evidence_level'],
            'source_urls': [u.strip() for u in row['source_urls'].split('|') if u.strip()],
            'notes': row['notes'],
        }
    return out


def hospitals():
    return list(_load().values())


def get(hospital_id):
    return _load().get(hospital_id)


def hospital_ids():
    return list(_load())


def id_for_name(matrix_name):
    for h in _load().values():
        if h['name'] == matrix_name:
            return h['id']
    raise KeyError(matrix_name)


def name(hospital_id):
    return _load()[hospital_id]['name']


def evidence(hospital_id, service):
    return _load()[hospital_id]['services'][service]['evidence']


def symbol(hospital_id, service):
    return _load()[hospital_id]['services'][service]['symbol']


def web_checked(hospital_id):
    """Added from a web search only, not checked by hand like the first 21."""
    return _load()[hospital_id]['evidence_level'].startswith('web check:')


def prior(hospital_id, service):
    """Registry belief before any learning: evidence level mapped through the sim priors."""
    table = PRIOR_ER if service == 'er' else PRIOR_SPECIALIST
    return table[evidence(hospital_id, service)]
