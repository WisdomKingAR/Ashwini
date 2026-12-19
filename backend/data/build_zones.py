"""Write data/zones.geojson: flood polygons and the five bottleneck corridors.

Flood polygons are small squares drawn by us around named places (approximate, not surveyed flood extents).
Corridor lines are OpenStreetMap ways fetched once from the Overpass API.
Usage (from backend/): python data/build_zones.py
"""
import json, pathlib, sys, urllib.parse, urllib.request

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from features.routing.traffic import CORRIDORS, corridor_of  # noqa: E402

PS = 'Singularity 2.0 problem statement PS-01'
FLOOD = [
    ('hindmata', 'Hindmata', 19.01010, 72.84214, 220, PS),
    ('kurla_lbs', 'Kurla (LBS Marg)', 19.07260, 72.87900, 300, PS + ' names parts of Kurla; this square is our approximation'),
    ('andheri_subway', 'Andheri Subway', 19.11929, 72.84698, 180,
     'https://www.freepressjournal.in/mumbai/andheri-subway-floods-again-within-hours-of-rain-exposing-mumbais-unresolved-monsoon-crisis'),
]


def square(lat, lon, half_m):
    dy, dx = half_m / 111000.0, half_m / 105000.0
    ring = [(lon - dx, lat - dy), (lon + dx, lat - dy), (lon + dx, lat + dy), (lon - dx, lat + dy), (lon - dx, lat - dy)]
    return [[round(x, 5), round(y, 5)] for x, y in ring]


features = [{'type': 'Feature', 'properties': {'kind': 'flood', 'id': i, 'name': n, 'source': src},
             'geometry': {'type': 'Polygon', 'coordinates': [square(la, lo, half)]}}
            for i, n, la, lo, half, src in FLOOD]

query = ('[out:json][timeout:60];way["highway"]["name"~"Western Express|Eastern Express|Lal Bahadur Shastri|'
         'Jogeshwari.*Vikhroli|Sion.*Panvel",i](18.89,72.77,19.30,73.00);out geom;')
req = urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': query}).encode(),
                             headers={'User-Agent': 'student-research-client'})
with urllib.request.urlopen(req, timeout=90) as r:
    ways = json.load(r)['elements']
for key, (label, _needles, peak) in CORRIDORS.items():
    lines = [[[round(p['lon'], 5), round(p['lat'], 5)] for p in w['geometry']] for w in ways if corridor_of(w['tags'].get('name')) == key]
    if lines:
        features.append({'type': 'Feature', 'properties': {'kind': 'corridor', 'id': key, 'name': label, 'peak_factor': peak,
                         'source': 'OpenStreetMap; the factor is our assumption'},
                         'geometry': {'type': 'MultiLineString', 'coordinates': lines}})
(HERE / 'zones.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': features}, separators=(',', ':')), encoding='utf-8')
print('flood', len(FLOOD), '| corridors', [(f['properties']['id'], len(f['geometry']['coordinates'])) for f in features[len(FLOOD):]])
