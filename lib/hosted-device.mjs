import { randomUUID } from "node:crypto";
import { DeviceError, DeviceStore } from "./device-store.mjs";
import { rpc } from "./supabase.mjs";

// The temporary calculation uses the same validation, calibration and accounting
// code as the bench prototype. Postgres owns all durable state on Vercel.
function loadRows(db, mode, rows) {
  for (const { seq, bucket, id, payload } of rows) {
    const json = JSON.stringify(payload);
    switch (bucket) {
      case "readings":
      case "ledger":
        db.prepare(
          "insert into " + bucket + "(seq,mode,id,payload) values(?,?,?,?)",
        ).run(seq, mode, id, json);
        break;
      case "sessions":
        db.prepare("insert into sessions values(?,?,?,?)").run(
          mode,
          id,
          Number(payload.status === "open"),
          json,
        );
        break;
      case "calibrations":
        db.prepare("insert into calibrations values(?,?)").run(mode, json);
        break;
      default:
        throw new Error("Unexpected device data");
    }
  }
}

function trackChanges(db) {
  db.exec("create temp table changes(bucket text,id text,payload text)");
  for (const table of ["readings", "ledger", "sessions", "calibrations"]) {
    const id = table === "calibrations" ? "new.mode" : "new.id";
    for (const action of ["insert", "update"]) {
      db.exec(
        "create temp trigger capture_" +
          table +
          "_" +
          action +
          " after " +
          action +
          " on " +
          table +
          " begin insert into changes values('" +
          table +
          "'," +
          id +
          ",new.payload); end",
      );
    }
  }
}

export async function hostedDevice(
  mode,
  path,
  body,
  limit,
  operate,
  call = rpc,
) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const snapshot = await call("aqua_device_snapshot", {
      dataset: mode,
      operation: path,
      input: body,
      history_limit: limit,
    });
    const store = new DeviceStore(":memory:");
    try {
      loadRows(store.db, mode, snapshot.rows);
      trackChanges(store.db);
      const result = operate(store);
      const changes = store.db
        .prepare("select * from changes")
        .all()
        .map((row) => ({ ...row, payload: JSON.parse(row.payload) }));
      for (const audit of store.db
        .prepare("select at,action from device_audit")
        .all()) {
        changes.push({ bucket: "audit", id: randomUUID(), payload: audit });
      }
      if (
        !changes.length ||
        (await call("aqua_device_commit", {
          dataset: mode,
          expected: snapshot.version,
          changes,
        }))
      )
        return result;
    } finally {
      store.db.close();
    }
  }
  throw new DeviceError(
    "Concurrent update in progress. Retry the same request.",
    409,
  );
}
