import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import {
  DeviceStore,
  DEVICE_IDS,
  tank,
  distanceFromPulse,
} from "../lib/device-store.mjs";
import { handleDevice } from "../lib/device-api.mjs";

function setup(t) {
  const store = new DeviceStore(":memory:");
  t.after(() => store.db.close());
  let sequence = 0;
  const read = (distanceCm, mode = "demo") =>
    store.ingest(mode, {
      mode,
      deviceId: DEVICE_IDS[mode],
      distanceCm,
      readingId: "r" + ++sequence,
    });
  return { store, read };
}
test("geometry, round trip distance, validity and derived measurements", (t) => {
  assert.deepEqual(tank(10), {
    waterDepthCm: 20,
    volumeLitres: 20,
    capacityLitres: 30,
    fillPercentage: 66.66666667,
  });
  assert.equal(distanceFromPulse(2000), 34.3);
  assert.throws(() => tank(31));
  assert.throws(() => tank(0));
  const { store } = setup(t);
  const payload = {
    deviceId: DEVICE_IDS.demo,
    readingId: "r",
    distanceCm: 10,
    volumeLitres: 999,
  };
  assert.equal(store.ingest("demo", payload).reading.volumeLitres, 20);
  assert.equal(store.ingest("demo", payload).duplicate, true);
  assert.throws(() => store.ingest("demo", { ...payload, distanceCm: 11 }));
  assert.equal(store.history("prototype").length, 0);
});
test("controlled sessions book 27 percent exactly once, release credits cap at outstanding", (t) => {
  const { store, read } = setup(t);
  for (const d of [20.02, 20, 19.98]) read(d);
  const fill = { sessionId: "fill1", kind: "fill", controlled: true };
  store.start("demo", fill);
  assert.throws(() => store.calibrate("demo", {}));
  for (const d of [15, 12, 10.02, 10, 9.98]) read(d);
  assert.equal(store.complete("demo", fill).event.accrued, 2.7);
  store.complete("demo", fill);
  assert.equal(store.ledger("demo").events.length, 1);
  const release = { sessionId: "r2", kind: "release", controlled: true };
  store.start("demo", release);
  for (const d of [11.48, 11.5, 11.52]) read(d);
  assert.equal(store.complete("demo", release).event.closing, 1.2);
  const e = store.record("demo", {
    kind: "release",
    reference: "test",
    amount: 2,
    eventId: "manual",
  });
  assert.equal(e.excess, 0.8);
  assert.equal(e.closing, 0);
  assert.equal(store.ledger("prototype").outstanding, 0);
});
test("calibration changes invalidate endpoint samples and noise produces no accrual", (t) => {
  const { store, read } = setup(t);
  for (const d of [20, 20, 20]) read(d);
  store.calibrate("demo", {
    lengthCm: 40,
    breadthCm: 25,
    usableHeightCm: 30,
    mountCm: 33,
  });
  const s = { sessionId: "a", kind: "fill", controlled: true };
  assert.throws(() => store.start("demo", s));
  for (const d of [20, 20, 20]) read(d);
  store.start("demo", s);
  for (const d of [19.9, 19.9, 19.9]) read(d);
  assert.throws(() => store.complete("demo", s));
  store.complete("demo", { ...s, cancel: true });
  assert.equal(store.ledger("demo").events.length, 0);
});
test("reversal cancels clean accounting; mixed directions excluded", (t) => {
  const { store, read } = setup(t);
  for (const d of [20, 20, 20]) read(d);
  const s = { sessionId: "reverse", kind: "fill", controlled: true };
  store.start("demo", s);
  for (const d of [13, 16, 10, 10, 10]) read(d);
  assert.throws(() => store.complete("demo", s), /reversed/);
  assert.equal(store.ledger("demo").outstanding, 0);
});
test("HTTP authentication and endpoint status validation", async () => {
  process.env.AQUA_DEVICE_DB = ":memory:";
  process.env.IOT_DEVICE_TOKEN = "test-only";
  process.env.OPERATOR_TOKEN = "operator-test";
  const request = (path, body, token) =>
    handleDevice(
      new Request("https://example.test/api/" + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      }),
      path,
    );
  const p = {
    deviceId: DEVICE_IDS.prototype,
    readingId: "hw1",
    mode: "prototype",
    distanceCm: 10,
  };
  assert.equal((await request("iot/readings", p, "invalid")).status, 401);
  assert.equal((await request("iot/readings", p, "test-only")).status, 200);
  assert.equal(
    (await (await request("iot/readings", p, "test-only")).json()).duplicate,
    true,
  );
  assert.equal(
    (
      await request(
        "iot/readings",
        { ...p, readingId: "hw2", distanceCm: 40 },
        "test-only",
      )
    ).status,
    422,
  );
  const fetchStatus = () =>
    handleDevice(
      new Request("https://example.test/api/iot/status?mode=prototype", {
        headers: { authorization: "Bearer operator-test" },
      }),
      "iot/status",
    );
  assert.equal((await (await fetchStatus()).json()).connected, true);
  const stale = new Date(Date.now() - 121000).toISOString();
  assert.equal(
    (
      await request(
        "iot/readings",
        { ...p, readingId: "expired", timestamp: stale },
        "test-only",
      )
    ).status,
    422,
  );
});
test("multiple SQLite writers serialize accrual and repeated event IDs", async (t) => {
  const path = join(
    mkdtempSync(join(tmpdir(), "aqua-ledger-")),
    "concurrent.sqlite",
  );
  const db = new DeviceStore(path);
  t.after(() => db.db.close());
  const moduleUrl = new URL("../lib/device-store.mjs", import.meta.url).href;
  const script = `import {workerData} from 'node:worker_threads';import {DeviceStore} from '${moduleUrl}';const store=new DeviceStore(workerData.path);for(const eventId of ['shared','own'+workerData.i])store.record('demo',{eventId,kind:'fill',amount:10,reference:'test'});store.db.close()`;
  await Promise.all(
    Array.from(
      { length: 4 },
      (_, i) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(
            new URL("data:text/javascript," + encodeURIComponent(script)),
            { workerData: { path, i } },
          );
          worker.on("error", reject);
          worker.on("exit", (code) =>
            code ? reject(Error("worker exit " + code)) : resolve(),
          );
        }),
    ),
  );
  assert.equal(db.ledger("demo").outstanding, 13.5);
  assert.equal(db.ledger("demo").events.length, 5);
});
