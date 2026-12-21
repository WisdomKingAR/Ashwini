import csv

from django.conf import settings
from django.test import SimpleTestCase

SIM = settings.BASE_DIR / 'data' / 'sim'


def rows(name):
    with open(SIM / name, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


class SimulationSummaryTests(SimpleTestCase):
    def setUp(self):
        self.body = self.client.get('/api/simulation/summary').json()
        self.pol = {p['key']: p for p in self.body['policies']}

    def test_top_level_shape(self):
        self.assertEqual(set(self.body), {'simulated', 'label', 'policies', 'learning_curve', 'edge', 'assumptions'})
        self.assertIs(self.body['simulated'], True)
        self.assertEqual(self.body['label'], 'Simulated results, not a prediction')
        self.assertGreaterEqual(len(self.body['assumptions']), 5)
        self.assertTrue(all(isinstance(a, str) for a in self.body['assumptions']))

    def test_policy_numbers_match_csv(self):
        res = rows('results.csv')

        def at(policy, k):
            return next(r for r in res if r['policy'] == policy and int(r['reporting']) == k)
        learn0 = next(r for r in rows('results_learning_curve.csv') if int(r['reporting']) == 0)
        expect = {
            'b0': at('B0 nearest', 0), 'b1': at('B1 nearest capable', 0), 'b1_prealert': at('B1 + pre-alert', 0),
            'ashwini_0': at('ASHWINI', 0), 'ashwini_learning_0': learn0, 'ashwini_10': at('ASHWINI', 10),
            'oracle': at('Oracle (knows truth)', 0),
        }
        self.assertEqual(set(self.pol), set(expect))
        for key, r in expect.items():
            self.assertEqual(self.pol[key]['mean_min'], float(r['mean_min']), key)
            self.assertEqual(self.pol[key]['p90_min'], float(r['p90_min']), key)

    def test_slide_headline_levels(self):
        # Levels quoted on the slides. The API values come from the csv (checked above); this pins them to the slide figures.
        # 70 hospital run of 21 Dec 2026 (data/sim/results.csv, results_learning_curve.csv). 0.06 covers rounding to one decimal.
        slide = {'b0': 39.84, 'b1': 21.74, 'b1_prealert': 13.98, 'ashwini_0': 13.06, 'ashwini_learning_0': 12.06,
                 'ashwini_10': 12.91, 'oracle': 9.06}
        for key, value in slide.items():
            self.assertAlmostEqual(self.pol[key]['mean_min'], value, delta=0.06, msg=key)

    def test_curve_and_edge(self):
        curve = self.body['learning_curve']
        self.assertEqual(len(curve), len(rows('results_learning_curve.csv')))
        self.assertEqual([c['reporting'] for c in curve], list(range(71)))   # 0 to 70 reporting hospitals
        self.assertEqual(curve[-1]['mean_min'], 11.6)
        self.assertEqual(curve[0], {'reporting': 0, 'mean_min': float(rows('results_learning_curve.csv')[0]['mean_min'])})
        edge = self.body['edge']
        self.assertEqual(len(edge), len(rows('results_edge.csv')))
        peak = next(e for e in edge if e['window'] == 'peak hours' and e['condition'].startswith('heart attack'))
        self.assertEqual(peak['capable_over_45min_pct'], 0.4)
