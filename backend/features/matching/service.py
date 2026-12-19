"""Matching: capability gate, expected time ranking, clock gate. Decision support only; the dispatcher decides."""
from config.api import bad_request
from features.learning import service as learning
from features.registry import service as registry
from features.routing import service as routing

GATE_BELIEF = 0.5   # sim policy B1: candidates are hospitals with registry belief >= .5 for the service
ALT = 12.0          # sim BASE["ALT"]: planning estimate of extra minutes after a failed first choice

# ILLUSTRATIVE budgets in minutes, pending a clinician. Not medical guidance.
BUDGET_MIN = {'heart_attack': 45, 'stroke': 45, 'injury': 30, 'other': 30}

CONDITIONS = tuple(BUDGET_MIN)

ADVICE = ('Stabilise first at the nearest emergency department, send a pre-alert for transfer. '
          'Dispatcher decides. Budget is illustrative, not clinician reviewed.')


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


def _expected_min(typical, belief):
    """Port of the ASHWINI chooser in make_ashwini() of the sim reference:
        c = eta(pos, o, m, h) + (1 - pok) * (R + ALT)
    Here eta is the typical drive time and pok is the registry belief. The contract keeps only the ALT=12
    penalty weighted by (1 - belief); the sim's extra R (reply wait) is dropped because the app ranks before any reply."""
    return typical + (1.0 - belief) * ALT


def match(condition, origin_id, period):
    service = registry.SERVICE_FOR_CONDITION[condition]
    budget = BUDGET_MIN[condition]
    beliefs = learning.belief_map(service)

    results, excluded = [], []
    for hid in registry.hospital_ids():
        h = registry.get(hid)
        b, learned = beliefs[hid]
        if b < GATE_BELIEF:
            excluded.append({'hospital_id': hid, 'name': h['name'],
                             'reason': 'No registry claim for this service (belief %.2f)' % b})
            continue
        typical, slow = routing.minutes(origin_id, hid, period)
        results.append({
            'hospital_id': hid, 'name': h['name'], 'area': h['area'], 'owner': h['owner'],
            'eligible': True,
            'gate_reason': 'Registry claims this service (belief 0.50 or more)',
            'evidence': registry.evidence(hid, service), 'symbol': registry.symbol(hid, service),
            'belief': round(b, 3),
            'time_typical_min': round(typical, 1), 'time_slow_min': round(slow, 1),
            'within_budget': slow <= budget,
            'expected_min': round(_expected_min(typical, b), 1),
            'learned': learned,
            '_typical': typical, '_slow': slow, '_expected': _expected_min(typical, b),
        })
    results.sort(key=lambda r: r['_expected'])
    for i, r in enumerate(results, start=1):
        r['rank'] = i

    clock = _clock_gate(results, origin_id, period, budget)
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


def _clock_gate(results, origin_id, period, budget):
    """Fires when the slow case time to the best capable hospital is over the budget.

    'Best capable' is rank 1 (the hospital ASHWINI would send to), which equals the nearest capable one whenever
    the beliefs tie. stabilise_at is the nearest hospital by typical time whose ER belief is >= .5."""
    if not results:
        return {'fires': True, 'reason': 'No hospital in the registry passes the capability gate for this condition',
                'slow_min_to_nearest_capable': None, 'stabilise_at': _stabilise_at(origin_id, period),
                'transfer_to': None, 'advice': ADVICE}
    best = results[0]
    slow = best['_slow']
    if slow <= budget:
        return {'fires': False, 'reason': 'Best capable hospital is about %d min away in the slow case, within the %d min budget' % (round(slow), budget),
                'slow_min_to_nearest_capable': round(slow, 1), 'stabilise_at': None, 'transfer_to': None,
                'advice': 'Go directly to the top ranked hospital and send a pre-alert. Dispatcher decides. Budget is illustrative, not clinician reviewed.'}
    stab = _stabilise_at(origin_id, period)
    if stab and stab['hospital_id'] == best['hospital_id']:
        stab = None   # the nearest emergency department is the capable hospital itself, nothing to stabilise at first
    return {
        'fires': True,
        'reason': 'Best capable hospital is about %d min away in the slow case, over the %d min budget' % (round(slow), budget),
        'slow_min_to_nearest_capable': round(slow, 1),
        'stabilise_at': stab,
        'transfer_to': {'hospital_id': best['hospital_id'], 'name': best['name']},
        'advice': ADVICE,
    }


def _stabilise_at(origin_id, period):
    er = learning.belief_map('er')
    ok = [h for h in registry.hospital_ids() if er[h][0] >= GATE_BELIEF]
    if not ok:
        return None
    hid = min(ok, key=lambda h: routing.minutes(origin_id, h, period)[0])
    return {'hospital_id': hid, 'name': registry.name(hid),
            'time_typical_min': round(routing.minutes(origin_id, hid, period)[0], 1),
            'emergency_evidence': registry.evidence(hid, 'er')}
