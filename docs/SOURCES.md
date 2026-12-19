# Sources

Every external source the app's data comes from. REAL means a public source we fetched or read. SIMULATED means we made it up as an assumption and the app labels it so. Dates are from the handoff notes: public pages were read on 18 Dec 2026.

## Table

| Data | Source | Status | Notes |
|---|---|---|---|
| Hospital coordinates, original 10 hospitals (9 from OSM) | OpenStreetMap Nominatim geocoding | REAL | Now also in the `lat` and `lon` columns of `backend/data/registry.csv`. OSM and MCGM KML agree within 0.7 km where both exist. |
| Hospital coordinates, HBT Trauma Care | MCGM public hospital KML | REAL, rounded | Coordinates rounded to 2 decimals, about 1 km. Also used as a cross check for Bhagwati. |
| Road travel times | OSRM public demo server, driving, free flow, fetched 18 Dec 2026 | REAL, free flow only | 189 origins by 21 hospitals (the 11 new ones fetched 19 Dec 2026), plus hospital to hospital times. Stored in `backend/data/osrm_matrix.json`. The demo server is not meant for production use. No live traffic. |
| Incident origins | MCGM KML points for UPHCs, health posts and dispensaries, 189 unique points inside a Mumbai bounding box | REAL points, used as a proxy | They stand in for where people live. They are not incident locations. |
| Registry evidence per hospital and service | Public pages listed below, read on 18 Dec 2026 | REAL, mixed quality | Stored in `backend/data/registry.csv` with a `source_urls` column. Evidence symbols are explained below. |
| MCGM hospital beds | MCGM ward wise hospital list, `mcgm_mumbai_hospitals_beds.csv`, 288 rows | REAL | Source of the bed counts. It has no coordinates. |
| Hospital availability (can it take the case now) | Our simulation | SIMULATED | 0.80 for the three private hospitals, 0.65 for municipal hospitals under 1,000 beds, 0.45 at or above 1,000 beds. Assumed, not measured. |
| Hospital replies to a pre-alert | Our simulation and the demo desk | SIMULATED | 4 minute reply, truthful in 90 percent of cases in the simulation. No hospital has agreed to reply. |
| Congestion | Our simulation and the API | SIMULATED | Multipliers on free flow time: 2.2 at peak, 1.5 by day, 1.0 at night. Slow case is typical x 1.35. All assumptions. |
| Simulation results | `backend/data/sim/*.csv` and `summary.json` | SIMULATED | 20 simulated worlds of 2,000 incidents each, seeds 1000 to 1019. Served from stored files, never recomputed per request. |
| Clock gate budgets | Our own illustrative values | SIMULATED (assumption) | 45 minutes for heart attack and stroke, 30 for injury and other. Not set by a clinician. |
| Logos | Simple Icons, if any are used in the deck | REAL, third party marks | Not used in the app. Only in slides, if at all. Nothing in this repo was checked for logo use. |

## Registry source URLs

Taken from the `source_urls` column of `backend/data/registry.csv`.

| Hospital | Pages |
|---|---|
| JJ Hospital | https://gmcjjh.edu.in/speciality-wise-services/?pg=2, ?pg=4, ?pg=10 |
| KEM Hospital | https://www.kem.edu/gsmckemh/emergency-medical-services/ , https://kem.edu/neurosurgery , https://www.hexahealth.com/mumbai/hospital/king-edward-memorial-hospital |
| Lokmanya Tilak (Sion) | https://myupchar.com/en/hospitals/mumbai/lokmanya-tilak-municipal-general-hospital-sion-mumbai-9260 |
| Dr R N Cooper | https://hbtmc.edu.in/?p=695 |
| HBT Trauma Care | https://www.freepressjournal.in/mumbai/maharashtra-govt-says-jogeshwari-trauma-hospital-has-6-doctors-against-17-sanctioned-posts-ct-scan-still-defunct , https://www.freepressjournal.in/mumbai/mumbai-contractor-blacklisted-after-abrupt-icu-shutdown-only-10-beds-functional-at-jogeshwaris-balasaheb-thackeray-trauma-hospital |
| Bhagwati Hospital | MCGM RTI manual PDF, `BhagwatiHospital_RTI_E_02.pdf` on mcgm.gov.in (full URL in `registry.csv`) |
| Rajawadi | https://myupchar.com/en/hospitals/mumbai/rajawadi-hospital-mumbai-9353 , https://wiki.riteme.site/wiki/Rajawadi_Hospital |
| Fortis Mulund | https://www.fortishealthcare.com/lp/fortis-hospital-mulund-mumbai , the neurosurgery page and the intensive care page on fortishealthcare.com (full URLs in `registry.csv`) |
| Lilavati | https://www.lilavatihospital.com/services/accident--emergency-department , the Stroke brochure PDF and the Advance Cardiac Sciences brochure PDF on lilavatihospital.com (full URLs in `registry.csv`) |
| Hinduja | https://hindujahospital.com/speciality/emergency , https://www.hindujahospital.com/speciality/critical-care/ |

## Registry expansion, 10 to 21 hospitals (19 Dec 2026)

Eleven hospitals were added to `backend/data/registry.csv`, chosen for coverage gaps in the suburbs and emergency capable hospitals: Shatabdi (Kandivali), Kokilaben, Bhabha (Bandra), Seven Hills, Hiranandani Powai, Zen Chembur, Holy Family Bandra, BYL Nair, Bombay Hospital, Jaslok and Reliance Foundation. Each row carries its page URLs in `source_urls`. Road times for the new hospitals were fetched from the OSRM demo server on 19 Dec 2026 and the simulation was re-run with 21 hospitals.

Evidence rules for the `sym` column (er, trauma, cath, neuro):
- Y (stated): the service is stated on an official hospital page we read.
- P (partial): news, a directory listing, or only part of the service is stated.
- N (nothing found): we found no claim.

Evidence was read through a summarising fetch tool, not by opening each page by hand, and re-checked once on 19 Dec 2026. After the re-check three ER cells were downgraded to partial: Holy Family, Bombay Hospital and Jaslok. Treat every symbol as "what the tool reported", not an audited fact.

## Evidence symbols

- ● stated: the claim appears on a page we read.
- ◐ partial: a related or incomplete statement.
- ○ not found: we found no claim.

Registry beliefs used by the matching gate come from these symbols. Specialist services: stated 0.90, partial 0.50, not found 0.15. Emergency: stated 0.95, partial 0.80, not found 0.60. These numbers are assumptions.

## What is not verified

- KEM emergency page: the page returned source code, not content, so the emergency row is unverified. Only the neurosurgery department page was read.
- Fortis Mulund ICU and Level 1 trauma: known only from search summaries, not from a page we read in full.
- Lilavati cath lab: the claim sits in a brochure PDF that we have not read.
- Hinduja: the campus is assumed to be Mahim.
- Bhagwati Hospital: an emergency service was not found.
- JJ Hospital: only 3 of 28 register pages were read.
- Hospital availability, replies, traffic and every result figure are simulated. Nothing here measures real world outcomes, and no survival model is used.
- Road times are free flow from a public demo server. They are not live traffic.
- The simulation world has 21 hospitals, still a subset of the hospitals in Mumbai, so it can overstate distances for the real city.
