import { syncSources, getSources } from "../lib/sources.mjs";
await syncSources(process.argv[2]);
console.table(
  (await getSources())
    .filter((s) => s.endpoint)
    .map(({ id, status, lastSuccess, error }) => ({
      id,
      status,
      lastSuccess,
      error,
    })),
);
