import { localDevelopment } from "./local-access.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
let db;
function local() {
  if (!db) {
    mkdirSync(".runtime", { recursive: true });
    db = new DatabaseSync(
      process.env.AQUA_PLANNING_DB || ".runtime/planning.db",
    );
    db.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS planning_entries(kind TEXT, mode TEXT, id TEXT, payload TEXT NOT NULL, PRIMARY KEY(kind,mode,id))",
    );
  }
  return db;
}
function hosted() {
  return process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY;
}
async function remote(query, init = {}) {
  const res = await fetch(
    new URL("/rest/v1/planning_entries" + query, process.env.SUPABASE_URL),
    {
      ...init,
      headers: {
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    },
  );
  if (!res.ok) throw Error("Planning database unavailable");
  return res;
}
export async function list(kind, mode) {
  if (hosted()) {
    const result = [];
    for (let offset = 0; ; offset += 500) {
      const page = await (
        await remote(
          "?select=payload&kind=eq." +
            encodeURIComponent(kind) +
            "&mode=eq." +
            encodeURIComponent(mode) +
            "&order=id.asc&limit=500&offset=" +
            offset,
        )
      ).json();
      result.push(...page.map((x) => x.payload));
      if (page.length < 500) return result;
    }
  }
  return local()
    .prepare(
      "SELECT payload FROM planning_entries WHERE kind=? AND mode=? ORDER BY id",
    )
    .all(kind, mode)
    .map((x) => JSON.parse(x.payload));
}
export async function save(kind, mode, entries) {
  if (hosted()) {
    await remote("?on_conflict=kind,mode,id", {
      method: "POST",
      body: JSON.stringify(
        entries.map(([id, payload]) => ({ kind, mode, id, payload })),
      ),
    });
    return;
  }
  const d = local();
  d.exec("BEGIN IMMEDIATE");
  try {
    const q = d.prepare(
      "INSERT OR REPLACE INTO planning_entries VALUES(?,?,?,?)",
    );
    for (const [id, p] of entries) q.run(kind, mode, id, JSON.stringify(p));
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
export function allowed(req, cron = false) {
  if (!process.env.OPERATOR_TOKEN && localDevelopment(req)) return true;
  const token = Buffer.from(
    (req.headers.get("authorization") || "").replace(/^Bearer /, ""),
  );
  return [process.env.OPERATOR_TOKEN, cron && process.env.CRON_SECRET].some(
    (s) =>
      s &&
      Buffer.byteLength(s) === token.length &&
      timingSafeEqual(Buffer.from(s), token),
  );
}
