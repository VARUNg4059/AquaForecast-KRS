import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export class DeviceError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}
function requireThat(condition, message, status) {
  if (!condition) throw new DeviceError(message, status);
}
export const DEVICE_IDS = {
  demo: "aquaforecast-simulator",
  prototype: "aquaforecast-krs-prototype-01",
};
const round = (x) => Math.round(x * 1e8) / 1e8;
const now = () => new Date().toISOString();
const defaults = {
  lengthCm: 40,
  breadthCm: 25,
  usableHeightCm: 30,
  mountCm: 30,
  revision: 0,
};
const decode = (row) => (row ? JSON.parse(row.payload) : null);
export function checkedId(value) {
  requireThat(
    typeof value === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(value),
    "Invalid identifier",
  );
  return value;
}
function numeric(x, min, max, name) {
  requireThat(Number.isFinite(x) && x >= min && x <= max, "Invalid " + name);
  return x;
}
export function distanceFromPulse(microseconds) {
  return (numeric(microseconds, 0, 30000, "pulse") * 0.0343) / 2;
}
export function tank(distanceCm, calibration = defaults) {
  numeric(distanceCm, 2, 400, "ultrasonic distance (2–400 cm)");
  const waterDepthCm = round(calibration.mountCm - distanceCm);
  requireThat(
    waterDepthCm >= 0 && waterDepthCm <= calibration.usableHeightCm,
    "Distance is outside the calibrated tank",
  );
  const area = calibration.lengthCm * calibration.breadthCm;
  return {
    waterDepthCm,
    volumeLitres: round((waterDepthCm * area) / 1000),
    capacityLitres: (area * calibration.usableHeightCm) / 1000,
    fillPercentage: round((100 * waterDepthCm) / calibration.usableHeightCm),
  };
}
export class DeviceStore {
  constructor(
    filename = process.env.AQUA_DEVICE_DB ||
      resolve(".runtime", "devices.sqlite"),
  ) {
    if (filename !== ":memory:")
      mkdirSync(dirname(filename), { recursive: true });
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS readings (seq INTEGER PRIMARY KEY, mode TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(mode,id));
      CREATE INDEX IF NOT EXISTS device_time ON readings(mode,seq);
      CREATE TABLE IF NOT EXISTS calibrations (mode TEXT PRIMARY KEY, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (mode TEXT NOT NULL,id TEXT NOT NULL,active INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(mode,id));
      CREATE UNIQUE INDEX IF NOT EXISTS single_active_session ON sessions(mode) WHERE active=1;
      CREATE TABLE IF NOT EXISTS ledger (seq INTEGER PRIMARY KEY,mode TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,UNIQUE(mode,id));
      CREATE INDEX IF NOT EXISTS ledger_scope ON ledger(mode,seq);
      CREATE TABLE IF NOT EXISTS device_audit (seq INTEGER PRIMARY KEY,at TEXT NOT NULL,mode TEXT NOT NULL,action TEXT NOT NULL);`);
  }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }
  audit(mode, action) {
    this.db
      .prepare("INSERT INTO device_audit(at,mode,action) VALUES (?,?,?)")
      .run(now(), mode, action);
  }
  calibration(mode) {
    return (
      decode(
        this.db
          .prepare("SELECT payload FROM calibrations WHERE mode=?")
          .get(mode),
      ) || { ...defaults }
    );
  }
  active(mode) {
    return decode(
      this.db
        .prepare("SELECT payload FROM sessions WHERE mode=? AND active=1")
        .get(mode),
    );
  }
  calibrate(mode, body) {
    return this.transaction(() => {
      requireThat(
        !this.active(mode),
        "Complete or cancel the open session before recalibrating",
        409,
      );
      const c = {};
      for (const key of ["lengthCm", "breadthCm", "usableHeightCm", "mountCm"])
        c[key] = numeric(body[key], 0.1, 400, key);
      requireThat(
        c.mountCm >= c.usableHeightCm,
        "Mounting distance must cover usable height",
      );
      c.revision = this.calibration(mode).revision + 1;
      this.db
        .prepare(
          "INSERT OR REPLACE INTO calibrations(mode,payload) VALUES (?,?)",
        )
        .run(mode, JSON.stringify(c));
      this.audit(mode, "calibration updated");
      return c;
    });
  }
  history(mode, limit = 100) {
    return this.db
      .prepare(
        "SELECT payload FROM readings WHERE mode=? ORDER BY seq DESC LIMIT ?",
      )
      .all(mode, limit)
      .map(decode);
  }
  status(mode) {
    const reading = this.history(mode, 1)[0];
    return {
      mode,
      deviceId: DEVICE_IDS[mode],
      lastSeen: reading?.receivedAt || null,
      connected:
        !!reading && Date.now() - Date.parse(reading.timestamp) < 30000,
      calibration: this.calibration(mode),
      activeSession: this.active(mode),
    };
  }
  ingest(mode, body) {
    checkedId(body.readingId);
    requireThat(
      body.deviceId === DEVICE_IDS[mode],
      "Incorrect device identity",
    );
    return this.transaction(() => {
      const existing = decode(
        this.db
          .prepare("SELECT payload FROM readings WHERE mode=? AND id=?")
          .get(mode, body.readingId),
      );
      if (existing) {
        requireThat(
          existing.distanceCm === body.distanceCm &&
            (!body.timestamp || body.timestamp === existing.timestamp),
          "Reading ID already used with different data",
          409,
        );
        return { reading: existing, duplicate: true };
      }
      const receivedAt = now();
      const timestamp = body.timestamp ?? receivedAt;
      requireThat(
        typeof timestamp === "string" &&
          /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(timestamp) &&
          Math.abs(Date.now() - Date.parse(timestamp)) <= 120000,
        "Timestamp must be UTC within two minutes",
      );
      const latest = this.history(mode, 1)[0];
      requireThat(
        !latest || Date.parse(timestamp) >= Date.parse(latest.timestamp),
        "Out-of-order timestamp",
        409,
      );
      const c = this.calibration(mode);
      const reading = {
        mode,
        deviceId: body.deviceId,
        readingId: body.readingId,
        distanceCm: body.distanceCm,
        ...tank(body.distanceCm, c),
        revision: c.revision,
        timestamp,
        receivedAt,
        source: mode === "demo" ? "Simulated ESP32" : "Physical ESP32",
      };
      this.db
        .prepare("INSERT INTO readings(mode,id,payload) VALUES (?,?,?)")
        .run(mode, body.readingId, JSON.stringify(reading));
      return { reading, duplicate: false };
    });
  }
  stable(mode, afterSeq = 0) {
    const rows = this.db
      .prepare(
        "SELECT seq,payload FROM readings WHERE mode=? AND seq>? ORDER BY seq DESC LIMIT 3",
      )
      .all(mode, afterSeq);
    const readings = rows.map(decode);
    const c = this.calibration(mode);
    requireThat(
      readings.length === 3 &&
        readings.every(
          (r) =>
            r.revision === c.revision &&
            Math.abs(Date.now() - Date.parse(r.timestamp)) < 30000,
        ),
      "Three fresh readings under the current calibration are required",
      409,
    );
    const depth = readings.map((r) => r.waterDepthCm).sort((a, b) => a - b);
    requireThat(
      depth[2] - depth[0] <= 0.4,
      "Wait for three stable endpoint readings",
      409,
    );
    return {
      seq: rows[0].seq,
      depth: depth[1],
      volume: round((depth[1] * c.lengthCm * c.breadthCm) / 1000),
      timestamp: readings[0].timestamp,
    };
  }
  start(mode, body) {
    checkedId(body.sessionId);
    requireThat(
      body.controlled === true && ["fill", "release"].includes(body.kind),
      "Confirm isolated fill or interstate release",
    );
    return this.transaction(() => {
      const old = decode(
        this.db
          .prepare("SELECT payload FROM sessions WHERE mode=? AND id=?")
          .get(mode, body.sessionId),
      );
      if (old) {
        requireThat(old.kind === body.kind, "Session ID conflict", 409);
        return old;
      }
      requireThat(!this.active(mode), "A session is already open", 409);
      const session = {
        mode,
        sessionId: body.sessionId,
        kind: body.kind,
        start: this.stable(mode),
        status: "open",
        rate: numeric(body.rate ?? 0.27, 0, 1, "rate"),
      };
      this.db
        .prepare("INSERT INTO sessions VALUES (?,?,1,?)")
        .run(mode, body.sessionId, JSON.stringify(session));
      this.audit(mode, "session started");
      return session;
    });
  }
  complete(mode, body) {
    checkedId(body.sessionId);
    return this.transaction(() => {
      const s = decode(
        this.db
          .prepare("SELECT payload FROM sessions WHERE mode=? AND id=?")
          .get(mode, body.sessionId),
      );
      requireThat(s, "Unknown session", 404);
      if (s.status !== "open") return s;
      if (body.cancel === true) {
        s.status = "cancelled";
      } else {
        requireThat(
          body.controlled === true,
          "Confirm no simultaneous inflow and outflow",
        );
        const end = this.stable(mode, s.start.seq);
        const sign = s.kind === "fill" ? 1 : -1;
        let previousTime = Date.parse(s.start.timestamp);
        let extreme = s.start.depth;
        for (const row of this.db
          .prepare(
            "SELECT payload FROM readings WHERE mode=? AND seq>? AND seq<=? ORDER BY seq",
          )
          .iterate(mode, s.start.seq, end.seq)) {
          const reading = decode(row);
          const elapsed = Date.parse(reading.timestamp) - previousTime;
          requireThat(
            elapsed <= 30000 && (reading.waterDepthCm - extreme) * sign >= -0.6,
            "Interrupted or reversed session; cancel and repeat",
            409,
          );
          previousTime = Date.parse(reading.timestamp);
          extreme =
            sign === 1
              ? Math.max(extreme, reading.waterDepthCm)
              : Math.min(extreme, reading.waterDepthCm);
        }
        const change = (end.depth - s.start.depth) * sign;
        requireThat(
          change > 0.6,
          "Change is below noise tolerance or has the wrong direction",
          409,
        );
        s.end = end;
        s.status = "completed";
        s.event = this.append(mode, {
          eventId: "session:" + s.sessionId,
          kind: s.kind,
          amount: round((end.volume - s.start.volume) * sign),
          rate: s.rate,
          reference: "Controlled measurement " + s.sessionId,
        });
      }
      this.db
        .prepare("UPDATE sessions SET active=0,payload=? WHERE mode=? AND id=?")
        .run(JSON.stringify(s), mode, s.sessionId);
      this.audit(mode, "session " + s.status);
      return s;
    });
  }
  ledger(mode) {
    const events = this.db
      .prepare("SELECT payload FROM ledger WHERE mode=? ORDER BY seq DESC")
      .all(mode)
      .map(decode);
    return {
      mode,
      unit: mode === "planning" ? "TMC" : "L",
      outstanding: events[0]?.closing ?? 0,
      events,
    };
  }
  record(mode, body) {
    requireThat(
      mode !== "prototype" || body.kind === "adjustment",
      "Physical volumes require a controlled session",
    );
    requireThat(
      !String(body.eventId).startsWith("session:"),
      "Reserved event identifier",
    );
    return this.transaction(() => this.append(mode, body));
  }
  append(mode, body) {
    checkedId(body.eventId);
    requireThat(
      ["fill", "release", "adjustment"].includes(body.kind),
      "Invalid ledger entry kind",
    );
    const amount = numeric(
      body.amount,
      body.kind === "adjustment" ? -1e7 : 0,
      1e7,
      "volume",
    );
    const rate = numeric(body.rate ?? 0.27, 0, 1, "allocation rate");
    requireThat(
      typeof body.reference === "string" &&
        body.reference.trim().length > 0 &&
        body.reference.length <= 240,
      "A source reference is required",
    );
    const old = decode(
      this.db
        .prepare("SELECT payload FROM ledger WHERE mode=? AND id=?")
        .get(mode, body.eventId),
    );
    if (old) {
      requireThat(
        old.kind === body.kind &&
          old.amount === amount &&
          old.rate === rate &&
          old.reference === body.reference,
        "Conflicting event ID",
        409,
      );
      return old;
    }
    const opening =
      decode(
        this.db
          .prepare(
            "SELECT payload FROM ledger WHERE mode=? ORDER BY seq DESC LIMIT 1",
          )
          .get(mode),
      )?.closing ?? 0;
    const collected = body.kind === "fill" ? amount : 0,
      actualRelease = body.kind === "release" ? amount : 0;
    const accrued = round(collected * rate),
      credited = Math.min(opening, actualRelease),
      adjustment = body.kind === "adjustment" ? amount : 0;
    const closing = round(opening + accrued - credited + adjustment);
    requireThat(closing >= 0, "Adjustment exceeds outstanding obligation");
    const event = {
      eventId: body.eventId,
      kind: body.kind,
      mode,
      unit: mode === "planning" ? "TMC" : "L",
      timestamp: now(),
      reference: body.reference,
      rate,
      amount,
      opening,
      collected,
      accrued,
      actualRelease,
      credited,
      excess: round(actualRelease - credited),
      adjustment,
      closing,
    };
    this.db
      .prepare("INSERT INTO ledger(mode,id,payload) VALUES (?,?,?)")
      .run(mode, body.eventId, JSON.stringify(event));
    this.audit(mode, "ledger " + body.kind);
    return event;
  }
}
