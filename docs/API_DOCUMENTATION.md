# HTTP API

Requests and responses use JSON unless otherwise specified. All volumes in reservoir scenarios use TMC. All times use ISO 8601. The mode query or body field accepts demo, planning or prototype as appropriate. Unknown modes and invalid model inputs return a structured error. A bearer operator credential authorises protected writes. Loopback development supports the local demo without an operator credential.

|Method|Path|Input and result|
|---|---|---|
|GET|/api/health|Service status and planning store selection|
|GET|/api/reservoirs or /api/reservoirs/krs|Profile list or KRS profile with geography, design capacity and citations|
|GET|/api/reservoirs/krs/current|Latest available record for mode. Empty dataset returns null|
|GET|/api/historical|Monthly records with date, inflow, storage, rainfall and classification|
|GET|/api/data/sources|Source metadata and ingestion state|
|POST|/api/data/sync|Optional adapter id. Returns sync outcomes. Operator or cron bearer token|
|POST|/api/data/import|Multipart file plus source citation. Validated CSV/XLSX. Returns accepted count. Writes planning mode only|
|GET|/api/weather/current or /api/weather/forecast|Cached meteorological product or availability status|
|POST|/api/scenarios/simulate or /api/releases/recommend|Accepts mode and options. Returns reference assessment, projection, assumptions and provenance|
|POST|/api/forecast/run|Same request as simulate. Persists the run|
|GET|/api/forecast/history|Saved runs for selected mode|
|POST|/api/interventions/simulate|Same model options. Returns eight before-and-after comparisons|
|POST|/api/reports/generate|Same inputs. Returns timestamped advisory with scenario, monthly results, interventions and sources. Browser exports PDF or CSV|
|GET|/api/iot/latest, /api/iot/history, /api/iot/status|Reading, recent readings or device connectivity and calibration. Optional history limit 1–500|
|POST|/api/iot/readings|Device bearer token, mode, deviceId, readingId, distanceCm and optional timestamp. Returns validated server-derived observation|
|POST|/api/iot/calibrate|Mode, lengthCm, breadthCm, usableHeightCm, mountCm. Returns calibration revision|
|POST|/api/iot/session/start|Mode, sessionId, kind (fill/release), controlled=true. Returns session|
|POST|/api/iot/session/complete|Mode, sessionId, controlled=true or cancel=true. Returns final session and ledger event if completed|
|GET|/api/allocation/ledger|Returns unit, outstanding and reverse chronological events|
|POST|/api/allocation/events|Mode, unique eventId, kind, amount, rate and evidence reference. Returns idempotent ledger event|

Example scenario request:

```json
{"mode":"demo","options":{"scenario":"drought","months":120,"storage":20,"reserve":15}}
```

Per-period reference assumptions and seasonal monthly assumptions have different meanings. The single-period `domestic` request is a TMC volume. Monthly domestic demand derives from population, growth, litres per capita and actual month length. Model options include capacity, outstanding commitments, reserve, allocationRate, industrial and agricultural demand, losses, sedimentation, efficiency, leakage, conservation and recycling. Successful computation never constitutes a physical release.

For a daily demonstration run, POST `{"mode":"demo","days":7,"options":{"storage":20,"reserve":15}}` to `/api/forecast/run`. Allowed daily horizons are 1, 7 and 30. The response and saved history entry include `resolution: "daily"`, the daily series origin, and one water balance per forecast date. Omit `days` for the existing monthly response. Monthly imports alone cannot support a daily KRS planning forecast.
