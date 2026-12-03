const loopback = ["localhost", "127.0.0.1", "[::1]"];
export function localDevelopment(req) {
  if (process.env.NODE_ENV === "production") return false;
  const url = new URL(req.url),
    host = req.headers.get("host") || url.host;
  if (
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
    !loopback.includes(url.hostname)
  )
    return false;
  const actual = new URL(url.protocol + "//" + host);
  if (actual.port !== url.port || req.headers.has("forwarded")) return false;
  const origin = req.headers.get("origin");
  if (origin && origin !== actual.origin) return false;
  const ip = req.headers.get("x-forwarded-for");
  return !ip || ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip);
}
