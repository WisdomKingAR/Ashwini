# ASHWINI API contract (v1)

Base path `/api`. JSON only. No auth (demo). Every response that carries synthetic data includes `"simulated": true`. Times are minutes. All ids are strings. This file is the contract: backend (Django) and mobile (Expo) both code against it. Change it only through the orchestrator.

## Vocabulary
- `condition`: `heart_attack` | `stroke` | `injury` | `other`. Maps to sim services: heart_attack=cath, stroke=neuro, injury=trauma, other=er.
- `period`: `peak` (x2.2) | `day` (x1.5) | `night` (x1.0). Multipliers on OSRM free flow road time. These are assumptions.
- `evidence`: `stated` (symbol ●) | `partial` (◐) | `not_found` (○).
- Time range: `time_typical_min` = free flow x period multiplier. `time_slow_min` = typical x 1.35 (assumption, labelled in the app).
- Capability gate (same as simulation policy B1): a hospital is eligible for a condition when its STATIC registry prior for that service is >= 0.5. Priors: er {stated .95, partial .80, not_found .60}; specialist {stated .90, partial .50, not_found .15}. Learned belief never gates: a hospital with a partial claim stays eligible forever, and learning (see /ledger) only moves its `belief` and `expected_min`.
- The app implements a SIMPLIFIED version of the simulated policy (no live availability feed, learns only from pre-alert replies, decay per reply). The deck's simulated minutes belong to the simulated policy, not to this API.
- Clock gate budgets (ILLUSTRATIVE, clinician pending): heart_attack 45, stroke 45, injury 30, other 30. Gate fires when the minimum `time_slow_min` among eligible hospitals exceeds the budget. For `other` the gate never fires.

## GET /api/health
`{"status":"ok","version":"1","simulated_data":true}`

## GET /api/hospitals
```json
{"simulated": false, "hospitals": [{
  "id": "lilavati", "name": "Lilavati", "area": "Bandra", "owner": "Private",
  "lat": 19.05, "lon": 72.83, "mcgm_beds": 320,
  "services": {
    "er":     {"evidence": "stated",  "symbol": "●", "text": "24x7 emergency ..."},
    "trauma": {"evidence": "stated",  "symbol": "●", "text": "..."},
    "cath":   {"evidence": "partial", "symbol": "◐", "text": "..."},
    "neuro":  {"evidence": "partial", "symbol": "◐", "text": "..."}
  },
  "evidence_level": "string from registry csv",
  "source_urls": ["https://..."], "notes": "string"
}]}
```
`simulated` is false here: locations and rows are real, tagged by evidence. Hospital ids are slugs of the names in `backend/data/osrm_matrix.json` (`hospitals` list order is the matrix column order).

## GET /api/origins
`{"origins":[{"id":"o177","lat":19.23,"lon":72.85,"label":null}], "presets":[{"id":"shimpoli","label":"Shimpoli, Borivali","origin_id":"o177","note":"far hospital example. Nearest data point to 19.230, 72.850"}, ...]}`
189 origins from the OSRM matrix, plus exactly 4 presets, each the origin nearest to its anchor point: `shimpoli` (Shimpoli, Borivali, o177), `central` (Dadar, o041), `eastern` (Ghatkopar, o097) and `dahisar` (Dahisar East, 19.25, 72.86, o184, note "far hospital example").

## POST /api/match
Request `{"condition":"heart_attack","origin_id":"o184","period":"peak"}` (preset Dahisar East). Real response from the code, `results` cut to 3 of 13 and `excluded` to 1 of 8:
```json
{"simulated": true,
 "request": {"condition":"heart_attack","origin_id":"o184","period":"peak"},
 "budget_min": 45,
 "clock_gate": {
   "fires": true,
   "reason": "Nearest capable hospital is about 53 min away in the slow case, over the 45 min budget",
   "slow_min_to_nearest_capable": 52.7,
   "stabilise_at": {"hospital_id":"shatabdi","name":"Shatabdi (Kandivali)","time_typical_min":16.5,"emergency_evidence":"partial","time_saved_min":36.1},
   "stabilise_status": "ok",
   "transfer_to": {"hospital_id":"kokilaben","name":"Kokilaben"},
   "advice": "Stabilise first at the nearest emergency department, send a pre-alert for transfer. Dispatcher decides. Budget is illustrative, not clinician reviewed."
 },
 "results": [{
   "rank": 1, "hospital_id": "kokilaben", "name": "Kokilaben", "area": "Andheri West", "owner": "Private",
   "eligible": true, "gate_reason": "Registry claims this service (prior 0.50 or more)",
   "evidence": "stated", "symbol": "●", "belief": 0.9,
   "time_typical_min": 39.0, "time_slow_min": 52.7, "within_budget": false,
   "expected_min": 43.5, "learned": false
 }, {"rank": 2, "hospital_id": "sevenhills", "name": "Seven Hills", "evidence": "stated", "belief": 0.9,
     "time_typical_min": 39.2, "time_slow_min": 52.9, "within_budget": false, "expected_min": 43.7, "...": "same keys"},
 {"rank": 3, "hospital_id": "hiranandani", "name": "Hiranandani Powai", "evidence": "partial", "belief": 0.5,
     "time_typical_min": 45.6, "time_slow_min": 61.6, "within_budget": false, "expected_min": 55.2, "...": "same keys"}],
 "excluded": [{"hospital_id":"jj","name":"JJ Hospital","reason":"No registry claim for this service (prior 0.15)"}]}
```
The cut rows above are shortened for reading; the real response carries every key on every row.

**From a hospital (refused at the door).** Send `from_hospital_id` instead of `origin_id`: `{"condition":"heart_attack","from_hospital_id":"kokilaben","period":"peak"}`. Exactly one of the two is required (400 otherwise, field `from_hospital_id` when both are sent or the id is unknown, `origin_id` when neither). Times come from `hosp_to_hosp_s` with the same period multiplier and slow factor. That hospital is left out of `results`, `excluded` and `stabilise_at`. `request` echoes `from_hospital_id` in place of `origin_id`. The match call records nothing. The app records the refusal through the existing pre-alert path: it creates a pre-alert for that hospital (`eta_min` 0, no `origin_id`) and replies `decline`, which moves the ledger. An earlier accept stays counted.

`results` are eligible hospitals (static registry prior >= 0.5) ranked by `expected_min`, a simplified port of the simulation chooser: `expected_min = time_typical_min + (1 - pok) * (R + ALT)` with `pok = belief * availability_prior`, R = 4 (reply wait), ALT = 12, so the penalty weight is 16. `availability_prior` is internal and not in the response: 0.80 for private hospitals (`owner` = Private, for example fortis, lilavati, hinduja, kokilaben), 0.45 for municipal with `mcgm_beds` >= 1000, 0.65 for other municipal. `belief` is the registry prior moved by the ledger. `excluded` lists hospitals gated out by prior, with the reason (prior, never learned belief). If the gate fires, `results` still lists the capable hospitals and the clock gate block carries the advice.

Clock gate rules:
- `slow_min_to_nearest_capable` is the minimum `time_slow_min` among eligible hospitals; `fires` is true when it exceeds `budget_min`.
- `transfer_to` is rank 1 (best `expected_min`) when the gate fires, otherwise null.
- `stabilise_at` (stabilise first rules, added after the 19 Dec stress test). Only evaluated when the gate fires. The candidate is the nearest hospital by typical time among CONFIRMED emergency departments: registry emergency prior >= 0.80, i.e. evidence `stated` or `partial` (`not_found` ER, prior 0.60, never counts). It is returned only if (a) it is not itself eligible for the condition, and (b) stabilising saves at least 15 min (`time_saved_min` >= 15) OR the ER is within a third of the slow transfer time (`time_typical_min` <= `transfer_to` slow time / 3). Otherwise `stabilise_at` is null. `time_saved_min` = slow time to `transfer_to` minus typical time to `stabilise_at`, one decimal, never negative.
- `stabilise_status` (always present, string) says why `stabilise_at` is or is not set:
  - `ok`: `stabilise_at` is an object.
  - `nearest_er_is_capable`: the nearest confirmed ER is itself eligible for the condition. `stabilise_at` null, advice "Go direct. The nearest emergency department can also treat this case." plus the budget caveat.
  - `no_confirmed_er`: the registry has no confirmed ER at all. `stabilise_at` null, advice "Go direct and call the dispatcher. No emergency department with confirmed evidence is close enough to stabilise first." plus the budget caveat.
  - `too_far`: the nearest confirmed ER saves too little time (rule b fails). `stabilise_at` null, advice "Go direct and call the dispatcher. The nearest confirmed emergency department saves too little time to stabilise first." plus the budget caveat.
  - `not_needed`: the gate did not fire, or the condition is `other`. `stabilise_at` null.
  - `none`: no eligible hospital at all (`results` empty).
  Over all 189 origins x 4 conditions x 3 periods in the shipped data only `ok` and `not_needed` occur; the other statuses are covered by unit tests with patched registry data.
- Condition `other`: never fires. `fires` false, `reason` "No clock gate for general emergencies.", `stabilise_at` and `transfer_to` null, `stabilise_status` `not_needed`.
- No eligible hospital: `results` empty, `fires` true, `transfer_to`, `stabilise_at` and `slow_min_to_nearest_capable` null, `stabilise_status` `none`, `advice` says no listed hospital has a registry claim for this service and to call the dispatcher.
- Nullable fields: `slow_min_to_nearest_capable` (number or null), `stabilise_at` (object or null), `transfer_to` (object or null).

## POST /api/prealerts
Request `{"hospital_id":"lilavati","condition":"heart_attack","age_band":"50-64","eta_min":54,"origin_id":"o177"}`
Response `201 {"id":"pa_tq9qt2vb6","status":"pending","hospital_id":"lilavati","condition":"heart_attack","age_band":"50-64","eta_min":54,"created_at":"ISO","simulated":true}`
No name, phone, address or free text note is accepted or stored. Unknown fields (including `note`) are rejected with 400. `id` is an opaque string (`pa_` plus base36 epoch seconds plus 3 random characters), unique across server restarts; do not parse it.

## GET /api/prealerts?hospital=lilavati[&status=pending]
`{"prealerts":[ ...same object..., "reply": null | {"decision":"accept","at":"ISO"} ]}`

## POST /api/prealerts/{id}/reply
Request `{"decision":"accept"}` or `{"decision":"decline"}`
Response `{"prealert":{...,"status":"accepted"}, "ledger":{"hospital_id":"lilavati","service":"cath","belief_before":0.50,"belief_after":0.60,"n":1,"accepts":1,"declines":0}}`
A decline lowers that hospital's belief for the condition's service, an accept raises it (see ledger rule). A second reply to the same alert returns 409.

## GET /api/ledger
`{"simulated": true, "params":{"n0":4,"decay":0.998}, "entries":[{"hospital_id":"lilavati","name":"Lilavati","service":"cath","prior":0.50,"belief":0.60,"accepts":1,"declines":0,"n":1}]}`
Ledger rule (from the simulation): belief = (n0 * prior + S) / (n0 + N), where S is the decayed sum of accepts and N the decayed count of replies, both multiplied by `decay` per new reply anywhere. Starts empty (belief = prior).

## POST /api/ledger/reset
`{"status":"reset"}`. Demo helper so a presenter can restart the story. Unauthenticated on purpose for the demo; it must not exist in a production deployment.

## GET /api/simulation/summary
```json
{"simulated": true, "label": "Simulated results, not a prediction",
 "policies": [{"key":"b0","label":"B0 nearest hospital","mean_min":43.12,"p90_min":103.09}],
 "learning_curve": [{"reporting":0,"mean_min":16.95}],
 "edge": [{"window":"peak hours","condition":"heart attack (cath lab)","capable_over_45min_pct":1.2}],
 "assumptions": ["Hospitals are full 20 to 55% of the time", "..."]}
```
The learning curve runs `reporting` 0 to 21 (22 points). Built from `backend/data/sim/*.csv` and `summary.json`; never recomputed at request time.

## Errors
`{"error":{"code":"bad_request|not_found|conflict|server","message":"human text","fields":{"field":"problem"}}}`

## Offline and cold start
The mobile app bundles `registry.json` (a copy of `/api/hospitals`) and `simulation.json`, so the Evidence tab renders with the server asleep. Home shows a quiet "Waking the server" state while `/api/health` retries.

## Fixed ids and mappings
- Hospital ids (21 slugs, from the `slug` column of `backend/data/registry.csv`), in `osrm_matrix.json` column order: `jj` (JJ Hospital), `kem` (KEM Hospital), `sion` (Lokmanya Tilak (Sion)), `cooper` (Dr R N Cooper), `hbt` (HBT Trauma Care), `bhagwati` (Bhagwati Hospital), `rajawadi` (Rajawadi), `fortis` (Fortis Mulund), `lilavati` (Lilavati), `hinduja` (Hinduja), `shatabdi` (Shatabdi (Kandivali)), `kokilaben` (Kokilaben), `bhabha` (Bhabha (Bandra)), `sevenhills` (Seven Hills), `hiranandani` (Hiranandani Powai), `zen` (Zen Chembur), `holyfamily` (Holy Family Bandra), `nair` (BYL Nair), `bombay` (Bombay Hospital), `jaslok` (Jaslok), `reliance` (Reliance Foundation). The last 11 were added on 19 Dec 2026.
- Origin ids are `o000` to `o188` in `osrm_matrix.json` `origins` order (189 origins x 21 hospitals).
- Preset ids: `shimpoli` (o177), `central` (o041), `eastern` (o097), `dahisar` (o184).
- Clock gate `stabilise_status`: `ok`, `nearest_er_is_capable`, `no_confirmed_er`, `too_far`, `not_needed`, `none` (meanings in the clock gate rules above).
- Evidence per service is the `sym` column of `backend/data/registry.csv` (four letters in the order er, trauma, cath, neuro; Y=stated, P=partial, N=not_found), the same table as `SYM` in `backend/data/sim/ashwini_sim_reference.py`. The service `text` is the matching cell of `backend/data/registry.csv` (columns emergency_24x7, trauma, cath_lab, neurosurgery; icu is not a matching service).
- Hospital coordinates are the `lat` and `lon` columns of `backend/data/registry.csv` (all inside lat 18.89 to 19.28, lon 72.77 to 72.99).
- App-side primitives and screen exports are fixed in the agent briefs (`src/shared/theme`, `src/shared/ui`, `src/features/*/index.ts`).
