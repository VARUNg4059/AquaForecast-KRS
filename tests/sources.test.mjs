import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import {
  parseImport,
  normaliseWeather,
  getSources,
  syncSources,
  getWeather,
} from "../lib/sources.mjs";
import { reference, project } from "../lib/model.mjs";
process.env.AQUA_SOURCES_DB = ":memory:";
const columns = ["date", "storageTmc", "inflowTmc", "rainfallMm"],
  values = ["2024-01-01", "20", "3", "12"];
const fixture = {
  daily_units: {
    precipitation_sum: "mm",
    temperature_2m_mean: "°C",
    et0_fao_evapotranspiration: "mm",
  },
  daily: {
    time: ["2026-12-03"],
    precipitation_sum: [2],
    temperature_2m_mean: [25],
    et0_fao_evapotranspiration: [4],
  },
};
test("CSV and XLSX yield the same source-labelled monthly volumes", () => {
  const csv = Buffer.from(columns.join(",") + "\n" + values.join(","));
  const xml =
    "<worksheet><sheetData>" +
    [columns, values]
      .map(
        (r, i) =>
          "<row>" +
          r
            .map(
              (v, j) =>
                '<c r="' +
                String.fromCharCode(65 + j) +
                (i + 1) +
                '" t="inlineStr"><is><t>' +
                v +
                "</t></is></c>",
            )
            .join("") +
          "</row>",
      )
      .join("") +
    "</sheetData></worksheet>";
  const xlsx = Buffer.from(
    zipSync({ "xl/worksheets/sheet1.xml": strToU8(xml) }),
  );
  for (const [buffer, name] of [
    [csv, "sample.csv"],
    [xlsx, "sample.xlsx"],
  ]) {
    const [r] = parseImport(buffer, name, "User observation");
    assert.equal(r.storageTmc, 20);
    assert.equal(r.classification, "imported");
    assert.equal(r.date, "2024-01-01");
  }
});
test("malformed monthly imports are rejected before persistence", () => {
  for (const body of [
    "date,x,y,z\n" + values,
    columns + "\n2024-13-01,2,0,2",
    columns + "\n2024-01-01,20,-1,0",
    columns + "\n" + values + "\n" + values,
  ])
    assert.throws(() => parseImport(Buffer.from(body), "a.csv", "user"));
});
test("weather adapters reject unknown units and impossible dates", () => {
  assert.equal(normaliseWeather("open-meteo", fixture)[0].referenceETmm, 4);
  assert.throws(() =>
    normaliseWeather("open-meteo", {
      ...fixture,
      daily_units: { precipitation_sum: "inch" },
    }),
  );
  assert.throws(() =>
    normaliseWeather("open-meteo", {
      ...fixture,
      daily: { ...fixture.daily, time: ["2025-02-30"] },
    }),
  );
  assert.throws(() =>
    normaliseWeather("nasa-power", { properties: { parameter: {} } }),
  );
});
test("cache deduplicates concurrent retrievals and preserves records after throttling", async (t) => {
  let calls = 0;
  const mock = t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json(fixture);
  });
  await Promise.all([syncSources("open-meteo"), syncSources("open-meteo")]);
  await syncSources("open-meteo");
  assert.equal(calls, 1);
  assert.equal(
    (await getSources()).find((s) => s.id === "open-meteo").status,
    "Connected",
  );
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 86400000);
  mock.mock.mockImplementation(async () => new Response("", { status: 429 }));
  await syncSources("open-meteo");
  assert.equal((await getWeather()).records.length, 1);
  assert.equal((await getWeather()).status, "Stale cached data");
});
test("network failures retry within a bound and remain visible", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    throw new DOMException("Timeout", "TimeoutError");
  });
  await syncSources("open-meteo-archive");
  assert.equal(calls, 3);
  assert.equal(
    (await getWeather("open-meteo-archive")).status,
    "Temporarily unavailable",
  );
});
test("referenced monthly schedules supersede the prototype fraction", () => {
  const o = {
    policyMode: "schedule",
    policyReference: "Test direction",
    scheduledRelease: 1,
    schedule: { "2026-01": 1 },
    months: 1,
  };
  assert.equal(reference("normal", o).allocation, 1);
  assert.equal(project(o).periods[0].allocation, 1);
  assert.throws(() => project({ ...o, months: 2 }));
  assert.throws(() => reference("drought", { ...o, policyReference: "" }));
});
