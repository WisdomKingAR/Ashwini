"""Turn the raw OSRM download into the small file the API uses.

Usage (from backend/): python data/build_route_profile.py <routes_raw.jsonl>
Writes data/route_profile.json: {"o12-h3": [{"s": seconds, "c": {corridor: seconds}, "f": [spot ids]}, ...]}
"""
import json, pathlib, sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from features.routing.traffic import corridor_seconds, flooded_on  # noqa: E402

spots = json.loads((HERE / 'flood_spots.json').read_text(encoding='utf-8'))['spots']
out = {}
for line in open(sys.argv[1], encoding='utf-8'):
    try:
        row = json.loads(line)
    except ValueError:
        continue          # a half written last line while the download is still running
    out[row['k']] = [{'s': r['s'],
                      'c': {k: round(v, 1) for k, v in corridor_seconds(r['steps']).items()},
                      'f': flooded_on(r['pts'], spots)} for r in row['routes']]
(HERE / 'route_profile.json').write_text(json.dumps(out, separators=(',', ':'), sort_keys=True), encoding='utf-8')
hit = sum(1 for v in out.values() if v[0]['f'])
print(len(out), 'pairs;', hit, 'fastest routes pass a flood spot')
