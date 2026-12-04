# Deploy AquaForecast on Vercel

Use the Next.js preset, project root containing package.json, Node.js 24.x and the existing npm build script. The hosted routes use the Node runtime and Supabase. The client UI and forecasting engine work as in local development.

## Database and secrets

1. In the correct Supabase project, apply migrations in numeric order. If 001_planning.sql and 002_domain.sql already ran, apply only 003_vercel_runtime.sql in the SQL Editor. The new migration creates the operational tables, account-restricted functions, RLS and grants for the simulator, ledger and weather cache. The reference seed is optional.
2. Use the project URL and a server-side Supabase secret key (or the legacy service_role key for the same project). In Vercel project settings set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY separately for the intended deployment environments. Use a separate Supabase project for previews when testing writes. Set OPERATOR_TOKEN to a new strong random secret. The operator enters it in the existing Settings screen to save forecasts, generate exports, import months and record allocations. Visitors can explore the synthetic scenarios without this credential. Keep all three settings server-only.
3. SIMULATOR_TOKEN enables an external software simulator. For a remote simulator set the same simulator and operator credentials on the simulator host and set AQUA_APP_URL there to the HTTPS deployment URL. CRON_SECRET is only needed if an external scheduler calls POST /api/data/sync. Manual synchronisation accepts the operator token. Physical ESP32 integration and IOT_DEVICE_TOKEN can be deferred.
4. Keep .env.local private. The included .vercelignore excludes local credentials, generated simulator keys, runtime databases, build caches, firmware configuration and handoff ZIPs.

## Publish and verify

From this project folder run:

```sh
npx vercel login
npx vercel link
```

Select your Vercel team and project, then set the environment variables above for Preview and Production. Run `npx vercel` for a preview. Check /api/health for HTTP 200 with supabase storage. A degraded status means an authenticated database or runtime migration check failed. With a test operator verify a saved forecast, a simulated allocation and a weather sync. Confirm the records after a fresh request or deployment. Use `npx vercel --prod` to publish the verified source with production settings. Verify /forecast and /api/health on the assigned production URL in a signed-out browser before sharing. Check Vercel Deployment Protection if visitors are asked for Vercel login. Environment changes require a new deployment.

The CLI path works without GitHub. Alternatively push this checkout to your intended repository with a normal push and import that repository into Vercel.

## Persistence

Vercel automatically selects hosted storage. vercel.json also sets AQUA_HOSTED_STORAGE=1 explicitly. Planning imports, forecasts and reports use planning_entries. Each device request runs the existing rules against an in-memory SQLite working set. Supabase commits the changed rows and audit data atomically with a revision check. Weather retrieval state and ingestion logs persist in Supabase. No operational SQLite file is written on Vercel.

The default local device/ledger and weather stores still use SQLite. Set AQUA_HOSTED_STORAGE=1 locally to exercise the cloud configuration. Deployments begin with the remote database contents and the bundled deterministic demo history. Local SQLite records and browser preferences do not transfer automatically. Never upload .runtime to populate a deployment. For new demo records, use authenticated simulator or operator actions.

References: [Vercel CLI deployment](https://vercel.com/docs/cli/deploy), [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables), [Vercel runtime filesystem](https://vercel.com/docs/functions/runtimes), [Supabase keys](https://supabase.com/docs/guides/getting-started/api-keys).
