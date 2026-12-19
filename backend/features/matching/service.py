"""Matching: capability gate, expected time ranking, clock gate. Decision support only; the dispatcher decides.

The app implements a SIMPLIFIED version of the simulated policy ASHWINI (data/sim/ashwini_sim_reference.py):
no live availability feed, it learns only from pre-alert replies, and the ledger decays per reply. The minutes in
the deck belong to the simulated policy, not to this API.

Eligibility is static: a hospital is eligible when its registry PRIOR for the service is >= 0.5. The learned belief
never gates. Learning only moves `belief` and `expected_min`, so a hospital with a partial claim stays eligible
forever and a decline just pushes it down the ranking.
"""
from config.api import bad_request
from features.learning import service as learning
from features.registry import service as registry
from features.routing import service as routing

GATE_PRIOR = 0.5    # sim policy B1: candidates are hospitals with registry prior >= .5 for the service

# Ranking constants, from the simulation reference (c = eta + (1 - pok) * (R + ALT), pok = belief * availability).
R = 4.0             # sim BASE["R"] (line 48): minutes until a hospital replies to a pre-alert
ALT = 12.0          # sim BASE["ALT"] (line 50): planning estimate of extra minutes after a failed first choice
PRIVATE_IDS = ('fortis', 'lilavati', 'hinduja')   # sim PRIVATE (line 32)
AVAIL_PRIVATE = 0.80        # sim avail_prior (lines 33 to 35): private hospitals
AVAIL_BIG_MUNICIPAL = 0.45  # municipal with mcgm_beds >= 1000
AVAIL_OTHER_MUNICIPAL = 0.65
BIG_MUNICIPAL_BEDS = 1000

# ILLUSTRATIVE budgets in minutes, pending a clinician. Not medical guidance.
BUDGET_MIN = {'heart_attack': 45, 'stroke': 45, 'injury': 30, 'other': 30}

CONDITIONS = tuple(BUDGET_MIN)

CAVEAT = 'Budget is illustrative, not clinician reviewed.'
ADVICE_STABILISE = ('Stabilise first at the nearest emergency department, send a pre-alert for transfer. '
                    'Dispatcher decides. ' + CAVEAT)
ADVICE_DIRECT_ER = 'Go direct. The nearest emergency department can also treat this case. ' + CAVEAT
ADVICE_WITHIN = 'Go directly to the top ranked hospital and send a pre-alert. Dispatcher decides. ' + CAVEAT
ADVICE_NONE = ('No listed hospital has a registry claim for this service. Call the dispatcher. ' + CAVEAT)


def validate(data):
    """Return (condition, origin_id, period) or raise a contract 400."""
    fields = {}
    if data.get('condition') not in CONDITIONS:
        fields['condition'] = 'must be one of ' + ', '.join(CONDITIONS)
    origin = data.get('origin_id')
    if not isinstance(origin, str) or not routing.has_origin(origin):
        fields['origin_id'] = 'unknown origin id (expected o000 to o188)'
    if data.get('period') not in routing.periods():
        fields['period'] = 'must be one of ' + ', '.join(routing.periods())
    if fields:
        raise bad_request('Invalid match request', fields)
    return data['condition'], origin, data['period']


def availability_prior(hospital_id):
    """Chance the hospital can take a new case right now (sim avail_prior). Internal, never in the API response."""
    if hospital_id in PRIVATE_IDS:
        return AVAIL_PRIVATE
    return AVAIL_BIG_MUNICIPAL if registry.get(hospital_id)['mcgm_beds'] >= BIG_MUNICIPAL_BEDS else AVAIL_OTHER_MUNICIPAL


def _expected_min(typical, belief, hospital_id):
    """Simplified port of the sim chooser (make_ashwini, line 122):
        c = eta + (1 - pok) * (R + ALT), with pok = belief * availability_prior
    eta is the typical drive time. `belief` is the registry prior moved by learning."""
    pok = belief * availability_prior(hospital_id)
    return typical + (1.0 - pok) * (R + ALT)


def match(condition, origin_id, period):
    service = registry.SERVICE_FOR_CONDITION[condition]
    budget = BUDGET_MIN[condition]
    beliefs = learning.belief_map(service)

    results, excluded = [], []
    for hid in registry.hospital_ids():
        h = registry.get(hid)
        b, learned = beliefs[hid]
        prior = registry.prior(hid, service)
        if prior < GATE_PRIOR:
            excluded.append({'hospital_id': hid, 'name': h['name'],
                             'reason': 'No registry claim for this service (prior %.2f)' % prior})
            continue
        typical, slow = routing.minutes(origin_id, hid, period)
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
            '_typical': typical, '_slow': slow, '_expected': exp,
        })
    results.sort(key=lambda r: r['_expected'])
    for i, r in enumerate(results, start=1):
        r['rank'] = i

    clock = _clock_gate(condition, results, origin_id, period, budget)
    for r in results:   # internal sort keys must not leak into the response
        for k in ('_typical', '_slow', '_expected'):
            r.pop(k)
    # key order follows the contract: rank first
    results = [{'rank': r['rank'], **{k: v for k, v in r.items() if k != 'rank'}} for r in results]

    return {
        'simulated': True,
        'request': {'condition': condition, 'origin_id': origin_id, 'period': period},
        'budget_min': budget,
        'clock_gate': clock,
        'results': results,
        'excluded': excluded,
    }


def _clock_gate(condition, results, origin_id, period, budget):
    """Fires when even the fastest eligible hospital is over the budget in the slow case.

    slow_min_to_nearest_capable is the minimum time_slow_min among eligible hospitals. transfer_to is rank 1
    (best expected_min). stabilise_at is the nearest emergency department by typical time, only when that
    hospital is NOT itself eligible for the condition; otherwise null and the advice says go direct."""
    if not results:
        return {'fires': True, 'reason': 'No hospital in the registry passes the capability gate for this condition',
                'slow_min_to_nearest_capable': None, 'stabilise_at': None, 'transfer_to': None,
                'advice': ADVICE_NONE}
    min_slow = min(r['_slow'] for r in results)
    if condition == 'other':
        return {'fires': False, 'reason': 'No clock gate for general emergencies.',
                'slow_min_to_nearest_capable': round(min_slow, 1), 'stabilise_at': None, 'transfer_to': None,
                'advice': ADVICE_WITHIN}
    if min_slow <= budget:
        return {'fires': False,
                'reason': 'Nearest capable hospital is about %d min away in the slow case, within the %d min budget' % (round(min_slow), budget),
                'slow_min_to_nearest_capable': round(min_slow, 1), 'stabilise_at': None, 'transfer_to': None,
                'advice': ADVICE_WITHIN}
    best = results[0]
    stab = _stabilise_at(origin_id, period, {r['hospital_id'] for r in results}, best['_slow'])
    return {
        'fires': True,
        'reason': 'Nearest capable hospital is about %d min away in the slow case, over the %d min budget' % (round(min_slow), budget),
        'slow_min_to_nearest_capable': round(min_slow, 1),
        'stabilise_at': stab,
        'transfer_to': {'hospital_id': best['hospital_id'], 'name': best['name']},
        'advice': ADVICE_STABILISE if stab else ADVICE_DIRECT_ER,
    }


def _stabilise_at(origin_id, period, eligible_ids, transfer_slow):
    ok = [h for h in registry.hospital_ids() if registry.prior(h, 'er') >= GATE_PRIOR]
    if not ok:
        return None
    hid = min(ok, key=lambda h: routing.minutes(origin_id, h, period)[0])
    if hid in eligible_ids:
        return None   # the nearest emergency department can treat the case itself
    typical = routing.minutes(origin_id, hid, period)[0]
    return {'hospital_id': hid, 'name': registry.name(hid),
            'time_typical_min': round(typical, 1),
            'emergency_evidence': registry.evidence(hid, 'er'),
            'time_saved_min': round(max(0.0, transfer_slow - typical), 1)}
