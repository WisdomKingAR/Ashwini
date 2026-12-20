"""The registry now runs up the Western line to Virar: what may be ranked, how many, and from where."""
import json
from unittest import mock

from django.test import TestCase

from features.matching import service as matching
from features.registry import service as registry
from features.routing import service as routing

NO_CAP = 1000


def post(client, condition, origin, period='peak'):
    return client.post('/api/match', data=json.dumps({'condition': condition, 'origin_id': origin, 'period': period}),
                       content_type='application/json')


def web_checked_without_er():
    return [h['id'] for h in registry.hospitals()
            if h['evidence_level'].startswith('web check:') and h['services']['er']['evidence'] == 'not_found']


class UnconfirmedNewEmergencyTests(TestCase):
    def test_not_ranked_for_other(self):
        new = web_checked_without_er()
        self.assertTrue(new)
        with mock.patch.object(matching, 'MAX_RESULTS', NO_CAP, create=True):
            body = matching.match('other', 'o177', 'peak')
        ids = {r['hospital_id'] for r in body['results']}
        self.assertFalse(ids & set(new))
        self.assertLessEqual(set(new), {e['hospital_id'] for e in body['excluded']})
        self.assertIn('bhagwati', ids)   # an original row with the same evidence behaves as before

    def test_never_a_stabilise_stop_even_when_nearest(self):
        new = web_checked_without_er()
        mins = lambda origin, hid, period: (1.0, 1.35) if hid in new else (20.0, 27.0)
        with mock.patch.object(routing, 'minutes', mins):
            stab, _ = matching._stabilise_at('o000', 'peak', set(), 90.0)
        self.assertNotIn(stab['hospital_id'], new)


class ResultCapTests(TestCase):
    def test_capped_at_15_with_ranks_1_to_n(self):
        for condition in matching.CONDITIONS:
            body = post(self.client, condition, 'o177').json()
            self.assertEqual([r['rank'] for r in body['results']], list(range(1, 16)), condition)

    def test_cap_changes_neither_rank_one_nor_the_clock_gate(self):
        for origin in ('o020', 'o177', 'o200'):
            for condition in matching.CONDITIONS:
                with mock.patch.object(matching, 'MAX_RESULTS', NO_CAP, create=True):
                    full = matching.match(condition, origin, 'peak')
                for cap in (1, 15):
                    with mock.patch.object(matching, 'MAX_RESULTS', cap, create=True):
                        short = matching.match(condition, origin, 'peak')
                    self.assertEqual(short['results'], full['results'][:cap])
                    self.assertEqual(short['clock_gate'], full['clock_gate'])
                    self.assertEqual(short['excluded'], full['excluded'])


class NorthernOriginTests(TestCase):
    def test_origin_range_runs_to_o200(self):
        self.assertEqual(post(self.client, 'stroke', 'o200').status_code, 200)
        res = post(self.client, 'stroke', 'o201')
        self.assertEqual(res.status_code, 400)
        self.assertIn('o000 to o200', res.json()['error']['fields']['origin_id'])

    def test_virar_and_vasai_presets(self):
        presets = {p['id']: p for p in routing.presets()}
        for pid, label, lat in (('virar', 'Virar', 19.45), ('vasai', 'Vasai', 19.38)):
            p = presets[pid]
            self.assertEqual(p['label'], label)
            self.assertIn('far north example', p['note'])
            origin = next(o for o in routing.origins() if o['id'] == p['origin_id'])
            self.assertAlmostEqual(origin['lat'], lat, delta=0.01)

    def test_heart_attack_from_virar_vasai_mira_road_and_borivali(self):
        presets = {p['id']: p['origin_id'] for p in routing.presets()}
        for place, origin in (('virar', presets['virar']), ('vasai', presets['vasai']), ('mira road', 'o189'),
                              ('borivali', presets['shimpoli'])):
            body = post(self.client, 'heart_attack', origin).json()
            results, gate = body['results'], body['clock_gate']
            first = results[0]
            self.assertTrue(all(registry.prior(r['hospital_id'], 'cath') >= 0.5 for r in results), place)
            # sensible: the belief penalty is at most R + ALT, so rank 1 is never much farther than the closest one
            self.assertLessEqual(first['time_typical_min'],
                                 min(r['time_typical_min'] for r in results) + matching.R + matching.ALT, place)
            self.assertEqual(gate['fires'], gate['slow_min_to_nearest_capable'] > 45, place)
            if gate['fires']:
                self.assertIn(gate['stabilise_status'], ('ok', 'nearest_er_is_capable', 'no_confirmed_er', 'too_far'))
                self.assertTrue(gate['advice'].startswith(('Stabilise first', 'Go direct')), place)
                self.assertEqual(gate['transfer_to']['hospital_id'], first['hospital_id'])
                if gate['stabilise_at']:
                    self.assertGreaterEqual(registry.prior(gate['stabilise_at']['hospital_id'], 'er'),
                                            matching.ER_CONFIRMED_PRIOR)
            print('\nHEART ATTACK peak from %s (%s): rank 1 %s, %.1f typical / %.1f slow min, gate fires=%s %s stab=%s: %s'
                  % (place, origin, first['hospital_id'], first['time_typical_min'], first['time_slow_min'], gate['fires'],
                     gate['stabilise_status'], gate['stabilise_at'], gate['advice']))


class VagueClaimTest(TestCase):
    """A web checked hospital is ranked, or used to stabilise, only on a clear claim."""

    def test_no_web_checked_hospital_is_ranked_on_a_vague_claim(self):
        for condition, service in registry.SERVICE_FOR_CONDITION.items():
            body = matching.match(condition, 'o200', 'peak')
            for row in body['results'] + body['more']:
                if registry.web_checked(row['hospital_id']):
                    self.assertEqual(registry.evidence(row['hospital_id'], service), 'stated', row['hospital_id'])
            stab = body['clock_gate']['stabilise_at']
            if stab and registry.web_checked(stab['hospital_id']):
                self.assertEqual(stab['emergency_evidence'], 'stated')

    def test_every_hospital_is_ranked_named_in_more_or_excluded(self):
        for condition in matching.CONDITIONS:
            body = matching.match(condition, 'o177', 'peak')
            ids = [r['hospital_id'] for r in body['results'] + body['more'] + body['excluded']]
            self.assertEqual(sorted(ids), sorted(registry.hospital_ids()))
            self.assertEqual([r['rank'] for r in body['results'] + body['more']], list(range(1, len(body['results']) + len(body['more']) + 1)))

    def test_web_checked_hospital_without_a_stated_emergency_department_is_never_ranked(self):
        for condition in matching.CONDITIONS:
            body = matching.match(condition, 'o200', 'peak')
            for row in body['results'] + body['more']:
                if registry.web_checked(row['hospital_id']):
                    self.assertEqual(registry.evidence(row['hospital_id'], 'er'), 'stated', row['hospital_id'])
