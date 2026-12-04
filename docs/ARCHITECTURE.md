# AquaForecast architecture

The Next.js App Router serves the fourteen workspaces and the Node.js HTTP API. Reservoir analyses use the same deterministic JavaScript module on both sides. The dashboard opens in offline-capable synthetic mode and the browser persists editable assumptions. Imports and reports use server storage.

- **Reservoir planning** uses monthly inflow totals, reported storage and seasonal scenarios. Tank calibration and geometry never enter the reservoir model.
- **Prototype monitoring** uses a single configured sensor identity, authenticated intake and server-calculated dimensions. Simulated devices have their own identity and mode. SQLite transactions serialize allocation changes.
- **Forecasts** calculate hypothetical releases in memory. Only recording a controlled session or an explicit allocation event changes the operational ledger.
- **Data sources** expose freshness, retrieval errors and manual import paths. Weather observations require calibration before they can inform catchment inflow.
- **Persistence** uses a local planning SQLite file by default. With both Supabase server variables configured, planning imports, saved forecast runs and generated report records go to PostgREST. Vercel stores telemetry, the ledger and source cache in Supabase using migration 003. Local development can use the same path with AQUA_HOSTED_STORAGE=1.
- **Application boundary** is advisory. There are no gate control commands. For service production, engineering validation, signed basin-level schedules, access governance and independent hydrological calibration are required.