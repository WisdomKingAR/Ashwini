# ASHWINI

ASHWINI is a phone app that helps an ambulance crew or dispatcher in Mumbai choose a hospital for a patient. It removes hospitals that cannot treat the condition, shows travel time as a range, and says to stabilise first when the capable hospital is out of time. It sends a minimal pre-alert and updates its belief about each hospital from every accept and decline. It is decision support only, and the crew can pick any hospital in one tap.

Built by team Appsolutely for Singularity 2.0, problem statement PS-01 (Golden Hour Ambulance Routing and Hospital Pre-Alert, Mumbai).

## Real and simulated

| Real | Simulated |
|---|---|
| Hospital locations (OSM Nominatim, MCGM KML) | Hospital availability |
| Road times (OSRM public demo server, free flow) | Hospital replies to pre-alerts |
| Registry evidence, with a source link and an evidence symbol per row | Traffic and congestion factors |
| MCGM bed counts | Simulation results (seeds 1000 to 1019) |

Every simulated value is labelled on screen. Full list with source links, and what we could not verify: [docs/SOURCES.md](docs/SOURCES.md).

## Repo layout

```
backend/            Django API
  features/         registry, routing, matching, prealert, learning, simulation
  data/             registry.csv, osrm_matrix.json, hospital_coords.json, sim/
mobile/             Expo app
  src/features/     one folder per feature
design/             PRODUCT.md, DESIGN.md, tokens.json
docs/               api-contract.md, SOURCES.md, diagrams/
```

Diagrams (open in a browser): `docs/diagrams/architecture.html`, `docs/diagrams/clock-gate-flow.html`, `docs/diagrams/prealert-sequence.html`.

## Run the backend locally (Windows)

`requirements.txt` is created by another agent and may appear shortly. If it is missing, wait for it before the install step.

```
cd backend
py -3.13 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

The API is then at `http://127.0.0.1:8000/api`. The contract is in `docs/api-contract.md`.

## Run the app in Expo Go

```
cd mobile
npm install
```

Set `EXPO_PUBLIC_API_URL` to your laptop's LAN address with the port, for example `http://192.168.1.20:8000`, or to the Render URL once there is one. Then:

```
npx expo start
```

Scan the QR code with Expo Go on a phone on the same network. To run without a server, set `EXPO_PUBLIC_USE_MOCK=1` before starting.

## Deployment plan

Nothing is deployed yet. The plan is Render for the backend, and an Expo Go link plus an Android APK built through EAS for the app. Both need the owner's own Render and Expo accounts.

## Limits

- Decision support only. A person decides.
- Availability, replies, traffic and results are simulated.
- Clock gate budgets are illustrative and have not been reviewed by a clinician.
- No hospital has agreed to reply to pre-alerts.
- Registry evidence is thin for several hospitals. See the unverified list in `docs/SOURCES.md`.

## Team

Team Appsolutely, DJSCE Mumbai: Aaryan Raorane, Manthan Thakkar, Jainam Doshi. Hackathon: Singularity 2.0, PS-01.
