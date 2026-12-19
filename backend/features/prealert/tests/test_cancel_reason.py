import json

from django.test import TestCase

from features.learning import service as learning

BODY = {'hospital_id': 'lilavati', 'condition': 'heart_attack', 'age_band': '50-64', 'eta_min': 20}


class Base(TestCase):
    def post(self, path, payload):
        return self.client.post(path, data=json.dumps(payload), content_type='application/json')

    def make(self, **extra):
        return self.post('/api/prealerts', {**BODY, **extra}).json()['id']

    def act(self, pid, what, body=None):
        return self.post('/api/prealerts/%s/%s' % (pid, what), body or {})

    def listed(self):
        return self.client.get('/api/prealerts').json()['prealerts'][0]


class CancelTests(Base):
    def test_cancel_pending_learns_nothing_and_closes_it(self):
        before = learning.belief('lilavati', 'cath')
        pid = self.make()
        r = self.act(pid, 'cancel')
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.json()['status'], r.json()['reply']), ('cancelled', None))
        self.assertEqual(learning.belief('lilavati', 'cath'), before)
        for what, body in (('reply', {'decision': 'accept'}), ('eta', {'eta_min': 5}), ('cancel', None)):
            self.assertEqual(self.act(pid, what, body).status_code, 409, what)
        self.assertEqual(learning.belief('lilavati', 'cath'), before)
        self.assertEqual(self.client.get('/api/prealerts?status=cancelled').json()['prealerts'][0]['id'], pid)

    def test_cancel_accepted_keeps_the_accept_record(self):
        pid = self.make()
        self.act(pid, 'reply', {'decision': 'accept'})
        learned = learning.belief('lilavati', 'cath')
        r = self.act(pid, 'cancel')
        self.assertEqual((r.status_code, r.json()['status'], r.json()['reply']['decision']), (200, 'cancelled', 'accept'))
        self.assertEqual(learning.belief('lilavati', 'cath'), learned)

    def test_declined_cannot_be_cancelled_and_unknown_is_404(self):
        pid = self.make()
        self.act(pid, 'reply', {'decision': 'decline'})
        self.assertEqual(self.act(pid, 'cancel').status_code, 409)
        self.assertEqual(self.act('pa_zzzzzz', 'cancel').status_code, 404)


class ReasonTests(Base):
    def test_four_codes_are_stored_and_listed(self):
        for code in ('patient_choice', 'own_hospital', 'cost', 'crew_judgement'):
            self.make(reason=code)
            self.assertEqual(self.listed()['reason'], code)

    def test_reason_is_optional(self):
        self.make()
        self.assertIsNone(self.listed()['reason'])
        self.make(reason=None)
        self.assertIsNone(self.listed()['reason'])

    def test_free_text_is_rejected(self):
        for bad in ('patient asked for Dr X', '', 5, ['cost']):
            r = self.post('/api/prealerts', {**BODY, 'reason': bad})
            self.assertEqual(r.status_code, 400, bad)
            self.assertIn('reason', r.json()['error']['fields'])


class SentToManyTests(Base):
    def test_flag_is_stored_and_listed(self):
        self.make(sent_to_many=True)
        self.assertIs(self.listed()['sent_to_many'], True)

    def test_defaults_to_false_and_must_be_boolean(self):
        self.make()
        self.assertIs(self.listed()['sent_to_many'], False)
        for bad in ('yes', 1, None):
            r = self.post('/api/prealerts', {**BODY, 'sent_to_many': bad})
            self.assertEqual(r.status_code, 400, bad)
            self.assertIn('sent_to_many', r.json()['error']['fields'])
