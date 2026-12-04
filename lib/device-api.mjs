import { needsHostedStorage } from "./supabase.mjs";
import { hostedDevice } from "./hosted-device.mjs";
import { localDevelopment } from "./local-access.mjs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DEVICE_IDS, DeviceError, DeviceStore } from "./device-store.mjs";

let store;
export function localSimulatorToken() {
  const path = resolve(".runtime", "simulator.key");
  mkdirSync(resolve(".runtime"), { recursive: true });
  if (!existsSync(path)) {
    try {
      writeFileSync(path, randomBytes(32).toString("hex"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  return readFileSync(path, "utf8").trim();
}
function authentic(req, secret) {
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const hash = (s) => createHash("sha256").update(s).digest();
  return (
    !!secret &&
    !!given &&
    req.headers.get("authorization").startsWith("Bearer ") &&
    timingSafeEqual(hash(given), hash(secret))
  );
}
function operator(req) {
  if (process.env.OPERATOR_TOKEN && authentic(req, process.env.OPERATOR_TOKEN))
    return;
  if (!process.env.OPERATOR_TOKEN && localDevelopment(req)) return;
  throw new DeviceError("Operator authentication required", 401);
}
async function json(req) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    throw new DeviceError("Expected application/json", 415);
  const reader = req.body?.getReader();
  if (!reader) throw new DeviceError("Missing JSON body", 400);
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8192) {
      await reader.cancel();
      throw new DeviceError("Payload exceeds 8 KiB", 413);
    }
    chunks.push(value);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data;
  } catch {
    throw new DeviceError("Expected a JSON object", 400);
  }
}
export async function handleDevice(req, path) {
  try {
    const get = req.method === "GET";
    const reads = [
      "iot/latest",
      "iot/status",
      "iot/history",
      "allocation/ledger",
    ];
    const writes = [
      "iot/readings",
      "iot/calibrate",
      "iot/session/start",
      "iot/session/complete",
      "allocation/events",
    ];
    if (
      !(get ? reads : writes).includes(path) ||
      !["GET", "POST"].includes(req.method)
    )
      throw new DeviceError("Unsupported endpoint or method", 404);
    const url = new URL(req.url);
    const body = get ? {} : await json(req);
    const mode = get ? (url.searchParams.get("mode") ?? "demo") : body.mode;
    if (
      !(
        path.startsWith("iot/")
          ? Object.keys(DEVICE_IDS)
          : ["demo", "prototype", "planning"]
      ).includes(mode)
    )
      throw new DeviceError("An explicit supported data mode is required");
    if (path === "iot/readings") {
      const secret =
        mode === "prototype"
          ? process.env.IOT_DEVICE_TOKEN
          : process.env.SIMULATOR_TOKEN ||
            (localDevelopment(req) ? localSimulatorToken() : null);
      if (!authentic(req, secret))
        throw new DeviceError("Device authentication required", 401);
    } else if (!get || mode !== "demo") {
      operator(req);
    }
    const limit =
      path === "iot/history" ? Number(url.searchParams.get("limit") ?? 100) : 3;
    if (!Number.isInteger(limit) || limit < 1 || limit > 500)
      throw new DeviceError("Limit must be 1�500");
    const operate = (store) => {
      let response;
      switch (path) {
        case "iot/readings":
          response = store.ingest(mode, body);
          break;
        case "iot/latest":
          response = { reading: store.history(mode, 1)[0] ?? null };
          break;
        case "iot/status":
          response = store.status(mode);
          break;
        case "iot/history": {
          const limit = Number(url.searchParams.get("limit") ?? 100);
          if (!Number.isInteger(limit) || limit < 1 || limit > 500)
            throw new DeviceError("Limit must be 1–500");
          response = { readings: store.history(mode, limit) };
          break;
        }
        case "iot/calibrate":
          response = store.calibrate(mode, body);
          break;
        case "iot/session/start":
          response = store.start(mode, body);
          break;
        case "iot/session/complete":
          response = store.complete(mode, body);
          break;
        case "allocation/ledger":
          response = store.ledger(mode);
          break;
        case "allocation/events":
          response = store.record(mode, body);
          break;
      }
      return response;
    };
    const response = needsHostedStorage()
      ? await hostedDevice(mode, path, body, limit, operate)
      : operate((store ??= new DeviceStore()));
    return Response.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof DeviceError
            ? error.message
            : "Device storage operation failed",
      },
      {
        status: error instanceof DeviceError ? error.status : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
