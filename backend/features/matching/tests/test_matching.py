import json
from collections import Counter

from django.conf import settings
from django.test import TestCase

from unittest import mock

from features.learning import service as learning
from features.matching import service as matching
from features.registry import service as registry
from features.routing import service as routing

SHIMPOLI = 'o177'   # nearest origin to 19.23, 72.85 (also checked in routing tests)


def original_21():
    """The registry as it was before the Western line rows: they are the first 21."""
    return mock.patch.object(registry, 'hospital_ids', return_value=list(registry._load())[:21])


def uncapped():
    return mock.patch.object(matching, 'MAX_RESULTS', 1000)


def match(client, condition='heart_attack', origin=SHIMPOLI, period='peak'):
    return client.post('/api/match', data=json.dumps({'condition': condition, 'origin_id': origin, 'period': period}),
                       content_type='application/json')


class CapabilityGateTests(TestCase):
    def test_jj_excluded_and_partial_hospitals_included_for_heart_attack(self):
        with uncapped():
            body = match(self.client).json()
        ids = [r['hospital_id'] for r in body['results']]
        for hid in ('kem', 'fortis', 'lilavati'):
            self.assertIn(hid, ids)
        jj = next(e for e in body['excluded'] if e['hospital_id'] == 'jj')
        self.assertIn('prior 0.15', jj['reason'])
        self.assertNotIn('jj', ids)
        self.assertTrue(all(registry.prior(r['hospital_id'], 'cath') >= 0.5 for r in body['results']))

    def test_other_condition_uses_er_evidence(self):
        with uncapped():
            body = match(self.client, 'other').json()
        self.assertEqual(len(body['results']) + len(body['more']), 53)   # 70 less web checked rows with no clear emergency claim
        out = [e['hospital_id'] for e in body['excluded']]
        self.assertEqual(len(out), 17)
        self.assertTrue(all(registry.web_checked(h) and registry.evidence(h, 'er') != 'stated' for h in out))
        with original_21():
            body = match(self.client, 'other').json()
        self.assertEqual(body['excluded'], [])


class WorkedExampleTests(TestCase):
    """Slide 6: Shimpoli, heart attack, peak."""

    def test_shimpoli_now_has_a_capable_hospital_close_by(self):
        body = match(self.client).json()
        first, gate = body['results'][0], body['clock_gate']
        self.assertEqual((first['rank'], first['hospital_id']), (1, 'aum'))
        self.assertAlmostEqual(first['time_typical_min'], 7.2, delta=0.2)
        self.assertAlmostEqual(first['time_slow_min'], 9.7, delta=0.2)
        self.assertIs(first['within_budget'], True)
        self.assertEqual((gate['fires'], gate['stabilise_status'], gate['stabilise_at']), (False, 'not_needed', None))

    @original_21()
    def test_slide_six(self, _ids):
        body = match(self.client).json()
        first = body['results'][0]
        self.assertEqual((first['rank'], first['hospital_id']), (1, 'kokilaben'))
        self.assertAlmostEqual(first['time_typical_min'], 34.5, delta=0.2)      # free flow x 2.2
        self.assertAlmostEqual(first['time_slow_min'], 46.6, delta=0.2)         # x 1.35, just over the 45 min budget
        self.assertIs(first['within_budget'], False)
        self.assertEqual(body['budget_min'], 45)
        gate = body['clock_gate']
        self.assertIs(gate['fires'], True)
        self.assertGreater(gate['slow_min_to_nearest_capable'], 45)
        self.assertEqual(gate['stabilise_status'], 'ok')
        # Bhagwati (ER not found, prior 0.60) is closer but no longer counts: stabilise_at must be a confirmed ER
        self.assertEqual(gate['stabilise_at']['hospital_id'], 'shatabdi')
        self.assertAlmostEqual(gate['stabilise_at']['time_typical_min'], 9.2, delta=0.2)
        self.assertEqual(gate['stabilise_at']['emergency_evidence'], 'partial')
        self.assertAlmostEqual(gate['stabilise_at']['time_saved_min'], 46.6 - 9.2, delta=0.3)
        self.assertEqual(gate['transfer_to'], {'hospital_id': 'kokilaben', 'name': 'Kokilaben'})

    def test_ranking_uses_availability_weighted_penalty(self):
        body = match(self.client).json()
        for r in body['results']:
            pok = r['belief'] * matching.availability_prior(r['hospital_id'])
            self.assertAlmostEqual(r['expected_min'], r['time_typical_min'] + (1 - pok) * 16, delta=0.11)
        mins = [r['expected_min'] for r in body['results']]
        self.assertEqual(mins, sorted(mins))

    def test_availability_prior_matches_sim(self):
        self.assertEqual([matching.availability_prior(h) for h in ('fortis', 'lilavati', 'hinduja', 'kokilaben')], [.8, .8, .8, .8])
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


@mock.patch.object(matching, 'MAX_RESULTS', 1000)   # Lilavati is outside the 15 shown from Shimpoli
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
        self.assertEqual(len(body['results']), 23)   # heart attack: 23 of 70 pass the cath gate, a decline removes none
        # the gate only names a transfer when it fires, which from Shimpoli it does with the original 21 alone
        with original_21():
            body, _ = self.lilavati()
        self.assertEqual(len(body['results']), 13)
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
    def test_injury_o039_now_goes_to_gleneagles(self):
        gate = match(self.client, 'injury', 'o039', 'peak').json()['clock_gate']
        self.assertIs(gate['fires'], True)
        self.assertEqual((gate['stabilise_status'], gate['stabilise_at']['hospital_id']), ('ok', 'zen'))
        self.assertEqual(gate['transfer_to']['hospital_id'], 'gleneagles-parel')

    @original_21()
    def test_injury_o039_fires_and_stabilises_at_confirmed_er(self, _ids):
        body = match(self.client, 'injury', 'o039', 'peak').json()
        gate = body['clock_gate']
        self.assertIs(gate['fires'], True)    # min slow 31.9 > 30
        self.assertEqual(gate['stabilise_status'], 'ok')
        self.assertEqual(gate['stabilise_at']['hospital_id'], 'zen')
        self.assertEqual(gate['stabilise_at']['emergency_evidence'], 'stated')
        self.assertEqual(gate['transfer_to']['hospital_id'], 'hinduja')
        self.assertTrue(gate['advice'].startswith('Stabilise first'))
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

    def test_heart_attack_o133_no_longer_fires(self):
        # With 21 hospitals Kokilaben is 8.7 min away in the slow case, so the old 45.045 min hair case is gone.
        body = match(self.client, 'heart_attack', 'o133', 'peak').json()
        self.assertEqual(body['clock_gate']['slow_min_to_nearest_capable'], 8.7)
        self.assertIs(body['clock_gate']['fires'], False)
        self.assertEqual(body['clock_gate']['stabilise_status'], 'not_needed')

    def test_gate_fires_only_when_min_slow_exceeds_budget(self):
        def results(*slows):
            return [{'hospital_id': 'kokilaben', 'name': 'Kokilaben', '_slow': s, '_typical': s / 1.35} for s in slows]
        for slows, fires in (((45.0, 60.0), False), ((45.1, 60.0), True), ((70.0, 44.9), False)):
            gate = matching._clock_gate('heart_attack', results(*slows), 'o177', 'peak', 45)
            self.assertIs(gate['fires'], fires, slows)
            self.assertEqual(gate['stabilise_status'] == 'not_needed', not fires)
        # the budget is per condition: 31 min slow fires for injury (30) but not for stroke (45)
        self.assertIs(matching._clock_gate('injury', results(31.0), 'o177', 'peak', 30)['fires'], True)
        self.assertIs(matching._clock_gate('stroke', results(31.0), 'o177', 'peak', 45)['fires'], False)

    def test_real_data_statuses_for_known_origins(self):
        self.assertEqual(match(self.client, 'heart_attack', 'o177', 'peak').json()['clock_gate']['stabilise_status'], 'not_needed')
        with original_21():
            self.assertEqual(match(self.client, 'heart_attack', 'o177', 'peak').json()['clock_gate']['stabilise_status'], 'ok')
        self.assertEqual(match(self.client, 'heart_attack', 'o133', 'peak').json()['clock_gate']['stabilise_status'], 'not_needed')
        self.assertEqual(match(self.client, 'other', 'o177', 'peak').json()['clock_gate']['stabilise_status'], 'not_needed')

    def test_other_never_fires(self):
        for origin in ('o177', 'o039', 'o133', 'o184', 'o165'):
            gate = match(self.client, 'other', origin, 'peak').json()['clock_gate']
            self.assertIs(gate['fires'], False)
            self.assertEqual(gate['stabilise_status'], 'not_needed')
            self.assertEqual(gate['reason'], 'No clock gate for general emergencies.')
            self.assertIsNone(gate['stabilise_at'])
            self.assertIsNone(gate['transfer_to'])

    def test_no_eligible_hospital(self):
        zero = {k: 0.0 for k in registry.PRIOR_SPECIALIST}
        with mock.patch.object(registry, 'PRIOR_SPECIALIST', zero):
            body = match(self.client).json()
        self.assertEqual(body['results'], [])
        self.assertEqual(len(body['excluded']), 70)
        gate = body['clock_gate']
        self.assertIs(gate['fires'], True)
        self.assertEqual(gate['stabilise_status'], 'none')
        self.assertIsNone(gate['transfer_to'])
        self.assertIsNone(gate['slow_min_to_nearest_capable'])
        self.assertIsNone(gate['stabilise_at'])
        self.assertIn('No listed hospital has a registry claim', gate['advice'])
        self.assertIn('dispatcher', gate['advice'])


def _fake_prior(confirmed_er):
    """registry.prior stand in: only the given hospital ids have a confirmed ER (stated); every other ER is 'not found'."""
    real = registry.prior

    def prior(hid, service):
        if service == 'er':
            return 0.95 if hid in confirmed_er else 0.60
        return real(hid, service)
    return prior


class StabiliseRulesTests(TestCase):
    """Unit tests for _stabilise_at with a patched registry prior and patched road minutes (typical, slow)."""

    def run_rule(self, confirmed, minutes_by_id, eligible, transfer_slow):
        mins = lambda origin, hid, period: (minutes_by_id[hid], minutes_by_id[hid] * 1.35)
        with mock.patch.object(registry, 'prior', _fake_prior(confirmed)), mock.patch.object(routing, 'minutes', mins):
            return matching._stabilise_at('o000', 'peak', set(eligible), transfer_slow)

    def all_far(self, **kw):
        base = {h: 90.0 for h in registry.hospital_ids()}
        base.update(kw)
        return base

    def test_ok_saves_at_least_15_minutes(self):
        stab, status = self.run_rule({'zen'}, self.all_far(zen=10.0), {'kokilaben'}, 40.0)
        self.assertEqual(status, 'ok')
        self.assertEqual((stab['hospital_id'], stab['time_typical_min'], stab['time_saved_min']), ('zen', 10.0, 30.0))
        self.assertEqual(stab['emergency_evidence'], registry.evidence('zen', 'er'))

    def test_ok_when_er_is_within_a_third_of_transfer_time_even_if_saving_is_small(self):
        stab, status = self.run_rule({'zen'}, self.all_far(zen=6.0), {'kokilaben'}, 20.0)   # saves 14 < 15 but 6 <= 20/3
        self.assertEqual(status, 'ok')
        self.assertEqual(stab['time_saved_min'], 14.0)

    def test_too_far_when_saving_is_small_and_er_not_close(self):
        stab, status = self.run_rule({'zen'}, self.all_far(zen=30.0), {'kokilaben'}, 40.0)   # saves 10, 30 > 40/3
        self.assertEqual((stab, status), (None, 'too_far'))
        stab, status = self.run_rule({'zen'}, self.all_far(zen=10.0), {'kokilaben'}, 20.0)   # saves 10, 10 > 20/3
        self.assertEqual((stab, status), (None, 'too_far'))

    def test_too_far_when_er_is_farther_than_transfer(self):
        stab, status = self.run_rule({'zen'}, self.all_far(zen=50.0), {'kokilaben'}, 40.0)   # saving would be negative, clamped to 0
        self.assertEqual((stab, status), (None, 'too_far'))

    def test_no_confirmed_er(self):
        self.assertEqual(self.run_rule(set(), self.all_far(zen=1.0), {'kokilaben'}, 60.0), (None, 'no_confirmed_er'))

    def test_unconfirmed_er_is_skipped_even_when_nearer(self):
        # bhagwati has the nearest road time but its ER is only 'not found'; the confirmed one farther away is used
        stab, status = self.run_rule({'zen'}, self.all_far(bhagwati=2.0, zen=12.0), {'kokilaben'}, 50.0)
        self.assertEqual((status, stab['hospital_id']), ('ok', 'zen'))

    def test_nearest_confirmed_er_is_capable_gives_direct(self):
        stab, status = self.run_rule({'kokilaben', 'zen'}, self.all_far(kokilaben=8.0, zen=12.0), {'kokilaben'}, 50.0)
        self.assertEqual((stab, status), (None, 'nearest_er_is_capable'))

    @original_21()
    def test_clock_gate_advice_per_status(self, _ids):
        for status, advice in (('no_confirmed_er', matching.ADVICE_NO_CONFIRMED_ER), ('too_far', matching.ADVICE_STAB_TOO_FAR),
                               ('nearest_er_is_capable', matching.ADVICE_DIRECT_ER)):
            with mock.patch.object(matching, '_stabilise_at', return_value=(None, status)):
                gate = matching.match('heart_attack', SHIMPOLI, 'peak')['clock_gate']
            self.assertIs(gate['fires'], True)
            self.assertEqual((gate['stabilise_status'], gate['stabilise_at'], gate['advice']), (status, None, advice))
            self.assertIn('illustrative', gate['advice'])
        self.assertIn('Go direct', matching.ADVICE_NO_CONFIRMED_ER)
        self.assertIn('Go direct', matching.ADVICE_STAB_TOO_FAR)

    @original_21()
    def test_match_with_no_confirmed_er_in_registry(self, _ids):
        with mock.patch.object(registry, 'prior', _fake_prior(set())):
            gate = matching.match('heart_attack', SHIMPOLI, 'peak')['clock_gate']
        self.assertEqual((gate['fires'], gate['stabilise_status'], gate['stabilise_at']), (True, 'no_confirmed_er', None))
        self.assertEqual(gate['advice'], matching.ADVICE_NO_CONFIRMED_ER)

    def test_time_saved_never_negative(self):
        for origin in ('o177', 'o133', 'o039', 'o000'):
            gate = match(self.client, 'heart_attack', origin, 'peak').json()['clock_gate']
            if gate['stabilise_at']:
                self.assertGreaterEqual(gate['stabilise_at']['time_saved_min'], 0)


STATUSES = {'ok', 'nearest_er_is_capable', 'no_confirmed_er', 'too_far', 'not_needed', 'none'}


class BruteForceTests(TestCase):
    def test_every_origin_condition_period_returns_contract_keys(self):
        top = {'simulated', 'flood_mode', 'request', 'budget_min', 'clock_gate', 'results', 'more', 'excluded'}
        gate_keys = {'fires', 'reason', 'slow_min_to_nearest_capable', 'stabilise_at', 'stabilise_status', 'transfer_to', 'advice'}
        fires, status, n = Counter(), Counter(), 0
        for o in routing.origins():
            for c in matching.CONDITIONS:
                for p in routing.periods():
                    body = matching.match(c, o['id'], p)
                    self.assertEqual(set(body), top)
                    gate = body['clock_gate']
                    self.assertEqual(set(gate), gate_keys)
                    self.assertEqual(len(body['results']), min(15, 70 - len(body['excluded'])))
                    self.assertIn(gate['stabilise_status'], STATUSES)
                    # status and fires agree
                    self.assertEqual(gate['stabilise_status'] == 'not_needed', not gate['fires'])
                    self.assertEqual(gate['stabilise_at'] is not None, gate['stabilise_status'] == 'ok')
                    if c == 'other':
                        self.assertIs(gate['fires'], False)
                    elif body['results']:
                        slows = [r['time_slow_min'] for r in body['results']]
                        if abs(min(slows) - body['budget_min']) > 0.06:   # skip rounding hairs
                            self.assertEqual(gate['fires'], min(slows) > body['budget_min'], (o['id'], c, p))
                    fires[(c, p, gate['fires'])] += 1
                    status[(c, gate['stabilise_status'])] += 1
                    n += 1
        self.assertEqual(n, 201 * 4 * 3)
        print('\nGATE FIRES (condition, period, fires): %s' % sorted(fires.items()))
        print('STABILISE STATUS (condition, status): %s' % sorted(status.items()))


class ContractShapeTests(TestCase):
    @original_21()
    def test_match_shape(self, _ids):
        body = match(self.client).json()
        self.assertEqual(set(body), {'simulated', 'flood_mode', 'request', 'budget_min', 'clock_gate', 'results', 'more', 'excluded'})
        self.assertEqual(body['request'], {'condition': 'heart_attack', 'origin_id': SHIMPOLI, 'period': 'peak'})
        self.assertEqual(set(body['clock_gate']), {'fires', 'reason', 'slow_min_to_nearest_capable', 'stabilise_at', 'stabilise_status', 'transfer_to', 'advice'})
        self.assertEqual(set(body['clock_gate']['stabilise_at']), {'hospital_id', 'name', 'time_typical_min', 'emergency_evidence', 'time_saved_min'})
        r = body['results'][0]
        types = dict(rank=int, hospital_id=str, name=str, area=str, owner=str, eligible=bool, gate_reason=str, evidence=str,
                     symbol=str, belief=float, time_typical_min=float, time_slow_min=float, within_budget=bool,
                     expected_min=float, learned=bool)
        self.assertEqual(set(r), set(types) | {'specialist', 'flood', 'slow_roads'})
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


def match_from(client, hospital='kokilaben', condition='heart_attack', period='peak', **extra):
    body = {'condition': condition, 'from_hospital_id': hospital, 'period': period, **extra}
    return client.post('/api/match', data=json.dumps(body), content_type='application/json')


def matrix_free_flow_min(from_id, to_id):
    M = json.loads((settings.BASE_DIR / 'data' / 'osrm_matrix.json').read_text(encoding='utf-8'))
    cols = [registry.id_for_name(n) for n in M['hospitals']]
    return M['hosp_to_hosp_s'][cols.index(from_id)][cols.index(to_id)] / 60.0


class FromHospitalTests(TestCase):
    """Refused at the door: rank again from the hospital where the ambulance is now."""

    def test_uses_hospital_to_hospital_times_and_leaves_that_hospital_out(self):
        res = match_from(self.client)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['request'], {'condition': 'heart_attack', 'from_hospital_id': 'kokilaben', 'period': 'peak'})
        ids = [r['hospital_id'] for r in body['results']]
        self.assertNotIn('kokilaben', ids)
        self.assertNotIn('kokilaben', [e['hospital_id'] for e in body['excluded']])
        self.assertEqual(len(ids), 15)   # 22 others pass the cath gate, 15 are listed
        with uncapped():
            self.assertEqual(len(match_from(self.client).json()['results']), 22)   # the refusing one is left out
        for r in body['results']:
            hid = r['hospital_id']
            typical, _ = routing.road_adjusted(matrix_free_flow_min('kokilaben', hid), 'peak', routing.pair_key(None, hid, 'kokilaben'))
            self.assertAlmostEqual(r['time_typical_min'], typical, delta=0.06)
            self.assertAlmostEqual(r['time_slow_min'], typical * 1.35, delta=0.06)

    def test_stabilise_never_points_back_to_the_refusing_hospital(self):
        for hid in registry.hospital_ids():
            for condition in matching.CONDITIONS:
                gate = match_from(self.client, hid, condition).json()['clock_gate']
                if gate['stabilise_at']:
                    self.assertNotEqual(gate['stabilise_at']['hospital_id'], hid)

    def test_rejects_unknown_hospital(self):
        res = match_from(self.client, 'nowhere')
        self.assertEqual(res.status_code, 400)
        self.assertIn('from_hospital_id', res.json()['error']['fields'])

    def test_rejects_both_positions_and_neither(self):
        both = match_from(self.client, origin_id=SHIMPOLI)
        self.assertEqual(both.status_code, 400)
        self.assertIn('from_hospital_id', both.json()['error']['fields'])
        neither = self.client.post('/api/match', data=json.dumps({'condition': 'stroke', 'period': 'day'}),
                                   content_type='application/json')
        self.assertEqual(neither.status_code, 400)
        self.assertIn('origin_id', neither.json()['error']['fields'])
