import json

from django.test import TestCase

BODY = {'hospital_id': 'lilavati', 'condition': 'heart_attack', 'age_band': '50-64', 'eta_min': 54}


class EtaUpdateTests(TestCase):
    def post(self, path, payload):
        return self.client.post(path, data=json.dumps(payload), content_type='application/json')

    def make(self):
        return self.post('/api/prealerts', BODY).json()['id']

    def listed(self):
        return self.client.get('/api/prealerts').json()['prealerts'][0]

    def test_new_alert_has_no_eta_update(self):
        self.make()
        self.assertIsNone(self.listed()['eta_updated_at'])

    def test_updates_pending_and_accepted(self):
        pid = self.make()
        r = self.post('/api/prealerts/%s/eta' % pid, {'eta_min': 41})
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.json()['eta_min'], r.json()['status']), (41, 'pending'))
        self.assertIsNotNone(self.listed()['eta_updated_at'])
        self.post('/api/prealerts/%s/reply' % pid, {'decision': 'accept'})
        self.assertEqual(self.post('/api/prealerts/%s/eta' % pid, {'eta_min': 30}).status_code, 200)
        self.assertEqual(self.listed()['eta_min'], 30)

    def test_declined_is_conflict(self):
        pid = self.make()
        self.post('/api/prealerts/%s/reply' % pid, {'decision': 'decline'})
        self.assertEqual(self.post('/api/prealerts/%s/eta' % pid, {'eta_min': 5}).status_code, 409)
        self.assertEqual(self.listed()['eta_min'], 54)

    def test_errors(self):
        pid = self.make()
        for bad in ({'eta_min': -1}, {'eta_min': 601}, {'eta_min': '5'}, {'eta_min': True}, {},
                    {'eta_min': 5, 'lat': 19.0}):
            self.assertEqual(self.post('/api/prealerts/%s/eta' % pid, bad).status_code, 400, bad)
        self.assertEqual(self.post('/api/prealerts/pa_zzzzzz/eta', {'eta_min': 5}).status_code, 404)
