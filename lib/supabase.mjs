// Never import this module from a client component.
export class HostedDatabaseError extends Error {
  status = 503;
}

export function needsHostedStorage() {
  return process.env.VERCEL === "1" || process.env.AQUA_HOSTED_STORAGE === "1";
}

export async function supabase(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origin = process.env.SUPABASE_URL;
  if (!key || !origin)
    throw new HostedDatabaseError("Hosted database configuration is incomplete");
  const url = new URL("/rest/v1/" + path, origin);
  if (url.protocol !== "https:")
    throw new HostedDatabaseError("Hosted storage requires HTTPS");
  const res = await fetch(url, {
    ...init,
    headers: {
      apikey: key,
      ...(key.startsWith("sb_secret_")
        ? {}
        : { Authorization: "Bearer " + key }),
      "Content-Type": "application/json",
      ...init.headers,
    },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  }).catch(() => {
    throw new HostedDatabaseError("Hosted database could not be reached");
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    if (["PT400", "PT404", "PT409", "PT422"].includes(detail.code)) {
      const error = new Error(detail.message);
      error.status = Number(detail.code.slice(2));
      throw error;
    }
    throw new HostedDatabaseError("Hosted database unavailable (HTTP " + res.status + ")");
  }
  return res;
}

export async function rpc(name, params) {
  const res = await supabase("rpc/" + name, {
    method: "POST",
    body: JSON.stringify(params),
  });
  const body = await res.text();
  return body ? JSON.parse(body) : null;
}
