# Database configuration

The interactive prototype runs without credentials, using local SQLite for the planning records, source cache and device ledger. The sensor and allocation module commits each measured session and corresponding ledger event in one SQLite transaction. Forecasts never write to that ledger.

For hosted planning data, apply migrations in order using the Supabase SQL editor and optionally run seed.sql. The first migration defines the planning_entries table actually used by the server-side Supabase adapter. The second defines the domain tables, provenance fields, indexes, uniqueness constraints and row-level access boundary for future hosted telemetry and analytics. The migration does not migrate local device or source state automatically. The application does not currently subscribe to Supabase Realtime.

Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server and restart. Public and authenticated client roles have no table access by default. Keep the service role secret. Back up local runtime files with the application stopped or SQLite's online backup interface.
003_vercel_runtime.sql supplies the service-role-only operational tables and RPCs used on Vercel. The runtime rows separate demo, planning and physical data. A revision check protects each atomic session/ledger commit across function instances. Cache writes and ingestion logs share a transaction. See DEPLOYMENT.md for cloud setup.
