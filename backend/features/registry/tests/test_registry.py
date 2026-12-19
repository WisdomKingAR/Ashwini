from django.test import SimpleTestCase

from features.registry import service


class RegistryTests(SimpleTestCase):
    def test_ten_hospitals_in_matrix_order_with_contract_ids(self):
        self.assertEqual(service.hospital_ids(),
                         ['jj', 'kem', 'sion', 'cooper', 'hbt', 'bhagwati', 'rajawadi', 'fortis', 'lilavati', 'hinduja'])

    def test_priors_follow_evidence(self):
        self.assertEqual(service.prior('jj', 'cath'), .15)        # not found, specialist
        self.assertEqual(service.prior('lilavati', 'cath'), .50)  # partial, specialist
        self.assertEqual(service.prior('kem', 'neuro'), .90)      # stated, specialist
        self.assertEqual(service.prior('bhagwati', 'er'), .60)    # not found, emergency
        self.assertEqual(service.prior('hinduja', 'er'), .95)

    def test_service_text_comes_from_csv_cell(self):
        h = service.get('lilavati')
        self.assertIn('cath lab statement is in a brochure', h['services']['cath']['text'])
        self.assertEqual(h['services']['cath']['symbol'], '\u25d0')

    def test_hospitals_endpoint_shape(self):
        r = self.client.get('/api/hospitals')
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertIs(body['simulated'], False)
        self.assertEqual(len(body['hospitals']), 10)
        h = body['hospitals'][0]
        for k, t in dict(id=str, name=str, area=str, owner=str, lat=float, lon=float, mcgm_beds=int, services=dict,
                         evidence_level=str, source_urls=list, notes=str).items():
            self.assertIsInstance(h[k], t, k)
        self.assertEqual(set(h['services']), {'er', 'trauma', 'cath', 'neuro'})
        for s in h['services'].values():
            self.assertEqual(set(s), {'evidence', 'symbol', 'text'})
            self.assertIn(s['evidence'], ('stated', 'partial', 'not_found'))

    def test_health_endpoint(self):
        self.assertEqual(self.client.get('/api/health').json(), {'status': 'ok', 'version': '1', 'simulated_data': True})
