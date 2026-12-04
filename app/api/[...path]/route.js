import {
  profile,
  records,
  calculate,
  interventions,
} from "../../../lib/planning.mjs";
import { allowed, list, save } from "../../../lib/store.mjs";
import {
  getSources,
  syncSources,
  getWeather,
  parseImport,
} from "../../../lib/sources.mjs";
import { HostedDatabaseError, needsHostedStorage, supabase, rpc } from "../../../lib/supabase.mjs";
import { randomUUID } from "node:crypto";
import { profileObservations } from "../../../lib/verified-profile.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (x, status = 200) =>
  Response.json(x, { status, headers: { "Cache-Control": "no-store" } });
function options(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid options");
  const bounds = {
    storage: [0, 100],
    capacity: [1, 100],
    reserve: [0, 100],
    inflow: [0, 100],
    allocationRate: [0, 1],
    losses: [0, 100],
    domestic: [0, 100],
    agricultural: [0, 100],
    industrial: [0, 100],
    months: [1, 120],
    population: [1, 1e8],
    growth: [0, 0.3],
    lpcd: [1, 1000],
    sedimentation: [0, 10],
    capacityGain: [0, 20],
    leakage: [0, 0.99],
    efficiency: [0.01, 1],
    recycling: [0, 1],
    cropFactor: [0, 5],
    industrialGrowth: [0, 1],
    conservation: [0, 1],
    outstanding: [0, 100],
    cost: [0, 1e12],
    scheduledRelease: [0, 100],
  };
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (k === "policyMode") {
      if (!["prototype", "schedule"].includes(v))
        throw Error("Unknown allocation policy");
    } else if (k === "policyReference") {
      if (typeof v !== "string" || v.length > 1000)
        throw Error("Invalid policy reference");
    } else if (k === "schedule") {
      if (
        !v ||
        typeof v !== "object" ||
        Array.isArray(v) ||
        Object.keys(v).length > 240 ||
        Object.entries(v).some(
          ([month, amount]) =>
            !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
            !Number.isFinite(amount) ||
            amount < 0 ||
            amount > 100,
        )
      )
        throw Error("Invalid monthly schedule");
    } else if (k === "scenario") {
      if (!["normal", "wet", "drought", "severe"].includes(v))
        throw Error("Unknown scenario");
    } else if (
      !bounds[k] ||
      !Number.isFinite(v) ||
      v < bounds[k][0] ||
      v > bounds[k][1] ||
      (k === "months" && !Number.isInteger(v))
    )
      throw Error("Invalid " + k);
    out[k] = v;
  }
  return out;
}
export async function GET(req, ctx) {
  try {
    const p = (await ctx.params).path.join("/"),
      url = new URL(req.url),
      mode = url.searchParams.get("mode") || "demo";
    if (!["demo", "planning", "prototype"].includes(mode))
      return reply({ error: "Unknown mode" }, 400);
    switch (p) {
      case "health":
        if (
          needsHostedStorage() ||
          (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)
        ) {
          try {
            await supabase("planning_entries?select=id&limit=0");
            if (needsHostedStorage())
              await Promise.all([
                supabase("aqua_source_cache?select=id&limit=0"),
                rpc("aqua_device_snapshot", {
                  dataset: "demo",
                  operation: "iot/status",
                  input: {},
                  history_limit: 3,
                }),
              ]);
            return reply({ status: "ok", storage: "supabase" });
          } catch {
            return reply({ status: "degraded", storage: "supabase" }, 503);
          }
        }
        return reply({ status: "ok", storage: "local" });
      case "reservoirs":
        return reply([profile]);
      case "reservoirs/krs":
        return reply({ ...profile, observations: profileObservations });
      case "reservoirs/krs/current":
        return reply((await records(mode)).at(-1) || null);
      case "historical":
        return reply(await records(mode));
      case "data/sources":
        return reply(await getSources());
      case "weather/current":
      case "weather/forecast":
        return reply((await getWeather()) ?? { status: "No cached weather" });
      case "forecast/history":
        return reply(await list("forecast", mode));
      default:
        return reply({ error: "Unknown endpoint" }, 404);
    }
  } catch {
    return reply({ error: "Dataset unavailable" }, 503);
  }
}
export async function POST(req, ctx) {
  try {
    const p = (await ctx.params).path.join("/");
    if (Number(req.headers.get("content-length") || 0) > 2_100_000)
      return reply({ error: "File exceeds 2 MB" }, 413);
    if (
      ["data/import", "data/sync", "forecast/run", "reports/generate"].includes(
        p,
      ) &&
      !allowed(req, p === "data/sync")
    )
      return reply({ error: "Operator credential required" }, 401);
    const maxBytes = p === "data/import" ? 2_100_000 : 32_768;
    const reader = req.body?.getReader();
    if (!reader) return reply({ error: "A request body is required" }, 400);
    let length = 0;
    const chunks = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) {
        await reader.cancel();
        return reply({ error: "Request exceeds the size limit" }, 413);
      }
      chunks.push(value);
    }
    const body = new Response(Buffer.concat(chunks), {
      headers: {
        "Content-Type": req.headers.get("content-type") || "application/json",
      },
    });
    if (p === "data/import") {
      const data = await body.formData(),
        file = data.get("file");
      if (!file || file.size > 2e6)
        return reply({ error: "Choose a CSV or XLSX up to 2 MB" }, 400);
      const parsed = await parseImport(
        Buffer.from(await file.arrayBuffer()),
        file.name,
        String(data.get("source") || file.name).slice(0, 160),
      );
      await save(
        "history",
        "planning",
        parsed.map((r) => [r.date, r]),
      );
      return reply({ count: parsed.length });
    }
    const b = await body.json(),
      mode = b.mode || "demo";
    if (p === "data/sync") {
      if (
        b.id &&
        !["open-meteo", "nasa-power", "open-meteo-archive"].includes(b.id)
      )
        return reply({ error: "Unknown adapter" }, 400);
      return reply(await syncSources(b.id));
    }
    if (
      ![
        "forecast/run",
        "scenarios/simulate",
        "releases/recommend",
        "interventions/simulate",
        "reports/generate",
      ].includes(p)
    )
      return reply({ error: "Unknown endpoint" }, 404);
    if (b.days !== undefined && p !== "forecast/run")
      return reply(
        { error: "Daily horizons are supported on forecast/run" },
        400,
      );
    const o = options(b.options || {}),
      data = await calculate(o, mode, b.days);
    if (p === "interventions/simulate")
      return reply(interventions(data.options, await records(mode)));
    if (p === "forecast/run") {
      const id = new Date().toISOString() + "-" + randomUUID();
      await save("forecast", mode, [[id, { id, ...data }]]);
    }
    if (p === "reports/generate") {
      const report = {
        generated: new Date().toISOString(),
        ...data,
        interventions: interventions(data.options, await records(mode)),
        sources: [profile.register, profile.gaugeSource],
      };
      await save("report", mode, [[report.generated, report]]);
      return reply(report);
    }
    return reply(data);
  } catch (e) {
    if (e instanceof HostedDatabaseError)
      return reply({ error: "Hosted database unavailable" }, 503);
    return reply(
      {
        error:
          e instanceof Error &&
          !/sqlite|query|ENOENT|TypeError/i.test(e.message)
            ? e.message.slice(0, 200)
            : "Request could not be processed",
      },
      400,
    );
  }
}
