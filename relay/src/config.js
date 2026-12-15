// Relay configuration, read once from the environment. Every limit has a
// conservative default so the relay is safe to expose without tuning.
const int = (name, fallback) => {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a non-negative number`);
  return n;
};
const list = (name, fallback) => (process.env[name] ?? fallback)
  .split(",").map(s => s.trim()).filter(Boolean);

export function loadConfig() {
  return {
    port: int("PORT", 8080),
    host: process.env.HOST || "0.0.0.0",
    // Browsers send the page origin; file:// documents send "null".
    allowedOrigins: list("ALLOWED_ORIGINS", "https://linuxsvg.lagraviere.science,null"),
    // Proxies whose X-Forwarded-For header is trusted (Traefik).
    trustedProxies: list("TRUSTED_PROXIES", ""),
    allowedPorts: list("ALLOWED_PORTS", "80,443").map(Number),
    // Extra destinations to refuse besides non-public ranges, e.g. the
    // host's own public address (prevents hair-pinning into local services).
    blockedCidrs: list("BLOCKED_CIDRS", ""),
    // Host names of this deployment. Their current addresses are refused
    // too, re-resolved every few minutes, so a dynamic public IP is covered.
    selfHostnames: list("SELF_HOSTNAMES", "linuxsvg.lagraviere.science"),
    maxSessions: int("MAX_SESSIONS", 200),
    maxSessionsPerIp: int("MAX_SESSIONS_PER_IP", 3),
    maxStreamsPerSession: int("MAX_STREAMS_PER_SESSION", 48),
    connectsPerMinutePerIp: int("CONNECTS_PER_MINUTE_PER_IP", 300),
    dnsQueriesPerMinutePerIp: int("DNS_QUERIES_PER_MINUTE_PER_IP", 600),
    sessionBytesLimit: int("SESSION_BYTES_LIMIT", 1024 * 1024 * 1024),
    sessionBytesPerSecond: int("SESSION_BYTES_PER_SECOND", 4 * 1024 * 1024),
    connectTimeoutMs: int("CONNECT_TIMEOUT_MS", 15000),
    streamIdleMs: int("STREAM_IDLE_MS", 120000),
    sessionIdleMs: int("SESSION_IDLE_MS", 15 * 60000),
    sessionMaxMs: int("SESSION_MAX_MS", 4 * 3600000),
    streamBuffer: int("STREAM_BUFFER", 128),
    maxFrameBytes: int("MAX_FRAME_BYTES", 128 * 1024),
    dohUpstream: process.env.DOH_UPSTREAM || "https://cloudflare-dns.com/dns-query",
    logLevel: process.env.LOG_LEVEL || "info",
  };
}
