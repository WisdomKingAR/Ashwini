"""Simulation summary, read from the precomputed files in data/sim. Never recomputed at request time."""
import csv
import json
from functools import lru_cache

from django.conf import settings

SIM = settings.BASE_DIR / 'data' / 'sim'


def _rows(name):
    with open(SIM / name, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def _pick(rows, policy, reporting):
    return next(r for r in rows if r['policy'] == policy and int(r['reporting']) == reporting)


@lru_cache(maxsize=1)
def _build():
    results = _rows('results.csv')
    curve = _rows('results_learning_curve.csv')
    edge = _rows('results_edge.csv')
    base = json.loads((SIM / 'summary.json').read_text(encoding='utf-8'))['base_params']

    def pol(key, label, r):
        return {'key': key, 'label': label, 'mean_min': float(r['mean_min']), 'p90_min': float(r['p90_min'])}

    k0 = next(r for r in curve if int(r['reporting']) == 0)
    policies = [
        pol('b0', 'B0 nearest hospital', _pick(results, 'B0 nearest', 0)),
        pol('b1', 'B1 nearest capable hospital', _pick(results, 'B1 nearest capable', 0)),
        pol('b1_prealert', 'B1 + pre-alert', _pick(results, 'B1 + pre-alert', 0)),
        pol('ashwini_0', 'ASHWINI at 0 reporting', _pick(results, 'ASHWINI', 0)),
        pol('ashwini_learning_0', 'ASHWINI with learning at 0 reporting', k0),
        pol('ashwini_10', 'ASHWINI at 10 reporting', _pick(results, 'ASHWINI', 10)),
        pol('oracle', 'Oracle (knows the truth)', _pick(results, 'Oracle (knows truth)', 0)),
    ]
    return {
        'simulated': True,
        'label': 'Simulated results, not a prediction',
        'policies': policies,
        'learning_curve': [{'reporting': int(r['reporting']), 'mean_min': float(r['mean_min'])} for r in curve],
        'edge': [{
            'window': r['window'], 'condition': r['condition'],
            'capable_over_45min_pct': float(r['capable_over_45min_pct']),
            'nearest_ed_median_min': float(r['nearest_ED_median_min']),          # extra, useful for the app
            'nearest_capable_median_min': float(r['nearest_capable_median_min']),  # extra, useful for the app
        } for r in edge],
        'assumptions': _assumptions(base),
    }


def _assumptions(b):
    """Plain language list. Numbers come from the sim BASE parameters in summary.json; the first four are fixed sim design facts."""
    return [
        'Hospitals are full 20 to 55% of the time (private 20%, large municipal 55%, others 35%)',
        'A service with only partial evidence in the registry really exists 50% of the time',
        'Hospital replies to pre-alerts are truthful',
        'A reply arrives in %g minutes, %d%% of the time' % (b['R'], round(b['q_reply'] * 100)),
        'Road times are OSRM free flow times with assumed traffic factors: higher on the five named corridors, %g elsewhere at peak, %g by day and %g at night' % (b['peak'], b['day'], b['night']),
        'A live feed that reports hospital state is wrong %d%% of the time' % round(b['stale'] * 100),
        'Arriving at a hospital that cannot take the case costs %g minutes' % b['W'],
        'After a failed first choice, %g extra minutes are planned for' % b['ALT'],
        'If no hospital takes the case after four tries, the patient queues %g minutes' % b['QUEUE'],
        'Each result averages %d incidents across %d simulated worlds' % (b['N'], b['WORLDS']),
        'Capability truth, bed availability and hospital replies are synthetic; hospital locations and road times are real inputs',
    ]


def summary():
    return _build()
