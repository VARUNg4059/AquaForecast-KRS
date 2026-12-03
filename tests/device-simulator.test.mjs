import { test } from "node:test";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { handleDevice } from "../lib/device-api.mjs";

test("simulated device traverses HTTP routes, books measured volumes and stays isolated", async (t) => {
  process.env.AQUA_DEVICE_DB = ":memory:";
  process.env.SIMULATOR_TOKEN = "isolated-test-simulator";
  process.env.OPERATOR_TOKEN = "isolated-test-operator";
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const input = Buffer.concat(chunks);
    const request = new Request("http://" + req.headers.host + req.url, {
      headers: req.headers,
      method: req.method,
      body: input.length ? input : undefined,
    });
    const response = await handleDevice(
      request,
      new URL(request.url).pathname.slice(5),
    );
    res.writeHead(response.status, { "Content-Type": "application/json" });
    res.end(await response.text());
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port;
  const args = ["scripts/simulate-iot.mjs", "--fast"];
  if (process.env.AQUA_TEST_DISCONNECT === "1") args.push("--disconnect");
  const { stdout } = await promisify(execFile)(process.execPath, args, {
    env: { ...process.env, AQUA_APP_URL: base },
    timeout: 50000,
  });
  assert.match(stdout, /fill 10 L; outstanding 2.7 L/);
  assert.match(stdout, /release 1.5 L; outstanding 1.2 L/);
  const ledger = await fetch(base + "/api/allocation/ledger?mode=demo").then(
    (r) => r.json(),
  );
  assert.equal(ledger.events.length, 2);
  const real = await fetch(base + "/api/iot/latest?mode=prototype", {
    headers: { Authorization: "Bearer isolated-test-operator" },
  }).then((r) => r.json());
  assert.equal(real.reading, null);
});
