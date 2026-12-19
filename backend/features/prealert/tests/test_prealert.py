import json

from django.test import TestCase

from features.learning import service as learning

BODY = {'hospital_id': 'lilavati', 'condition': 'heart_attack', 'age_band': '50-64', 'eta_min': 54, 'origin_id': 'o177'}


class PreAlertTests(TestCase):
    def post(self, path, payload):
        return self.client.post(path, data=json.dumps(payload), content_type='application/json')

    def test_create_shape(self):
        r = self.post('/api/prealerts', BODY)
        self.assertEqual(r.status_code, 201)
        b = r.json()
        self.assertEqual(set(b), {'id', 'status', 'hospital_id', 'condition', 'age_band', 'eta_min', 'created_at', 'simulated'})
        self.assertRegex(b['id'], r'^pa_[0-9a-z]{4,}$')
        self.assertEqual((b['status'], b['simulated']), ('pending', True))

    def test_unknown_and_pii_fields_rejected(self):
        for extra in ('name', 'phone', 'address', 'patient_name', 'note', 'whatever'):
            r = self.post('/api/prealerts', {**BODY, extra: 'x'})
            self.assertEqual(r.status_code, 400, extra)
            self.assertIn(extra, r.json()['error']['fields'])
        self.assertEqual(self.client.get('/api/prealerts').json()['prealerts'], [])

    def test_no_pii_columns_exist(self):
        from features.prealert.models import PreAlert
        cols = {f.name for f in PreAlert._meta.get_fields()}
        self.assertFalse(cols & {'name', 'phone', 'address', 'patient_name', 'note'})

    def test_validation(self):
        for patch in ({'hospital_id': 'nowhere'}, {'condition': 'cold'}, {'age_band': 'old'}, {'eta_min': -1},
                      {'eta_min': '5'}, {'origin_id': 'o999'}):
            self.assertEqual(self.post('/api/prealerts', {**BODY, **patch}).status_code, 400, patch)
        self.assertEqual(self.post('/api/prealerts', {'hospital_id': 'lilavati'}).status_code, 400)

    def test_reply_accept_updates_ledger_and_second_reply_is_409(self):
        pid = self.post('/api/prealerts', BODY).json()['id']
        r = self.post('/api/prealerts/%s/reply' % pid, {'decision': 'accept'})
        self.assertEqual(r.status_code, 200)
        b = r.json()
        self.assertEqual(b['prealert']['status'], 'accepted')
        self.assertEqual(b['prealert']['reply']['decision'], 'accept')
        self.assertEqual(b['ledger'], {'hospital_id': 'lilavati', 'service': 'cath', 'belief_before': 0.5, 'belief_after': 0.6,
                                       'n': 1, 'accepts': 1, 'declines': 0})
        again = self.post('/api/prealerts/%s/reply' % pid, {'decision': 'decline'})
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()['error']['code'], 'conflict')
        self.assertAlmostEqual(learning.belief('lilavati', 'cath'), 0.6)   # the 409 changed nothing

    def test_reply_decline_lowers_belief(self):
        pid = self.post('/api/prealerts', BODY).json()['id']
        b = self.post('/api/prealerts/%s/reply' % pid, {'decision': 'decline'}).json()
        self.assertEqual(b['prealert']['status'], 'declined')
        self.assertEqual((b['ledger']['belief_before'], b['ledger']['belief_after']), (0.5, 0.4))

    def test_reply_errors(self):
        self.assertEqual(self.post('/api/prealerts/pa_zzzzzz/reply', {'decision': 'accept'}).status_code, 404)
        pid = self.post('/api/prealerts', BODY).json()['id']
        self.assertEqual(self.post('/api/prealerts/%s/reply' % pid, {'decision': 'maybe'}).status_code, 400)
        self.assertEqual(self.post('/api/prealerts/%s/reply' % pid, {}).status_code, 400)

    def test_list_filters_and_reply_field(self):
        a = self.post('/api/prealerts', BODY).json()['id']
        self.post('/api/prealerts', {**BODY, 'hospital_id': 'kem'})
        self.post('/api/prealerts/%s/reply' % a, {'decision': 'accept'})
        allp = self.client.get('/api/prealerts').json()['prealerts']
        self.assertEqual(len(allp), 2)
        lil = self.client.get('/api/prealerts?hospital=lilavati').json()['prealerts']
        self.assertEqual([p['id'] for p in lil], [a])
        self.assertEqual(set(lil[0]['reply']), {'decision', 'at'})
        pend = self.client.get('/api/prealerts?status=pending').json()['prealerts']
        self.assertEqual([p['hospital_id'] for p in pend], ['kem'])
        self.assertIsNone(pend[0]['reply'])
        self.assertEqual(self.client.get('/api/prealerts?status=bogus').status_code, 400)

    def test_note_is_rejected_and_not_stored(self):
        for note in ('free text', None):
            r = self.post('/api/prealerts', {**BODY, 'note': note})
            self.assertEqual(r.status_code, 400)
            self.assertIn('note', r.json()['error']['fields'])
        self.assertEqual(self.client.get('/api/prealerts').json()['prealerts'], [])

    def test_ids_are_unique_opaque_and_survive_a_reset_of_the_counter(self):
        ids = {self.post('/api/prealerts', BODY).json()['id'] for _ in range(20)}
        self.assertEqual(len(ids), 20)
        from features.prealert.models import PreAlert
        PreAlert.objects.all().delete()   # an empty table must not recycle ids the way a pk counter would
        again = self.post('/api/prealerts', BODY).json()['id']
        self.assertNotIn(again, ids)
