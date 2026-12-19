import datetime
from unittest import mock

from django.test import SimpleTestCase

from features.conditions import service


class ConditionsTests(SimpleTestCase):
    def setUp(self):
        service._cache.update(at=0.0, value=None)

    def at(self, hour):
        return datetime.datetime(2026, 7, 1, hour, 30, tzinfo=service.IST)

    def test_period_follows_the_clock(self):
        self.assertEqual([service.period_at(self.at(h)) for h in (9, 14, 19, 23, 3)], ['peak', 'day', 'peak', 'night', 'night'])

    def test_heavy_rain_turns_flood_mode_on(self):
        with mock.patch.object(service, '_fetch_rain_mm_h', return_value=12.0):
            body = self.client.get('/api/conditions').json()
        self.assertIs(body['flood_mode'], True)
        self.assertEqual(body['rain_mm_h'], 12.0)

    def test_a_failed_reading_is_not_guessed(self):
        with mock.patch.object(service, '_fetch_rain_mm_h', side_effect=OSError):
            body = self.client.get('/api/conditions').json()
        self.assertIsNone(body['rain_mm_h'])
        self.assertIs(body['flood_mode'], False)
