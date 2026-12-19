from django.test import TestCase

from features.learning import service

from features.prealert.models import PreAlert

class LedgerTests(TestCase):
    def test_empty_ledger_gives_prior(self):
        self.assertEqual(service.belief('lilavati', 'cath'), .5)
        self.assertEqual(service.entries(), [])

    def test_accept_formula_by_hand(self):
        # prior .5, n0 4: (4*.5 + 1) / (4 + 1) = 0.6
        r = service.record_reply('lilavati', 'cath', True)
        self.assertEqual((r['belief_before'], r['belief_after']), (0.5, 0.6))
        self.assertAlmostEqual(service.belief('lilavati', 'cath'), 0.6)
        self.assertEqual((r['n'], r['accepts'], r['declines']), (1, 1, 0))

    def test_decline_formula_by_hand(self):
        # (4*.5 + 0) / (4 + 1) = 0.4
        r = service.record_reply('lilavati', 'cath', False)
        self.assertAlmostEqual(r['belief_after'], 0.4)
        self.assertEqual((r['accepts'], r['declines']), (0, 1))

    def test_decay_applies_to_every_cell_on_each_new_reply(self):
        service.record_reply('lilavati', 'cath', True)       # S=1, N=1
        service.record_reply('fortis', 'cath', False)        # lilavati faded to S=.998, N=.998
        expected = (4 * .5 + .998) / (4 + .998)
        self.assertAlmostEqual(service.belief('lilavati', 'cath'), expected, places=9)

    def test_reset_and_endpoints(self):
        service.record_reply('lilavati', 'cath', True)
        body = self.client.get('/api/ledger').json()
        self.assertIs(body['simulated'], True)
        self.assertEqual(body['params'], {'n0': 4, 'decay': 0.998})
        e = body['entries'][0]
        self.assertEqual(set(e), {'hospital_id', 'name', 'service', 'prior', 'belief', 'accepts', 'declines', 'n'})
        self.assertEqual(e['belief'], 0.6)
        PreAlert.objects.create(hospital_id='lilavati', condition='heart_attack', age_band='50-64', eta_min=10, origin_id='o1')
        r = self.client.post('/api/ledger/reset')
        self.assertEqual(r.json(), {'status': 'reset'})
        self.assertEqual(PreAlert.objects.count(), 0)
        self.assertEqual(self.client.get('/api/ledger').json()['entries'], [])
