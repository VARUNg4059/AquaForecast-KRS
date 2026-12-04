import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { hostedDevice } from "../lib/hosted-device.mjs";
import { DEVICE_IDS } from "../lib/device-store.mjs";

test("Vercel storage migration preserves session accounting across independent requests", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;",
  );
  for (const name of ["001_planning", "002_domain", "003_vercel_runtime"]) {
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
        "utf8",
      ),
    );
  }
  await db.exec("set role anon");
  await assert.rejects(
    db.query("select public.aqua_device_snapshot('demo','iot/status','{}',3)"),
    /permission denied/,
  );
  await db.exec("reset role;set role service_role");
  const call = async (name, p) => {
    let q, args;
    if (name === "aqua_device_snapshot") {
      q = "select public.aqua_device_snapshot($1,$2,$3,$4) as result";
      args = [p.dataset, p.operation, JSON.stringify(p.input), p.history_limit];
    } else {
      q = "select public.aqua_device_commit($1,$2,$3) as result";
      args = [p.dataset, p.expected, JSON.stringify(p.changes)];
    }
    return (await db.query(q, args)).rows[0].result;
  };
  let id = 0;
  const run = (op, body, method) =>
    hostedDevice("demo", op, body, 3, (s) => s[method]("demo", body), call);
  async function sample(distanceCm) {
    const payload = {
      deviceId: DEVICE_IDS.demo,
      readingId: "r" + ++id,
      distanceCm,
    };
    await run("iot/readings", payload, "ingest");
    assert.equal(
      (await run("iot/readings", payload, "ingest")).duplicate,
      true,
    );
  }
  for (let n = 0; n < 3; n++) await sample(20);
  const fill = { sessionId: "fill", kind: "fill", controlled: true };
  await run("iot/session/start", fill, "start");
  for (let n = 0; n < 3; n++) await sample(10);
  const result = await run("iot/session/complete", fill, "complete");
  assert.equal(result.event.accrued, 2.7);
  assert.deepEqual(await run("iot/session/complete", fill, "complete"), result);
  const release = { sessionId: "release", kind: "release", controlled: true };
  await run("iot/session/start", release, "start");
  for (let n = 0; n < 3; n++) await sample(11.5);
  assert.equal(
    (await run("iot/session/complete", release, "complete")).event.closing,
    1.2,
  );
  const one = { eventId: "one", kind: "fill", reference: "test", amount: 10 };
  await Promise.all(
    [one, one, { ...one, eventId: "two" }].map((b) =>
      run("allocation/events", b, "record"),
    ),
  );
  const ledger = await run("allocation/ledger", {}, "ledger");
  assert.equal(ledger.outstanding, 6.6);
  assert.equal(ledger.events.length, 4);
  const other = await hostedDevice(
    "planning",
    "allocation/ledger",
    {},
    3,
    (s) => s.ledger("planning"),
    call,
  );
  assert.equal(other.outstanding, 0);
  const save = (entry) =>
    db.query("select public.aqua_write_source($1,$2)", [
      "test-weather",
      JSON.stringify(entry),
    ]);
  const record = {
    status: "Connected",
    lastSuccess: "2026-12-01T00:00:00Z",
    lastAttempt: "2026-12-01T00:00:00Z",
    records: [1],
  };
  await save(record);
  await save({ ...record, lastAttempt: "2026-11-30T00:00:00Z", records: [] });
  assert.deepEqual(
    (await db.query("select payload from public.aqua_source_cache")).rows[0]
      .payload,
    record,
  );
  assert.equal(
    (await db.query("select count(*)::int as n from public.aqua_ingestion_log"))
      .rows[0].n,
    2,
  );
});
