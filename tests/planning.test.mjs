import test from "node:test";
import assert from "node:assert/strict";
import { allowed, list, save } from "../lib/store.mjs";
import { calculate, records } from "../lib/planning.mjs";
import { POST } from "../app/api/[...path]/route.js";
process.env.AQUA_PLANNING_DB = ":memory:";
test("forecast saves distinguish storage failures from invalid horizons", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 401 }));
  const previous = { ...process.env };
  const settings = {
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test-only",
    OPERATOR_TOKEN: "test-operator",
  };
  Object.assign(process.env, settings);
  t.after(() => {
    for (const key of Object.keys(settings)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  async function run(days) {
    return POST(new Request("https://example.invalid/api/forecast/run", {
      method: "POST",
      headers: { authorization: "Bearer test-operator", "content-type": "application/json" },
      body: JSON.stringify({ mode: "demo", days }),
    }), { params: { path: ["forecast", "run"] } });
  }
  assert.equal((await run(2)).status, 400);
  const unavailable = await run(7);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { error: "Hosted database unavailable" });
});
test("daily forecasts preserve opening assumptions and use daily volumes", async () => {
  const options = {
    storage: 22,
    reserve: 18,
    losses: 3.1,
    agricultural: 6,
    allocationRate: 0.2,
  };
  const monthly = await calculate(options, "demo");
  const daily = await calculate(options, "demo", 7);
  assert.equal(daily.resolution, "daily");
  assert.equal(daily.projection.periods.length, 7);
  const first = daily.projection.periods[0];
  assert.equal(first.openingStorage, 22);
  assert.equal(first.reserve, 18);
  assert.equal(first.losses, 0.1);
  assert.equal(
    first.agricultural,
    monthly.projection.periods[0].agricultural / 31,
  );
  assert.equal(first.allocation, first.inflow * 0.2);
  await assert.rejects(calculate(options, "planning", 7), /daily dataset/);
  await assert.rejects(calculate(options, "demo", 8), /1, 7 or 30/);
});
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
test("import corrections are idempotent and stay separate from demonstration history", async () => {
  assert.equal((await records("demo")).length, 180);
  const date = "2023-04-01";
  await save("history", "planning", [
    [
      date,
      {
        date,
        storageTmc: 17,
        inflowTmc: 3,
        rainfallMm: 25,
        classification: "imported",
      },
    ],
  ]);
  await save("history", "planning", [
    [
      date,
      {
        date,
        storageTmc: 18,
        inflowTmc: 3,
        rainfallMm: 25,
        classification: "imported",
      },
    ],
  ]);
  assert.equal((await records("planning")).length, 1);
  assert.equal((await records("planning"))[0].storage, 18);
  await assert.rejects(calculate({}, "planning"), /Insufficient data/);
  const result = await calculate({ scenario: "drought" }, "demo");
  assert.equal(result.projection.periods.length, 120);
  assert.equal((await list("forecast", "demo")).length, 0);
  assert.equal(result.reference.recommended.toFixed(2), "6.19");
});
test("protected writes reject foreign browser origins and missing remote credentials", () => {
  delete process.env.OPERATOR_TOKEN;
  assert.equal(
    allowed(new Request("https://example.org/api/data/import")),
    false,
  );
  assert.equal(
    allowed(
      new Request("http://localhost/api/data/import", {
        headers: { origin: "https://elsewhere.example" },
      }),
    ),
    false,
  );
  process.env.OPERATOR_TOKEN = "private-test-token";
  assert.equal(
    allowed(
      new Request("https://example.org/api/data/import", {
        headers: { authorization: "Bearer private-test-token" },
      }),
    ),
    true,
  );
  delete process.env.OPERATOR_TOKEN;
});
