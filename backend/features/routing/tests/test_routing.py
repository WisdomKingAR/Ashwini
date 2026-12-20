from django.test import SimpleTestCase

from features.routing import service


class RoutingTests(SimpleTestCase):
    def test_origin_count_and_ids(self):
        o = service.origins()
        self.assertEqual(len(o), 201)
        self.assertEqual(len({x['id'] for x in o}), 201)
        self.assertEqual((o[0]['id'], o[-1]['id']), ('o000', 'o200'))

    def test_minutes_periods(self):
        free = service.free_flow_min('o177', 'lilavati')
        # named corridors may add to the city wide multiplier, never take it below; night is free flow
        for period, low, high in (('peak', 2.2, 2.7), ('day', 1.5, 1.72), ('night', 1.0, 1.0)):
            typical, slow = service.minutes('o177', 'lilavati', period)
            self.assertGreaterEqual(typical, free * low - 1e-6)
            self.assertLessEqual(typical, free * high + 1e-6)
            self.assertAlmostEqual(slow, typical * 1.35)

    def test_flood_detour_is_never_faster_than_the_usual_route(self):
        for key in service._profile():
            for period in ('peak', 'day', 'night'):
                usual, _ = service.road_adjusted(10.0, period, key, False)
                wet, _ = service.road_adjusted(10.0, period, key, True)
                self.assertGreaterEqual(wet, usual - 1e-9, key)

    def test_every_pair_has_a_time_with_and_without_flood(self):
        # includes a pickup point that sits on the hospital itself (stored route of zero seconds)
        profile = service._profile()
        for key in profile:
            for flood in (False, True):
                typical, _info = service.road_adjusted(10.0, 'peak', key, flood)
                self.assertGreater(typical, 0, key)

    def test_endpoint_has_six_presets_with_shimpoli_and_dahisar(self):
        body = self.client.get('/api/origins').json()
        self.assertEqual(len(body['origins']), 201)
        self.assertEqual({'id', 'lat', 'lon', 'label'}, set(body['origins'][0]))
        self.assertEqual([p['id'] for p in body['presets']], ['shimpoli', 'central', 'eastern', 'dahisar', 'virar', 'vasai'])
        shim = body['presets'][0]
        self.assertEqual(shim['origin_id'], 'o177')
        self.assertIn('19.230, 72.850', shim['note'])
        dah = body['presets'][3]
        self.assertEqual((dah['label'], dah['origin_id']), ('Dahisar East', 'o184'))
        self.assertIn('19.250, 72.860', dah['note'])
        self.assertIn('far hospital example', dah['note'])
        for p in body['presets']:
            self.assertEqual(set(p), {'id', 'label', 'origin_id', 'note'})
            self.assertTrue(service.has_origin(p['origin_id']))
