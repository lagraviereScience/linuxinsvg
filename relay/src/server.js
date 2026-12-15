// Linux in SVG relay: a restricted WISP v1 server for the VM's TCP traffic
// and a DNS-over-HTTPS endpoint for its DNS queries.
//
//   GET  /healthz         liveness and aggregate counters (no client data)
//   GET  /dns-query       RFC 8484 DoH (GET or POST)
//   WS   /wisp/           WISP v1, origin-checked, rate- and size-limited
import http from "node:http";
import { BlockList, isIPv4 } from "node:net";
import { pathToFileURL } from "node:url";
import { WebSocketServer } from "ws";
import { loadConfig } from "./config.js";
import { createPolicy } from "./netpolicy.js";
import { RateLimiter, Counter } from "./limits.js";
import { Session } from "./session.js";
import { handleDoh } from "./doh.js";
import { log, clientTag, setLevel } from "./log.js";

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on("data", c => {
      size += c.length;
      if (size > limit) {
        req.destroy();
        resolve(null);
      } else parts.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(parts)));
    req.on("error", reject);
  });
}

export function createRelay(config = loadConfig(), overrides = {}) {
  setLevel(config.logLevel);
  const policy = overrides.policy || createPolicy(config);
  const trusted = new BlockList();
  for (const cidr of config.trustedProxies) {
    const [addr, bits = "32"] = cidr.split("/");
    if (isIPv4(addr)) trusted.addSubnet(addr, Number(bits), "ipv4");
  }
  const connectLimiter = new RateLimiter(config.connectsPerMinutePerIp);
  const dnsLimiter = new RateLimiter(config.dnsQueriesPerMinutePerIp);
  const perIp = new Counter();
  const sessions = new Set();
  const stats = { sessions_total: 0, sessions_rejected: 0, dns_queries: 0, dns_rejected: 0 };

  // The client address: the socket peer, or the last X-Forwarded-For hop
  // when the peer is a trusted proxy (Traefik appends the real client).
  const clientOf = req => {
    const peer = (req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (isIPv4(peer) && trusted.check(peer, "ipv4")) {
      const hops = String(req.headers["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean);
      if (hops.length) return hops[hops.length - 1];
    }
    return peer;
  };

  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, accept",
    "access-control-max-age": "86400",
  };

  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, "http://x").pathname;
    res.setHeader("x-content-type-options", "nosniff");
    if (path === "/healthz") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ status: "ok", sessions: sessions.size, ...stats }));
      return;
    }
    if (path === "/dns-query") {
      for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
      if (req.method === "OPTIONS") {
        res.writeHead(204).end();
        return;
      }
      if (!dnsLimiter.take(clientOf(req))) {
        stats.dns_rejected++;
        res.writeHead(429, { "retry-after": "10" }).end();
        return;
      }
      stats.dns_queries++;
      await handleDoh(req, res, { upstream: config.dohUpstream, readBody });
      return;
    }
    res.writeHead(404, { "content-type": "text/plain" }).end("not found\n");
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: config.maxFrameBytes + 5, perMessageDeflate: false });

  server.on("upgrade", (req, socket, head) => {
    const reject = (status, why) => {
      stats.sessions_rejected++;
      log("info", "session_rejected", { client: clientTag(clientOf(req)), why });
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    const path = new URL(req.url, "http://x").pathname;
    if (!path.startsWith("/wisp")) return reject("404 Not Found", "path");
    // "none" in ALLOWED_ORIGINS admits clients that send no Origin header
    // (non-browser test clients). Browsers always send one.
    const origin = req.headers.origin ?? "none";
    if (!config.allowedOrigins.includes(origin)) return reject("403 Forbidden", "origin");
    const client = clientOf(req);
    if (sessions.size >= config.maxSessions) return reject("503 Service Unavailable", "capacity");
    if (perIp.get(client) >= config.maxSessionsPerIp) return reject("429 Too Many Requests", "per_ip");
    wss.handleUpgrade(req, socket, head, ws => {
      perIp.inc(client);
      stats.sessions_total++;
      const tag = clientTag(client);
      const session = new Session({
        ws, client, tag, config, policy, connectLimiter,
        onClose: s => { sessions.delete(s); perIp.dec(client); },
      });
      sessions.add(session);
      log("info", "session_opened", { client: tag, sessions: sessions.size });
    });
    return undefined;
  });

  return {
    server,
    sessions,
    stats,
    listen(port = config.port, host = config.host) {
      return new Promise(resolve => server.listen(port, host, () => resolve(server.address())));
    },
    async close() {
      for (const s of [...sessions]) s.close("shutdown");
      connectLimiter.close();
      if (policy.close) policy.close();
      dnsLimiter.close();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  const relay = createRelay(config);
  const addr = await relay.listen();
  log("info", "listening", { port: addr.port, allowed_ports: config.allowedPorts,
    max_sessions: config.maxSessions, origins: config.allowedOrigins });
  const stop = async signal => {
    log("info", "shutdown", { signal });
    await relay.close();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
