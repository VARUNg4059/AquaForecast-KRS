# AquaForecast

**KRS Reservoir Intelligence and Predictive Water Allocation System**

Predict the shortage. Balance the distribution. Secure the future.

A local-first Next.js proof of concept for SI 07 – X’s Reservoir. The Karnataka case study combines one ESP32 tank sensor, a separate reservoir planning model and an offline demonstration dataset. The 27% allocation applies to newly collected water. It is an editable prototype assumption.

## Start

Install Node.js 24, then run:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Select **Guided demo** for the eight-stage presentation. The demonstrated current storage is a scenario input. The normal and drought assessments both start at 20 TMC. A request for 9 TMC leaves 17.30 and 12.19 TMC respectively. In drought the withdrawal compatible with a 15 TMC reserve is 6.19 TMC.

## Modes

- **Demonstration** uses 180 seeded monthly records, labelled synthetic scenarios and an isolated simulated-device ledger. In a second terminal run `npm run simulate:iot` to stream tank measurements. Add `-- --fast` for a quick software-only demonstration.
- **KRS planning** reads source-labelled imports. In Data source centre select a CSV or XLSX plus its source. Each row describes monthly inflow and rainfall totals plus month-end storage. Each forecast calendar month requires at least three samples. The profile provides design characteristics and dated government references.
- **Live prototype** reads authenticated hardware measurements in centimetres and litres, with independent calibration. Copy .env.example to .env.local and configure credentials before connecting a device.

## Commands

|Command|Purpose|
|---|---|
|npm run dev|Local application|
|npm run typecheck / npm run lint|TypeScript and lint checks|
|npm test|Mathematics, accounting, device, integrations and source validation|
|npm run test:e2e|Real browser workflow checks with dedicated test storage|
|npm run build / npm start|Compile and serve production build|
|npm run reset:demo|Rebuild only the fixed synthetic history CSV|
|npm run sync:data|Refresh supported weather adapters|
|npm run simulate:iot|Simulate stable levels, fills, releases and duplicate transmissions|

Browser tests use Microsoft Edge on Windows. On Linux install Playwright Chromium using `npx playwright install --with-deps chromium`. The local development server and tests need loopback network access.

## Repository

- `app/`, `components/` — pages, responsive controls, charts and REST handlers
- `lib/` — hydrology, statistical forecasts, intervention comparison, sensor and allocation transactions, imports, source adapters and storage
- `data/demo/` — seeded monthly history and reset command
- `firmware/`, `scripts/` — ESP32 sketch, simulator and synchronisation
- `supabase/` — PostgreSQL migrations and deterministic seed
- `tests/`, `.github/workflows/` — automated checks and CI
- `docs/` — architecture, method, source registry, deployment, hardware setup, demo script and execution results

## Operation and verification

See [forecasting method](docs/FORECASTING_METHOD.md), [API reference](docs/API_DOCUMENTATION.md), [data sources](docs/DATA_SOURCES.md), [database setup](docs/DATABASE.md), [hardware setup](docs/HARDWARE_SETUP.md), [deployment](docs/DEPLOYMENT.md), [four-person demo](docs/DEMO_SCRIPT.md) and [actual test results](docs/TEST_REPORT.md).

Historical forecast accuracy requires independent calibration and evaluation on verified KRS records. The miniature tank provides prototype telemetry only. Dam decisions require authorised operational review.

The [original project brief](https://github.com/VARUNg4059/AquaForecast-KRS/blob/475bc96/README.md) records the stage-one objectives.
