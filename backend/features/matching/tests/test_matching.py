import json

from django.test import TestCase

from unittest import mock

from features.learning import service as learning
from features.matching import service as matching
from features.registry import service as registry
from features.routing import service as routing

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
        self.assertIn('prior 0.15', jj['reason'])
        self.assertNotIn('jj', ids)
        self.assertTrue(all(registry.prior(r['hospital_id'], 'cath') >= 0.5 for r in body['results']))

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
        self.assertAlmostEqual(first['time_typical_min'], 53.8, delta=0.2)      # 24.4 free flow x 2.2
        self.assertAlmostEqual(first['time_slow_min'], 72.6, delta=0.2)
        self.assertIs(first['within_budget'], False)
        self.assertEqual(body['budget_min'], 45)
        gate = body['clock_gate']
        self.assertIs(gate['fires'], True)
        self.assertGreater(gate['slow_min_to_nearest_capable'], 45)
        self.assertEqual(gate['stabilise_at']['hospital_id'], 'bhagwati')
        self.assertAlmostEqual(gate['stabilise_at']['time_typical_min'], 6.4, delta=0.2)
        self.assertEqual(gate['stabilise_at']['emergency_evidence'], 'not_found')
        self.assertAlmostEqual(gate['stabilise_at']['time_saved_min'], 72.6 - 6.4, delta=0.3)
        self.assertEqual(gate['transfer_to'], {'hospital_id': 'lilavati', 'name': 'Lilavati'})

    def test_ranking_uses_availability_weighted_penalty(self):
        body = match(self.client).json()
        for r in body['results']:
            pok = r['belief'] * matching.availability_prior(r['hospital_id'])
            self.assertAlmostEqual(r['expected_min'], r['time_typical_min'] + (1 - pok) * 16, delta=0.11)
        mins = [r['expected_min'] for r in body['results']]
        self.assertEqual(mins, sorted(mins))

    def test_availability_prior_matches_sim(self):
        self.assertEqual([matching.availability_prior(h) for h in ('fortis', 'lilavati', 'hinduja')], [.8, .8, .8])
        self.assertEqual(matching.availability_prior('kem'), .45)      # municipal, 2250 beds
        self.assertEqual(matching.availability_prior('jj'), .45)       # municipal, 1352 beds
        self.assertEqual(matching.availability_prior('bhagwati'), .65) # municipal, 500 beds

    def test_gate_does_not_fire_at_night_close_to_hospital(self):
        # Dadar-ish origin, night (x1.0), heart attack: KEM in Parel is a few minutes away.
        body = match(self.client, origin='o041', period='night').json()
        self.assertIs(body['clock_gate']['fires'], False)
        self.assertIsNone(body['clock_gate']['stabilise_at'])
        self.assertIsNone(body['clock_gate']['transfer_to'])
        self.assertLessEqual(body['results'][0]['time_slow_min'], 45)
        self.assertIs(body['results'][0]['within_budget'], True)


class LearningMovesRankingTests(TestCase):
    def lilavati(self, **kw):
        body = match(self.client, **kw).json()
        return body, next((r for r in body['results'] if r['hospital_id'] == 'lilavati'), None)

    def test_decline_lowers_belief_but_never_changes_eligibility(self):
        _, before = self.lilavati()
        learning.record_reply('lilavati', 'cath', False)
        body, after = self.lilavati()
        self.assertIsNotNone(after, 'a decline must not exclude a hospital with a partial claim')
        self.assertEqual((before['belief'], after['belief']), (0.5, 0.4))
        self.assertTrue(after['learned'])
        self.assertGreater(after['expected_min'], before['expected_min'])
        self.assertNotIn('lilavati', [e['hospital_id'] for e in body['excluded']])
        # many declines: belief goes lower still, hospital stays eligible
        for _ in range(30):
            learning.record_reply('lilavati', 'cath', False)
        body, after = self.lilavati()
        self.assertIsNotNone(after)
        self.assertLess(after['belief'], 0.2)
        self.assertEqual(len(body['results']), 3)
        self.assertEqual(body['clock_gate']['transfer_to']['hospital_id'], body['results'][0]['hospital_id'])

    def test_accept_raises_belief_and_lowers_expected_min(self):
        _, before = self.lilavati()
        learning.record_reply('lilavati', 'cath', True)
        _, after = self.lilavati()
        self.assertEqual((before['belief'], after['belief']), (0.5, 0.6))
        self.assertTrue(after['learned'])
        # pok moves by 0.1 * 0.8, penalty weight is 16
        self.assertAlmostEqual(before['expected_min'] - after['expected_min'], 0.1 * 0.8 * 16, delta=0.11)

    def test_excluded_reason_uses_prior_not_learned_belief(self):
        for _ in range(5):
            learning.record_reply('jj', 'cath', True)   # learned belief rises, still excluded
        body = match(self.client).json()
        jj = next(e for e in body['excluded'] if e['hospital_id'] == 'jj')
        self.assertEqual(jj['reason'], 'No registry claim for this service (prior 0.15)')


class ClockGateTests(TestCase):
    def test_nearest_er_capable_gives_null_stabilise(self):
        body = match(self.client, 'injury', 'o039', 'peak').json()
        gate = body['clock_gate']
        self.assertIs(gate['fires'], True)    # min slow 31.9 > 30
        self.assertIsNone(gate['stabilise_at'])
        self.assertIsNotNone(gate['transfer_to'])
        self.assertTrue(gate['advice'].startswith('Go direct. The nearest emergency department can also treat this case.'))
        self.assertIn('illustrative', gate['advice'])

    def test_fires_on_minimum_slow_time_not_rank_one(self):
        # injury peak o156: rank 1 (hbt) and the minimum slow time agree and are within the 30 min budget
        body = match(self.client, 'injury', 'o156', 'peak').json()
        self.assertIs(body['clock_gate']['fires'], False)
        self.assertEqual(body['clock_gate']['slow_min_to_nearest_capable'], min(r['time_slow_min'] for r in body['results']))
        # stroke peak o020: rank 1 (kem, 22.7) is NOT the min slow hospital (jj, 21.3); the gate reads the minimum
        body = match(self.client, 'stroke', 'o020', 'peak').json()
        slows = [r['time_slow_min'] for r in body['results']]
        self.assertNotEqual(body['results'][0]['time_slow_min'], min(slows))
        self.assertEqual(body['clock_gate']['slow_min_to_nearest_capable'], min(slows))
        self.assertIs(body['clock_gate']['fires'], False)

    def test_heart_attack_o133_fires_only_by_a_hair(self):
        # Lilavati slow time is 45.045 min, the only capable hospital near; nothing is within the 45 min budget.
        body = match(self.client, 'heart_attack', 'o133', 'peak').json()
        self.assertEqual(body['clock_gate']['slow_min_to_nearest_capable'], 45.0)
        self.assertIs(body['clock_gate']['fires'], True)
        self.assertEqual(body['clock_gate']['stabilise_at']['hospital_id'], 'cooper')

    def test_other_never_fires(self):
        for origin in ('o177', 'o039', 'o133'):
            gate = match(self.client, 'other', origin, 'peak').json()['clock_gate']
            self.assertIs(gate['fires'], False)
            self.assertEqual(gate['reason'], 'No clock gate for general emergencies.')
            self.assertIsNone(gate['stabilise_at'])
            self.assertIsNone(gate['transfer_to'])

    def test_no_eligible_hospital(self):
        zero = {k: 0.0 for k in registry.PRIOR_SPECIALIST}
        with mock.patch.object(registry, 'PRIOR_SPECIALIST', zero):
            body = match(self.client).json()
        self.assertEqual(body['results'], [])
        self.assertEqual(len(body['excluded']), 10)
        gate = body['clock_gate']
        self.assertIs(gate['fires'], True)
        self.assertIsNone(gate['transfer_to'])
        self.assertIsNone(gate['slow_min_to_nearest_capable'])
        self.assertIsNone(gate['stabilise_at'])
        self.assertIn('No listed hospital has a registry claim', gate['advice'])
        self.assertIn('dispatcher', gate['advice'])

    def test_time_saved_never_negative(self):
        for origin in ('o177', 'o133', 'o039', 'o000'):
            gate = match(self.client, 'heart_attack', origin, 'peak').json()['clock_gate']
            if gate['stabilise_at']:
                self.assertGreaterEqual(gate['stabilise_at']['time_saved_min'], 0)


class BruteForceTests(TestCase):
    def test_every_origin_condition_period_returns_contract_keys(self):
        top = {'simulated', 'request', 'budget_min', 'clock_gate', 'results', 'excluded'}
        gate_keys = {'fires', 'reason', 'slow_min_to_nearest_capable', 'stabilise_at', 'transfer_to', 'advice'}
        n = 0
        for o in routing.origins():
            for c in matching.CONDITIONS:
                for p in routing.periods():
                    body = matching.match(c, o['id'], p)
                    self.assertEqual(set(body), top)
                    self.assertEqual(set(body['clock_gate']), gate_keys)
                    self.assertEqual(len(body['results']) + len(body['excluded']), 10)
                    n += 1
        self.assertEqual(n, 189 * 4 * 3)


class ContractShapeTests(TestCase):
    def test_match_shape(self):
        body = match(self.client).json()
        self.assertEqual(set(body), {'simulated', 'request', 'budget_min', 'clock_gate', 'results', 'excluded'})
        self.assertEqual(body['request'], {'condition': 'heart_attack', 'origin_id': SHIMPOLI, 'period': 'peak'})
        self.assertEqual(set(body['clock_gate']), {'fires', 'reason', 'slow_min_to_nearest_capable', 'stabilise_at', 'transfer_to', 'advice'})
        self.assertEqual(set(body['clock_gate']['stabilise_at']), {'hospital_id', 'name', 'time_typical_min', 'emergency_evidence', 'time_saved_min'})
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
