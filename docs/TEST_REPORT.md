# AquaForecast verification — 4 December 2026

The original Windows workspace passed the following checks after daily forecast persistence was added.

| Command | Observed result |
| --- | --- |
| `npm test` | 29 unit and integration tests passed, including the HTTP device simulator, storage accounting, import validation and daily forecast assumptions. |
| `npm run test:e2e` | Four Edge browser tests passed in 23.9 seconds. They cover navigation, the normal and drought reference calculations, a saved seven-day forecast, the allocation demonstration, a PDF download, a planning import and mobile navigation. |
| `npm run lint` and `npm run typecheck` | Both exited successfully. |
| `npm run build` | Next.js compiled the production application, checked TypeScript and finished page generation. |

The browser save test selected seven days, checked the seven displayed rows, saved the forecast, read it back from the history API and compared its last date with the visible table. The local health endpoint returned HTTP 200 with local storage selected.

Reference cases start at 20 TMC. The normal case finishes at 17.30 TMC. The drought case finishes at 12.19 TMC under the requested withdrawal and recommends a reserve-compatible withdrawal of 6.19 TMC.

Earlier integration checks retrieved weather data from both Open-Meteo adapters and NASA POWER. The ESP32 simulator exercised a controlled 10 L fill and 1.5 L release. Database migrations and the repeatable seed ran in a temporary PostgreSQL-compatible PGlite instance. Physical ESP32 calibration, hosted Supabase connectivity, and predictive accuracy on verified KRS historical observations remain unverified.
