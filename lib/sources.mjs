import { needsHostedStorage, supabase, rpc } from "./supabase.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
export { parseImport } from "./reservoir-import.mjs";
const sources = [
  [
    "open-meteo",
    "Open-Meteo",
    "https://open-meteo.com/en/docs",
    "Current weather and seven-day outlook",
    "https://api.open-meteo.com/v1/forecast",
  ],
  [
    "open-meteo-archive",
    "Open-Meteo historical",
    "https://open-meteo.com/en/docs/historical-weather-api",
    "Historical weather reanalysis",
    "https://archive-api.open-meteo.com/v1/archive",
  ],
  [
    "nasa-power",
    "NASA POWER",
    "https://power.larc.nasa.gov/docs/services/api/temporal/daily/",
    "Daily precipitation, temperature and radiation",
    "https://power.larc.nasa.gov/api/temporal/daily/point",
  ],
  [
    "kwris",
    "Karnataka WRIS",
    "https://kwris.aciwrm.org/",
    "Reservoir observations",
  ],
  [
    "india-wris",
    "India WRIS",
    "https://indiawris.gov.in/",
    "River discharge and storage",
  ],
  [
    "cwc",
    "Central Water Commission",
    "https://cwc.gov.in/",
    "Storage bulletins and dam characteristics",
  ],
  [
    "imd",
    "India Meteorological Department",
    "https://mausam.imd.gov.in/",
    "Weather and seasonal outlooks",
  ],
  [
    "ogd",
    "Open Government Data",
    "https://data.gov.in/",
    "Water and agriculture datasets",
  ],
  [
    "bhuvan",
    "ISRO Bhuvan",
    "https://bhuvan.nrsc.gov.in/",
    "Satellite water spread",
  ],
  [
    "census",
    "Census of India",
    "https://censusindia.gov.in/",
    "Population tables",
  ],
  [
    "cwma",
    "Cauvery Water Management Authority",
    "https://cdnbbsr.s3waas.gov.in/s3a70dc40477bc2adceef4d2c90f47eb82/uploads/2023/02/2024121933045602.pdf",
    "Authorised directions",
  ],
  ["demo", "AquaForecast", "/historical", "Seeded reservoir history"],
];
let db;
function store() {
  if (!db) {
    mkdirSync(".runtime", { recursive: true });
    db = new DatabaseSync(
      process.env.AQUA_SOURCES_DB || ".runtime/sources.sqlite",
    );
    db.exec(
      "PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS source_state(id TEXT PRIMARY KEY,payload TEXT); CREATE TABLE IF NOT EXISTS ingestion_jobs(id INTEGER PRIMARY KEY,source TEXT,time TEXT,status TEXT,error TEXT)",
    );
  }
  return db;
}
function state(id) {
  const raw = store()
    .prepare("SELECT payload FROM source_state WHERE id=?")
    .get(id);
  return raw ? JSON.parse(raw.payload) : {};
}
const ttl = (id) => (id === "open-meteo" ? 7200000 : 86400000);
async function sourceStates() {
  if (!needsHostedStorage())
    return Object.fromEntries(sources.map(([id]) => [id, state(id)]));
  const rows = await (
    await supabase("aqua_source_cache?select=id,payload")
  ).json();
  return Object.fromEntries(rows.map((r) => [r.id, r.payload]));
}
export async function getSources() {
  return registry(await sourceStates());
}
function registry(states) {
  return sources.map(([id, name, url, dataset, endpoint]) => {
    const s = states[id] || {},
      stale = s.lastSuccess && Date.now() - Date.parse(s.lastSuccess) > ttl(id);
    return {
      id,
      name,
      url,
      dataset,
      endpoint: endpoint || null,
      auth: endpoint
        ? "No API key"
        : id === "ogd"
          ? "Publisher key for enabled APIs"
          : "Publisher download conditions",
      resolution: endpoint ? "Daily" : "Publisher-specific",
      provenance:
        id === "demo"
          ? "Synthetic demonstration"
          : endpoint
            ? "Meteorological model"
            : "Official publication",
      status: stale
        ? "Stale cached data"
        : s.status ||
          (endpoint
            ? "Available but not configured"
            : id === "demo"
              ? "Synthetic demonstration data"
              : "Manual import required"),
      lastSuccess: s.lastSuccess || null,
      lastAttempt: s.lastAttempt || null,
      dateRange: s.records?.length
        ? [s.records[0].date, s.records.at(-1).date]
        : null,
      freshness: stale
        ? "Expired"
        : s.lastSuccess
          ? "Within retrieval interval"
          : "No cached retrieval",
      error: s.error || null,
    };
  });
}
export async function getWeather(id = "open-meteo") {
  const states = await sourceStates();
  const s = states[id] || {};
  return {
    source: id,
    retrievedAt: s.lastSuccess || null,
    url: s.url || null,
    status: registry(states).find((r) => r.id === id)?.status,
    records: s.records || [],
    current: s.current || null,
  };
}
const dateAt = (days) =>
  new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
function endpoint(id, base) {
  const url = new URL(base);
  const q = { latitude: "12.42444", longitude: "76.57194" };
  if (id === "nasa-power")
    Object.assign(q, {
      format: "JSON",
      community: "AG",
      parameters: "PRECTOTCORR,T2M,ALLSKY_SFC_SW_DWN",
      start: dateAt(42).replaceAll("-", ""),
      end: dateAt(12).replaceAll("-", ""),
    });
  else {
    Object.assign(q, {
      daily: "temperature_2m_mean,precipitation_sum,et0_fao_evapotranspiration",
      timezone: "Asia/Kolkata",
    });
    if (id === "open-meteo")
      Object.assign(q, {
        forecast_days: "7",
        current: "temperature_2m,precipitation",
      });
    else Object.assign(q, { start_date: dateAt(42), end_date: dateAt(12) });
  }
  url.search = new URLSearchParams(q);
  return url;
}
function validDate(s) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    new Date(s + "T00:00Z").toISOString().slice(0, 10) === s
  );
}
export function normaliseWeather(id, j) {
  let rows;
  if (id === "nasa-power") {
    const p = j.properties?.parameter;
    if (
      j.parameters?.PRECTOTCORR?.units !== "mm/day" ||
      j.parameters?.T2M?.units !== "C" ||
      j.parameters?.ALLSKY_SFC_SW_DWN?.units !== "MJ/m^2/day"
    )
      throw Error("Invalid NASA units");
    if (!p?.PRECTOTCORR || !p?.T2M || !p?.ALLSKY_SFC_SW_DWN)
      throw Error("Invalid NASA parameters");
    rows = Object.entries(p.PRECTOTCORR).map(([key, precipitationMm]) => ({
      date: key.slice(0, 4) + "-" + key.slice(4, 6) + "-" + key.slice(6, 8),
      precipitationMm,
      temperatureC: p.T2M[key],
      solarRadiation: p.ALLSKY_SFC_SW_DWN[key],
      radiationUnit: j.parameters?.ALLSKY_SFC_SW_DWN?.units,
    }));
  } else {
    const u = j.daily_units,
      d = j.daily;
    if (
      u?.precipitation_sum !== "mm" ||
      u?.temperature_2m_mean !== "°C" ||
      u?.et0_fao_evapotranspiration !== "mm" ||
      !Array.isArray(d?.time)
    )
      throw Error("Invalid weather units or schema");
    rows = d.time.map((date, i) => ({
      date,
      precipitationMm: d.precipitation_sum[i],
      temperatureC: d.temperature_2m_mean[i],
      referenceETmm: d.et0_fao_evapotranspiration[i],
    }));
  }
  if (
    !rows.length ||
    rows.some(
      (r) =>
        !validDate(r.date) ||
        !Number.isFinite(r.precipitationMm) ||
        r.precipitationMm < 0 ||
        !Number.isFinite(r.temperatureC) ||
        Math.abs(r.temperatureC) > 75 ||
        (id === "nasa-power"
          ? !(
              Number.isFinite(r.solarRadiation) &&
              r.solarRadiation >= 0 &&
              r.radiationUnit
            )
          : !(Number.isFinite(r.referenceETmm) && r.referenceETmm >= 0)),
    ) ||
    new Set(rows.map((r) => r.date)).size !== rows.length
  )
    throw Error("Invalid weather observations");
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
const active = new Map();
async function refresh(src) {
  const [id, , , , base] = src,
    old = (await sourceStates())[id] || {};
  if (Date.parse(old.retryAfter || "") > Date.now()) return getWeather(id);
  if (old.lastSuccess && Date.now() - Date.parse(old.lastSuccess) < ttl(id))
    return getWeather(id);
  const url = endpoint(id, base),
    now = new Date().toISOString(),
    next = { ...old, lastAttempt: now };
  try {
    let response;
    for (let i = 0; i < 3; i++) {
      try {
        response = await fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(6000),
        });
        if (response.ok) break;
        if (response.status === 429) {
          const retry = response.headers.get("retry-after");
          const until =
            retry && /^\d+$/.test(retry)
              ? Date.now() + Number(retry) * 1000
              : Date.parse(retry || "");
          next.retryAfter = new Date(
            Number.isFinite(until) && until > Date.now()
              ? Math.min(until, Date.now() + 7 * 86400000)
              : Date.now() + 3600000,
          ).toISOString();
          throw Error("Rate limit reached; defer synchronisation");
        }
        if (response.status < 500 || i === 2)
          throw Error("Provider HTTP " + response.status);
      } catch (e) {
        if (
          i === 2 ||
          e.message.includes("Rate limit") ||
          e.message.includes("HTTP")
        )
          throw e;
      }
      await delay(250 * 2 ** i);
    }
    const j = await response.json(),
      rows = normaliseWeather(id, j),
      merged = new Map(
        (id === "open-meteo" ? [] : old.records || []).map((r) => [r.date, r]),
      );
    rows.forEach((r) => merged.set(r.date, r));
    Object.assign(next, {
      status: "Connected",
      url: String(url),
      records: [...merged.values()].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
      current: j.current || null,
      lastSuccess: now,
      retryAfter: null,
      error: null,
    });
  } catch (e) {
    next.error = String(e.message).slice(0, 160);
    next.status = old.records
      ? "Stale cached data"
      : /invalid/i.test(next.error)
        ? "Validation failed"
        : "Temporarily unavailable";
  }
  if (needsHostedStorage()) {
    await rpc("aqua_write_source", { source_id: id, entry: next });
  } else {
    store()
      .prepare("INSERT OR REPLACE INTO source_state VALUES(?,?)")
      .run(id, JSON.stringify(next));
    store()
      .prepare(
        "INSERT INTO ingestion_jobs(source,time,status,error) VALUES(?,?,?,?)",
      )
      .run(id, now, next.status, next.error);
  }
  return getWeather(id);
}
export async function syncSources(id) {
  const selected = sources.filter((s) => s[4] && (!id || s[0] === id));
  if (!selected.length) throw Error("Unknown source adapter");
  return Promise.all(
    selected.map((src) => {
      const key = src[0];
      if (!active.has(key))
        active.set(
          key,
          refresh(src).finally(() => active.delete(key)),
        );
      return active.get(key);
    }),
  );
}
