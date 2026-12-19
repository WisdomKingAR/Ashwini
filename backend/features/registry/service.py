"""Hospital registry: the only public entry for hospital facts and capability evidence.

Loaded once from data/registry.csv + data/hospital_coords.json into memory, so the API works before `migrate`.
"""
import csv
import json
from functools import lru_cache

from django.conf import settings

DATA = settings.BASE_DIR / 'data'

# Matrix column order (osrm_matrix.json "hospitals") -> fixed slug ids from the contract.
SLUGS = {
    'JJ Hospital': 'jj',
    'KEM Hospital': 'kem',
    'Lokmanya Tilak (Sion)': 'sion',
    'Dr R N Cooper': 'cooper',
    'HBT Trauma Care': 'hbt',
    'Bhagwati Hospital': 'bhagwati',
    'Rajawadi': 'rajawadi',
    'Fortis Mulund': 'fortis',
    'Lilavati': 'lilavati',
    'Hinduja': 'hinduja',
}

SERVICES = ('er', 'trauma', 'cath', 'neuro')

# condition -> simulation service (contract vocabulary)
SERVICE_FOR_CONDITION = {'heart_attack': 'cath', 'stroke': 'neuro', 'injury': 'trauma', 'other': 'er'}

# Registry cell that holds the evidence text for each service.
CSV_COLUMN = {'er': 'emergency_24x7', 'trauma': 'trauma', 'cath': 'cath_lab', 'neuro': 'neurosurgery'}

# Evidence per service. Copied from the SYM table in data/sim/ashwini_sim_reference.py
# (Y stated, P partial, N not found). The reference file loads its matrices on import, so it is not imported here.
SYM = {
    'JJ Hospital':           dict(er='P', trauma='P', cath='N', neuro='P'),
    'KEM Hospital':          dict(er='P', trauma='N', cath='P', neuro='Y'),
    'Lokmanya Tilak (Sion)': dict(er='P', trauma='P', cath='N', neuro='P'),
    'Dr R N Cooper':         dict(er='Y', trauma='Y', cath='N', neuro='P'),
    'HBT Trauma Care':       dict(er='N', trauma='P', cath='N', neuro='N'),
    'Bhagwati Hospital':     dict(er='N', trauma='N', cath='N', neuro='N'),
    'Rajawadi':              dict(er='P', trauma='P', cath='N', neuro='N'),
    'Fortis Mulund':         dict(er='Y', trauma='P', cath='P', neuro='P'),
    'Lilavati':              dict(er='Y', trauma='Y', cath='P', neuro='P'),
    'Hinduja':               dict(er='Y', trauma='Y', cath='N', neuro='P'),
}
EVIDENCE = {'Y': 'stated', 'P': 'partial', 'N': 'not_found'}
SYMBOL = {'stated': '\u25cf', 'partial': '\u25d0', 'not_found': '\u25cb'}   # filled, half, empty circle

# Belief priors (sim PRIOR_ER / PRIOR_SP). Emergency: "not found" is weak evidence of absence.
PRIOR_ER = {'stated': .95, 'partial': .80, 'not_found': .60}
PRIOR_SPECIALIST = {'stated': .90, 'partial': .50, 'not_found': .15}


@lru_cache(maxsize=1)
def _load():
    coords = json.loads((DATA / 'hospital_coords.json').read_text(encoding='utf-8'))
    with open(DATA / 'registry.csv', newline='', encoding='utf-8') as f:
        rows = {r['hospital']: r for r in csv.DictReader(f)}
    out = {}
    for name, hid in SLUGS.items():
        row = rows[name]
        services = {}
        for svc in SERVICES:
            ev = EVIDENCE[SYM[name][svc]]
            services[svc] = {'evidence': ev, 'symbol': SYMBOL[ev], 'text': row[CSV_COLUMN[svc]]}
        out[hid] = {
            'id': hid, 'name': name, 'area': row['area'], 'owner': row['owner'],
            'lat': coords[name]['lat'], 'lon': coords[name]['lon'],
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
    return SLUGS[matrix_name]


def name(hospital_id):
    return _load()[hospital_id]['name']


def evidence(hospital_id, service):
    return _load()[hospital_id]['services'][service]['evidence']


def symbol(hospital_id, service):
    return _load()[hospital_id]['services'][service]['symbol']


def prior(hospital_id, service):
    """Registry belief before any learning: evidence level mapped through the sim priors."""
    table = PRIOR_ER if service == 'er' else PRIOR_SPECIALIST
    return table[evidence(hospital_id, service)]
