// End-to-end tests of the relay against a local TCP echo server.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import http from "node:http";
import WebSocket from "ws";
import { createRelay } from "../src/server.js";
import { createPolicy } from "../src/netpolicy.js";
import * as W from "../src/wisp.js";

let relay, url, echo, echoPort, upstream, upstreamUrl;

const baseConfig = {
  port: 0, host: "127.0.0.1", allowedOrigins: ["null", "https://linuxsvg.lagraviere.science"],
  trustedProxies: [], allowedPorts: [80, 443], blockedCidrs: [], selfHostnames: [], maxSessions: 10, maxSessionsPerIp: 2,
  maxStreamsPerSession: 4, connectsPerMinutePerIp: 50, dnsQueriesPerMinutePerIp: 5,
  sessionBytesLimit: 1 << 20, sessionBytesPerSecond: 1 << 20, connectTimeoutMs: 2000,
  streamIdleMs: 5000, sessionIdleMs: 10000, sessionMaxMs: 60000, streamBuffer: 8,
  maxFrameBytes: 65536, dohUpstream: "", logLevel: "error",
};

before(async () => {
  echo = net.createServer(s => s.pipe(s));
  await new Promise(r => echo.listen(0, "127.0.0.1", r));
  echoPort = echo.address().port;
  upstream = http.createServer((req, res) => {
    const parts = [];
    req.on("data", c => parts.push(c));
    req.on("end", () => {
      const q = Buffer.concat(parts);
      q[2] |= 0x80; // turn the query into a "response"
      res.writeHead(200, { "content-type": "application/dns-message" }).end(q);
    });
  });
  await new Promise(r => upstream.listen(0, "127.0.0.1", r));
  upstreamUrl = `http://127.0.0.1:${upstream.address().port}/dns-query`;

  // The real policy, except that the local echo server counts as public.
  const real = createPolicy({ allowedPorts: [80, 443, echoPort] });
  const policy = {
    ...real,
    portAllowed: real.portAllowed,
    resolve: async host => host === "echo.test" ? "127.0.0.1" : real.resolve(host),
  };
  relay = createRelay({ ...baseConfig, dohUpstream: upstreamUrl }, { policy });
  const addr = await relay.listen(0, "127.0.0.1");
  url = `ws://127.0.0.1:${addr.port}/wisp/`;
});

after(async () => {
  await relay.close();
  echo.close();
  upstream.close();
});

function open(origin = "null") {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { origin: origin ?? undefined });
    const frames = [];
    const waiters = [];
    ws.on("message", d => {
      const f = W.parseFrame(Buffer.from(d));
      frames.push(f);
      for (const w of [...waiters]) if (w.match(f)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(f); }
    });
    ws.next = match => {
      const i = frames.findIndex(match);
      if (i >= 0) return Promise.resolve(frames.splice(i, 1)[0]);
      return new Promise(res => waiters.push({ match, resolve: res }));
    };
    ws.once("open", () => resolve(ws));
    ws.once("unexpected-response", (_req, res) => reject(Object.assign(new Error("rejected"), { status: res.statusCode })));
    ws.once("error", reject);
  });
}

test("a session gets initial credit and disallowed ports are refused", async () => {
  const ws = await open();
  const credit = await ws.next(f => f.type === W.CONTINUE && f.streamId === 0);
  assert.equal(credit.buffer, 8);
  ws.send(W.connectFrame(1, 22, "echo.test"));
  // Port 22 is not allowed: the stream is refused.
  const refused = await ws.next(f => f.type === W.CLOSE && f.streamId === 1);
  assert.equal(refused.reason, W.REASON.blocked);
  ws.close();
});

test("TCP data flows both ways through an allowed stream", async () => {
  const ws = await open();
  const echoPortFrame = (() => {
    const f = W.connectFrame(2, 80, "echo.test");
    f.writeUInt16LE(echo.address().port, 6);
    return f;
  })();
  ws.send(echoPortFrame);
  ws.send(W.dataFrame(2, Buffer.from("hello relay")));
  const data = await ws.next(f => f.type === W.DATA && f.streamId === 2);
  assert.equal(data.data.toString(), "hello relay");
  ws.send(W.closeFrame(2, W.REASON.voluntary));
  ws.close();
});

test("private destinations are refused even on allowed ports", async () => {
  const ws = await open();
  ws.send(W.connectFrame(3, 443, "192.168.1.1"));
  ws.send(W.connectFrame(4, 80, "127.0.0.1"));
  assert.equal((await ws.next(f => f.type === W.CLOSE && f.streamId === 3)).reason, W.REASON.blocked);
  assert.equal((await ws.next(f => f.type === W.CLOSE && f.streamId === 4)).reason, W.REASON.blocked);
  ws.close();
});

test("UDP streams are refused", async () => {
  const ws = await open();
  ws.send(W.connectFrame(5, 443, "1.1.1.1", 0x02));
  assert.equal((await ws.next(f => f.type === W.CLOSE && f.streamId === 5)).reason, W.REASON.blocked);
  ws.close();
});

test("foreign origins are rejected", async () => {
  await assert.rejects(open("https://evil.example"), e => e.status === 403);
  await assert.rejects(open(null), e => e.status === 403);
});

test("sessions per client address are limited", async () => {
  await new Promise(r => setTimeout(r, 100)); // let earlier sessions close
  const a = await open();
  const b = await open();
  await assert.rejects(open(), e => e.status === 429);
  a.close();
  b.close();
});

test("DoH forwards valid queries and rejects malformed ones", async () => {
  const base = url.replace("ws://", "http://").replace("/wisp/", "");
  // A query for example.com A.
  const q = Buffer.from("abcd01000001000000000000076578616d706c6503636f6d0000010001", "hex");
  let r = await fetch(base + "/dns-query", { method: "POST", headers: { "content-type": "application/dns-message" }, body: q });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  const answer = Buffer.from(await r.arrayBuffer());
  assert.equal(answer[2] & 0x80, 0x80);
  r = await fetch(base + "/dns-query", { method: "POST", headers: { "content-type": "application/dns-message" }, body: Buffer.from("xx") });
  assert.equal(r.status, 400);
  r = await fetch(base + "/dns-query?dns=" + q.toString("base64url"));
  assert.equal(r.status, 200);
});

test("DoH is rate limited per client", async () => {
  const base = url.replace("ws://", "http://").replace("/wisp/", "");
  let limited = false;
  for (let i = 0; i < 10 && !limited; i++) {
    const r = await fetch(base + "/dns-query", { method: "OPTIONS" });
    const g = await fetch(base + "/dns-query?dns=AAAA");
    limited = g.status === 429;
    await r.arrayBuffer(); await g.arrayBuffer();
  }
  assert.equal(limited, true);
});

test("health endpoint reports aggregate counters only", async () => {
  const base = url.replace("ws://", "http://").replace("/wisp/", "");
  const body = await (await fetch(base + "/healthz")).json();
  assert.equal(body.status, "ok");
  assert.equal(typeof body.sessions_total, "number");
});
