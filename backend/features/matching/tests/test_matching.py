import json

from django.test import TestCase

from features.learning import service as learning

SHIMPOLI = 'o177'   # nearest origin to 19.23, 72.85 (also checked in routing tests)


def match(client, condition='heart_attack', origin=SHIMPOLI, period='peak'):
    return client.post('/api/match', data=json.dumps({'condition': condition, 'origin_id': origin, 'period': period}),
                       content_type='application/json')


class CapabilityGateTests(TestCase):
    def test_jj_excluded_and_partial_hospitals_included_for_heart_attack(self):
        body = match(self.client).json()
        ids = [r['hospital_id'] for r in body['results']]
        for hid in ('kem', 'fortis', 'lilavati'):
            self.assertIn(hid, ids)
        jj = next(e for e in body['excluded'] if e['hospital_id'] == 'jj')
        self.assertIn('belief 0.15', jj['reason'])
        self.assertNotIn('jj', ids)
        self.assertTrue(all(r['belief'] >= 0.5 for r in body['results']))

    def test_other_condition_uses_er_and_everyone_passes(self):
        body = match(self.client, 'other').json()
        self.assertEqual(len(body['results']), 10)
        self.assertEqual(body['excluded'], [])


class WorkedExampleTests(TestCase):
    """Slide 6: Shimpoli, heart attack, peak."""

    def test_slide_six(self):
        body = match(self.client).json()
        first = body['results'][0]
        self.assertEqual((first['rank'], first['hospital_id']), (1, 'lilavati'))
        self.assertAlmostEqual(first['time_typical_min'], 53.7, delta=0.3)      # 24.4 free flow x 2.2
        self.assertAlmostEqual(first['time_slow_min'], 72.5, delta=0.3)
        self.assertIs(first['within_budget'], False)
        self.assertEqual(body['budget_min'], 45)
        gate = body['clock_gate']
        self.assertIs(gate['fires'], True)
        self.assertGreater(gate['slow_min_to_nearest_capable'], 45)
        self.assertEqual(gate['stabilise_at']['hospital_id'], 'bhagwati')
        self.assertAlmostEqual(gate['stabilise_at']['time_typical_min'], 6.4, delta=0.2)
        self.assertEqual(gate['stabilise_at']['emergency_evidence'], 'not_found')
        self.assertEqual(gate['transfer_to'], {'hospital_id': 'lilavati', 'name': 'Lilavati'})

    def test_ranking_is_by_expected_min_with_alt_penalty(self):
        body = match(self.client).json()
        for r in body['results']:
            self.assertAlmostEqual(r['expected_min'], r['time_typical_min'] + (1 - r['belief']) * 12, delta=0.11)
        mins = [r['expected_min'] for r in body['results']]
        self.assertEqual(mins, sorted(mins))

    def test_gate_does_not_fire_at_night_close_to_hospital(self):
        # Dadar-ish origin, night (x1.0), heart attack: KEM in Parel is a few minutes away.
        body = match(self.client, origin='o041', period='night').json()
        self.assertIs(body['clock_gate']['fires'], False)
        self.assertIsNone(body['clock_gate']['stabilise_at'])
        self.assertIsNone(body['clock_gate']['transfer_to'])
        self.assertLessEqual(body['results'][0]['time_slow_min'], 45)
        self.assertIs(body['results'][0]['within_budget'], True)


class LearningMovesRankingTests(TestCase):
    def test_decline_drops_lilavati_below_gate_and_accept_raises_belief(self):
        """Measured outcome: one decline takes Lilavati cath belief .50 -> .40, which is under the 0.5 gate,
        so it leaves `results` and appears in `excluded` (it does not just move down the ranking)."""
        learning.record_reply('lilavati', 'cath', False)
        body = match(self.client).json()
        self.assertNotIn('lilavati', [r['hospital_id'] for r in body['results']])
        ex = next(e for e in body['excluded'] if e['hospital_id'] == 'lilavati')
        self.assertIn('belief 0.40', ex['reason'])
        self.assertEqual(body['results'][0]['hospital_id'], 'fortis')
        self.assertEqual(body['clock_gate']['transfer_to']['hospital_id'], 'fortis')

    def test_accept_raises_belief_and_lowers_expected_min(self):
        before = next(r for r in match(self.client).json()['results'] if r['hospital_id'] == 'lilavati')
        learning.record_reply('lilavati', 'cath', True)
        after = next(r for r in match(self.client).json()['results'] if r['hospital_id'] == 'lilavati')
        self.assertEqual((before['belief'], after['belief']), (0.5, 0.6))
        self.assertTrue(after['learned'])
        self.assertAlmostEqual(before['expected_min'] - after['expected_min'], 0.1 * 12, delta=0.11)


class ContractShapeTests(TestCase):
    def test_match_shape(self):
        body = match(self.client).json()
        self.assertEqual(set(body), {'simulated', 'request', 'budget_min', 'clock_gate', 'results', 'excluded'})
        self.assertEqual(body['request'], {'condition': 'heart_attack', 'origin_id': SHIMPOLI, 'period': 'peak'})
        self.assertEqual(set(body['clock_gate']), {'fires', 'reason', 'slow_min_to_nearest_capable', 'stabilise_at', 'transfer_to', 'advice'})
        self.assertEqual(set(body['clock_gate']['stabilise_at']), {'hospital_id', 'name', 'time_typical_min', 'emergency_evidence'})
        r = body['results'][0]
        types = dict(rank=int, hospital_id=str, name=str, area=str, owner=str, eligible=bool, gate_reason=str, evidence=str,
                     symbol=str, belief=float, time_typical_min=float, time_slow_min=float, within_budget=bool,
                     expected_min=float, learned=bool)
        self.assertEqual(set(r), set(types))
        for k, t in types.items():
            self.assertIsInstance(r[k], t, k)
        self.assertEqual(set(body['excluded'][0]), {'hospital_id', 'name', 'reason'})

    def test_validation_errors_use_contract_shape(self):
        for payload in ({}, {'condition': 'nope', 'origin_id': SHIMPOLI, 'period': 'peak'},
                        {'condition': 'stroke', 'origin_id': 'o999', 'period': 'peak'},
                        {'condition': 'stroke', 'origin_id': SHIMPOLI, 'period': 'noon'},
                        {'condition': 'stroke', 'origin_id': SHIMPOLI, 'period': 'peak', 'name': 'x'}):
            r = self.client.post('/api/match', data=json.dumps(payload), content_type='application/json')
            self.assertEqual(r.status_code, 400, payload)
            err = r.json()['error']
            self.assertEqual(err['code'], 'bad_request')
            self.assertIsInstance(err['message'], str)
            self.assertIsInstance(err['fields'], dict)

    def test_non_object_body_is_400(self):
        r = self.client.post('/api/match', data='[1]', content_type='application/json')
        self.assertEqual(r.status_code, 400)
