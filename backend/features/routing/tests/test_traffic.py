from django.test import SimpleTestCase

from features.routing import traffic

SPOT = [{'id': 'x', 'ring': [[72.848, 19.048], [72.852, 19.048], [72.852, 19.052], [72.848, 19.052], [72.848, 19.048]]}]


class TrafficTests(SimpleTestCase):
    def test_named_corridors_are_recognised(self):
        self.assertEqual(traffic.corridor_of('Western Express Highway'), 'weh')
        self.assertEqual(traffic.corridor_of('Lal Bahadur Shastri Marg'), 'lbs')
        self.assertIsNone(traffic.corridor_of('Hill Road'))

    def test_factors(self):
        self.assertEqual(traffic.factor(None, 'peak'), 2.2)
        self.assertAlmostEqual(traffic.factor(None, 'day'), 1.5)
        self.assertEqual(traffic.factor('weh', 'night'), 1.0)
        self.assertGreater(traffic.factor('weh', 'peak'), traffic.factor(None, 'peak'))

    def test_mean_factor_is_weighted_by_time(self):
        self.assertAlmostEqual(traffic.mean_factor({'weh': 100, '': 100}, 'peak'), (2.5 + 2.2) / 2)
        self.assertEqual(traffic.mean_factor({}, 'peak'), 2.2)

    def test_flood_spot_in_the_middle_of_a_segment_is_found(self):
        route = [[19.00, 72.85], [19.10, 72.85]]
        self.assertEqual(traffic.flooded_on(route, SPOT), ['x'])

    def test_flood_spot_far_from_the_route_or_at_its_end_is_ignored(self):
        self.assertEqual(traffic.flooded_on([[19.00, 72.90], [19.10, 72.90]], SPOT), [])
        self.assertEqual(traffic.flooded_on([[19.05, 72.851], [19.10, 72.85]], SPOT), [])
