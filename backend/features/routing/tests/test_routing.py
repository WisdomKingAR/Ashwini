from django.test import SimpleTestCase

from features.routing import service


class RoutingTests(SimpleTestCase):
    def test_origin_count_and_ids(self):
        o = service.origins()
        self.assertEqual(len(o), 189)
        self.assertEqual(len({x['id'] for x in o}), 189)
        self.assertEqual((o[0]['id'], o[-1]['id']), ('o000', 'o188'))

    def test_minutes_periods(self):
        free = service.free_flow_min('o177', 'lilavati')
        for period, mult in (('peak', 2.2), ('day', 1.5), ('night', 1.0)):
            typical, slow = service.minutes('o177', 'lilavati', period)
            self.assertAlmostEqual(typical, free * mult)
            self.assertAlmostEqual(slow, typical * 1.35)

    def test_endpoint_has_four_presets_with_shimpoli_and_dahisar(self):
        body = self.client.get('/api/origins').json()
        self.assertEqual(len(body['origins']), 189)
        self.assertEqual({'id', 'lat', 'lon', 'label'}, set(body['origins'][0]))
        self.assertEqual([p['id'] for p in body['presets']], ['shimpoli', 'central', 'eastern', 'dahisar'])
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
