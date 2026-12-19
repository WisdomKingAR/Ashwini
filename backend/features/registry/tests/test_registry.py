import csv
import json

from django.test import SimpleTestCase

from features.registry import service


class RegistryTests(SimpleTestCase):
    def test_21_hospitals_in_matrix_order_with_contract_ids(self):
        self.assertEqual(service.hospital_ids(),
                         ['jj', 'kem', 'sion', 'cooper', 'hbt', 'bhagwati', 'rajawadi', 'fortis', 'lilavati', 'hinduja',
                          'shatabdi', 'kokilaben', 'bhabha', 'sevenhills', 'hiranandani', 'zen', 'holyfamily', 'nair',
                          'bombay', 'jaslok', 'reliance'])

    def test_every_row_has_source_url_slug_sym_and_mumbai_coordinates(self):
        hs = service.hospitals()
        self.assertEqual(len(hs), 21)
        self.assertEqual(len({h['id'] for h in hs}), 21, 'slugs must be unique')
        for h in hs:
            self.assertGreaterEqual(len(h['source_urls']), 1, h['id'])
            for u in h['source_urls']:
                self.assertTrue(u.startswith('http'), (h['id'], u))
            self.assertTrue(18.89 <= h['lat'] <= 19.28, h['id'])
            self.assertTrue(72.77 <= h['lon'] <= 72.99, h['id'])
        with open(service.DATA / 'registry.csv', newline='', encoding='utf-8') as f:
            for row in csv.DictReader(f):
                self.assertRegex(row['sym'], r'^[YPN]{4}$', row['slug'])
                self.assertRegex(row['slug'], r'^[a-z]+$')

    def test_registry_names_match_osrm_matrix_names_in_order(self):
        matrix = json.loads((service.DATA / 'osrm_matrix.json').read_text(encoding='utf-8'))
        self.assertEqual([h['name'] for h in service.hospitals()], matrix['hospitals'])
        self.assertEqual(len(matrix['origin_to_hosp_s'][0]), 21)
        self.assertEqual(len(matrix['origins']), 189)
        for name in matrix['hospitals']:
            self.assertEqual(service.name(service.id_for_name(name)), name)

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
        self.assertEqual(len(body['hospitals']), 21)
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
