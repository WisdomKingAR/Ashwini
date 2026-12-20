import datetime
from unittest import mock

from django.test import TestCase
from django.utils import timezone

from features.duty import service
from features.duty.models import DutyStatus
from features.matching import service as matching

MATCH = {'condition': 'heart_attack', 'origin_id': 'o092', 'period': 'peak'}


class DutyTests(TestCase):
    def post(self, path, body):
        return self.client.post(path, body, content_type='application/json')

    def test_off_duty_moves_a_hospital_to_the_bottom(self):
        first = self.post('/api/match', MATCH).json()['results'][0]['hospital_id']
        self.post('/api/duty', {'hospital_id': first, 'service': 'cath', 'available': False})
        # last of everything, so no longer among the 15 listed
        self.assertNotIn(first, [r['hospital_id'] for r in self.post('/api/match', MATCH).json()['results']])
        with mock.patch.object(matching, 'MAX_RESULTS', 1000):
            results = self.post('/api/match', MATCH).json()['results']
        self.assertEqual(results[-1]['hospital_id'], first)
        self.assertEqual(results[-1]['specialist'], 'off_duty')

    def test_old_reports_expire(self):
        service.set_status('lilavati', 'cath', False)
        DutyStatus.objects.update(updated_at=timezone.now() - datetime.timedelta(hours=3))
        self.assertEqual(service.statuses('lilavati'), [])
        self.assertEqual(service.by_hospital('cath'), {})

    def test_bad_input_is_rejected(self):
        self.assertEqual(self.post('/api/duty', {'hospital_id': 'nope', 'service': 'cath', 'available': 'yes'}).status_code, 400)
