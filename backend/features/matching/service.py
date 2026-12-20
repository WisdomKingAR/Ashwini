"""Matching: capability gate, expected time ranking, clock gate. Decision support only; the dispatcher decides.

The app implements a SIMPLIFIED version of the simulated policy ASHWINI (data/sim/ashwini_sim_reference.py):
no live availability feed, it learns only from pre-alert replies, and the ledger decays per reply. The minutes in
the deck belong to the simulated policy, not to this API.

Eligibility is static: a hospital is eligible when its registry PRIOR for the service is >= 0.5. The learned belief
never gates. Learning only moves `belief` and `expected_min`, so a hospital with a partial claim stays eligible
forever and a decline just pushes it down the ranking.
"""
import json
from functools import lru_cache

from django.conf import settings

from config.api import bad_request
from features.conditions import service as conditions
from features.duty import service as duty
from features.learning import service as learning
from features.registry import service as registry
from features.routing import service as routing

GATE_PRIOR = 0.5    # sim policy B1: candidates are hospitals with registry prior >= .5 for the service

# Ranking constants, from the simulation reference (c = eta + (1 - pok) * (R + ALT), pok = belief * availability).
R = 4.0             # sim BASE["R"] (line 48): minutes until a hospital replies to a pre-alert
ALT = 12.0          # sim BASE["ALT"] (line 50): planning estimate of extra minutes after a failed first choice
AVAIL_PRIVATE = 0.80        # sim avail_prior (lines 33 to 35): private hospitals
AVAIL_BIG_MUNICIPAL = 0.45  # municipal with mcgm_beds >= 1000
AVAIL_OTHER_MUNICIPAL = 0.65
BIG_MUNICIPAL_BEDS = 1000

MAX_RESULTS = 15    # how many ranked hospitals the response lists; the clock gate still reads every eligible one

# Stabilise-first safety rules (edge cases found in the 19 Dec stress test).
ER_CONFIRMED_PRIOR = 0.80   # an ER counts as confirmed only with stated or partial evidence (not 'not found')
MIN_SAVED_MIN = 15.0        # stabilising must save at least this many minutes before transfer ...
MIN_SAVED_SHARE = 1 / 3     # ... or the ER must be within this share of the transfer time

# ILLUSTRATIVE budgets in minutes, pending a clinician. Not medical guidance.
BUDGET_MIN = {'heart_attack': 45, 'stroke': 45, 'injury': 30, 'other': 30}

CONDITIONS = tuple(BUDGET_MIN)

CAVEAT = 'Budget is illustrative, not clinician reviewed.'
ADVICE_STABILISE = ('Stabilise first at the nearest emergency department, send a pre-alert for transfer. '
                    'Dispatcher decides. ' + CAVEAT)
ADVICE_DIRECT_ER = 'Go direct. The nearest emergency department can also treat this case. ' + CAVEAT
ADVICE_WITHIN = 'Go directly to the top ranked hospital and send a pre-alert. Dispatcher decides. ' + CAVEAT
ADVICE_NO_CONFIRMED_ER = ('Go direct and call the dispatcher. No emergency department with confirmed evidence is close enough to stabilise first. ' + CAVEAT)
ADVICE_STAB_TOO_FAR = ('Go direct and call the dispatcher. The nearest confirmed emergency department saves too little time to stabilise first. ' + CAVEAT)
ADVICE_NONE = ('No listed hospital has a registry claim for this service. Call the dispatcher. ' + CAVEAT)


def validate(data):
    """Return (condition, origin_id, period, from_hospital_id) or raise a contract 400.
    Exactly one of origin_id and from_hospital_id says where the ambulance is."""
    fields = {}
    if data.get('condition') not in CONDITIONS:
        fields['condition'] = 'must be one of ' + ', '.join(CONDITIONS)
    origin, from_hospital = data.get('origin_id'), data.get('from_hospital_id')
    if from_hospital is None:
        if not isinstance(origin, str) or not routing.has_origin(origin):
            fields['origin_id'] = 'unknown origin id (expected o000 to o200)'
    elif origin is not None:
        fields['from_hospital_id'] = 'send either origin_id or from_hospital_id, not both'
    elif not isinstance(from_hospital, str) or registry.get(from_hospital) is None:
        fields['from_hospital_id'] = 'unknown hospital id'
    if data.get('period') not in routing.periods():
        fields['period'] = 'must be one of ' + ', '.join(routing.periods())
    flood = data.get('flood', 'off')
    if flood not in ('auto', 'on', 'off'):
        fields['flood'] = 'must be one of auto, on, off'
    if fields:
        raise bad_request('Invalid match request', fields)
    return data['condition'], origin, data['period'], from_hospital, flood


@lru_cache(maxsize=1)
def _between_hospitals():
    """Free flow seconds from one hospital to another (hosp_to_hosp_s in the OSRM matrix)."""
    M = json.loads((settings.BASE_DIR / 'data' / 'osrm_matrix.json').read_text(encoding='utf-8'))
    cols = {registry.id_for_name(n): i for i, n in enumerate(M['hospitals'])}
    return cols, M['hosp_to_hosp_s']


def _leg_from(origin_id, period, from_hospital_id, flood):
    """A function hospital_id -> (typical, slow, road info) from where the ambulance is now."""
    if from_hospital_id is not None:
        cols, seconds = _between_hospitals()
        row = seconds[cols[from_hospital_id]]

    def leg(hid):
        if from_hospital_id is None and not flood:
            typical, slow = routing.minutes(origin_id, hid, period)
            _, info = routing.road_adjusted(typical, period, routing.pair_key(origin_id, hid))
            return typical, slow, info
        free = routing.free_flow_min(origin_id, hid) if from_hospital_id is None else row[cols[hid]] / 60.0
        typical, info = routing.road_adjusted(free, period, routing.pair_key(origin_id, hid, from_hospital_id), flood)
        return typical, typical * routing.SLOW_FACTOR, info
    return leg


def availability_prior(hospital_id):
    """Chance the hospital can take a new case right now (sim avail_prior). Internal, never in the API response."""
    h = registry.get(hospital_id)
    if h['owner'] == 'Private':   # sim PRIVATE: owner column of registry.csv
        return AVAIL_PRIVATE
    return AVAIL_BIG_MUNICIPAL if h['mcgm_beds'] >= BIG_MUNICIPAL_BEDS else AVAIL_OTHER_MUNICIPAL


def _expected_min(typical, belief, hospital_id):
    """Simplified port of the sim chooser (make_ashwini, line 122):
        c = eta + (1 - pok) * (R + ALT), with pok = belief * availability_prior
    eta is the typical drive time. `belief` is the registry prior moved by learning."""
    pok = belief * availability_prior(hospital_id)
    return typical + (1.0 - pok) * (R + ALT)


def match(condition, origin_id, period, from_hospital_id=None, flood='off'):
    """Rank hospitals from an origin point, or from a hospital that refused at the door (which is left out)."""
    flood_mode = flood == 'on' or (flood == 'auto' and conditions.flood_auto())
    leg = _leg_from(origin_id, period, from_hospital_id, flood_mode)
    service = registry.SERVICE_FOR_CONDITION[condition]
    budget = BUDGET_MIN[condition]
    beliefs = learning.belief_map(service)
    on_duty = duty.by_hospital(service)

    results, excluded = [], []
    for hid in registry.hospital_ids():
        if hid == from_hospital_id:
            continue
        h = registry.get(hid)
        b, learned = beliefs[hid]
        prior = registry.prior(hid, service)
        if prior < GATE_PRIOR:
            excluded.append({'hospital_id': hid, 'name': h['name'],
                             'reason': 'No registry claim for this service (prior %.2f)' % prior})
            continue
        # a hospital known only from a web search needs a clear claim; a vague one is shown in the registry, not ranked
        if registry.web_checked(hid) and (registry.evidence(hid, service) != 'stated' or registry.evidence(hid, 'er') != 'stated'):
            excluded.append({'hospital_id': hid, 'name': h['name'],
                             'reason': 'Web check found no clear claim for this service and a 24x7 emergency department'})
            continue
        typical, slow, road = leg(hid)
        exp = _expected_min(typical, b, hid)
        results.append({
            'hospital_id': hid, 'name': h['name'], 'area': h['area'], 'owner': h['owner'],
            'eligible': True,
            'gate_reason': 'Registry claims this service (prior 0.50 or more)',
            'evidence': registry.evidence(hid, service), 'symbol': registry.symbol(hid, service),
            'belief': round(b, 3),
            'time_typical_min': round(typical, 1), 'time_slow_min': round(slow, 1),
            'within_budget': slow <= budget,
            'expected_min': round(exp, 1),
            'learned': learned,
            'specialist': on_duty.get(hid), 'flood': road['flood'], 'slow_roads': road['slow_roads'],
            '_typical': typical, '_slow': slow, '_expected': exp,
        })
    # a hospital that reports no specialist goes last; past MAX_RESULTS it is still named in `more`
    results.sort(key=lambda r: (r['specialist'] == 'off_duty', r['_expected']))
    for i, r in enumerate(results, start=1):
        r['rank'] = i

    clock = _clock_gate(condition, results, origin_id, period, budget, from_hospital_id, leg)
    # the rest can also treat the case; they are named so the app never shows them as unable to
    more = [{'hospital_id': r['hospital_id'], 'name': r['name'], 'rank': r['rank'], 'off_duty': r['specialist'] == 'off_duty'}
            for r in results[MAX_RESULTS:]]
    results = results[:MAX_RESULTS]
    for r in results:   # internal sort keys must not leak into the response
        for k in ('_typical', '_slow', '_expected'):
            r.pop(k)
    # key order follows the contract: rank first
    results = [{'rank': r['rank'], **{k: v for k, v in r.items() if k != 'rank'}} for r in results]

    return {
        'simulated': True,
        'flood_mode': flood_mode,
        'request': {'condition': condition,
                    **({'origin_id': origin_id} if from_hospital_id is None else {'from_hospital_id': from_hospital_id}),
                    'period': period},
        'budget_min': budget,
        'clock_gate': clock,
        'results': results,
        'more': more,
        'excluded': excluded,
    }


def _clock_gate(condition, results, origin_id, period, budget, from_hospital_id=None, leg=None):
    """Fires when even the fastest eligible hospital is over the budget in the slow case.

    slow_min_to_nearest_capable is the minimum time_slow_min among eligible hospitals. transfer_to is rank 1
    (best expected_min). stabilise_at is the nearest emergency department by typical time, only when that
    hospital is NOT itself eligible for the condition; otherwise null and the advice says go direct."""
    if not results:
        return {'fires': True, 'reason': 'No hospital in the registry passes the capability gate for this condition',
                'slow_min_to_nearest_capable': None, 'stabilise_at': None, 'stabilise_status': 'none', 'transfer_to': None,
                'advice': ADVICE_NONE}
    min_slow = min(r['_slow'] for r in results)
    if condition == 'other':
        return {'fires': False, 'reason': 'No clock gate for general emergencies.',
                'slow_min_to_nearest_capable': round(min_slow, 1), 'stabilise_at': None, 'stabilise_status': 'not_needed', 'transfer_to': None,
                'advice': ADVICE_WITHIN}
    if min_slow <= budget:
        return {'fires': False,
                'reason': 'Nearest capable hospital is about %d min away in the slow case, within the %d min budget' % (round(min_slow), budget),
                'slow_min_to_nearest_capable': round(min_slow, 1), 'stabilise_at': None, 'stabilise_status': 'not_needed', 'transfer_to': None,
                'advice': ADVICE_WITHIN}
    best = results[0]
    stab, status = _stabilise_at(origin_id, period, {r['hospital_id'] for r in results}, best['_slow'], from_hospital_id, leg)
    advice = {'ok': ADVICE_STABILISE, 'nearest_er_is_capable': ADVICE_DIRECT_ER,
              'no_confirmed_er': ADVICE_NO_CONFIRMED_ER, 'too_far': ADVICE_STAB_TOO_FAR}[status]
    return {
        'fires': True,
        'reason': 'Nearest capable hospital is about %d min away in the slow case, over the %d min budget' % (round(min_slow), budget),
        'slow_min_to_nearest_capable': round(min_slow, 1),
        'stabilise_at': stab,
        'stabilise_status': status,
        'transfer_to': {'hospital_id': best['hospital_id'], 'name': best['name']},
        'advice': advice,
    }


def _stabilise_at(origin_id, period, eligible_ids, transfer_slow, from_hospital_id=None, leg=None):
    """Returns (stabilise_at or None, status). Status: ok, nearest_er_is_capable, no_confirmed_er, too_far."""
    leg = leg or _leg_from(origin_id, period, from_hospital_id, False)
    ok = [h for h in registry.hospital_ids() if h != from_hospital_id and registry.prior(h, 'er') >= ER_CONFIRMED_PRIOR
          and not (registry.web_checked(h) and registry.evidence(h, 'er') != 'stated')]
    if not ok:
        return None, 'no_confirmed_er'
    hid = min(ok, key=lambda h: leg(h)[0])
    if hid in eligible_ids:
        return None, 'nearest_er_is_capable'   # the nearest confirmed emergency department can treat the case itself
    typical = leg(hid)[0]
    saved = max(0.0, transfer_slow - typical)
    if saved < MIN_SAVED_MIN and typical > transfer_slow * MIN_SAVED_SHARE:
        return None, 'too_far'
    return {'hospital_id': hid, 'name': registry.name(hid),
            'time_typical_min': round(typical, 1),
            'emergency_evidence': registry.evidence(hid, 'er'),
            'time_saved_min': round(saved, 1)}, 'ok'
