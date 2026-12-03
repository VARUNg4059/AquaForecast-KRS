import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { localSimulatorToken } from "../lib/device-api.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const base = new URL(process.env.AQUA_APP_URL || "http://127.0.0.1:3000");
const local = ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname);
if (!local && base.protocol !== "https:")
  throw Error("Remote simulation requires HTTPS");
const token =
  process.env.SIMULATOR_TOKEN ||
  (local && process.env.NODE_ENV !== "production"
    ? localSimulatorToken()
    : null);
if (!token)
  throw Error("Configure SIMULATOR_TOKEN on both server and simulator");
const interval = process.argv.includes("--fast") ? 10 : 5100;
async function post(path, payload, key) {
  const headers = { "Content-Type": "application/json" };
  if (key) headers.Authorization = "Bearer " + key;
  const response = await fetch(new URL("/api/iot/" + path, base), {
    method: "POST",
    headers,
    body: JSON.stringify({ mode: "demo", ...payload }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(path + " " + response.status + " " + data.error);
  return data;
}
async function readings(distances) {
  for (const distanceCm of distances) {
    const reading = {
      deviceId: "aquaforecast-simulator",
      readingId: randomUUID(),
      distanceCm,
      timestamp: new Date().toISOString(),
    };
    const { reading: r } = await post("readings", reading, token);
    const replay = await post("readings", reading, token);
    if (!replay.duplicate) throw Error("Replay was not deduplicated");
    console.log(
      r.source,
      r.volumeLitres + " L",
      r.fillPercentage.toFixed(1) + "%",
    );
    await wait(interval);
  }
}
const operator = (path, body) => post(path, body, process.env.OPERATOR_TOKEN);
await readings([20.05, 20, 19.95]);
for (const [kind, distances] of [
  ["fill", [17, 13, 10.05, 10, 9.95]],
  ["release", [11, 11.45, 11.5, 11.55]],
]) {
  const sessionId = randomUUID();
  await operator("session/start", { sessionId, kind, controlled: true });
  await readings(distances);
  const { event } = await operator("session/complete", {
    sessionId,
    controlled: true,
  });
  console.log(kind, event.amount + " L; outstanding " + event.closing + " L");
}
if (process.argv.includes("--disconnect")) {
  console.log("Pausing telemetry for 31 seconds");
  await wait(31000);
  const status = await fetch(new URL("/api/iot/status?mode=demo", base)).then(
    (r) => r.json(),
  );
  if (status.connected !== false) throw Error("Expected disconnected status");
  await readings([11.5]);
  console.log("Recovered after outage");
}
