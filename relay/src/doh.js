// DNS-over-HTTPS endpoint (RFC 8484) for v86's virtual DNS server. Queries
// are validated, rate limited and forwarded to one upstream resolver.
const MAX_QUERY = 512;

function b64urlDecode(s) {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

// Minimal sanity check of a DNS query message: header, one question,
// QR bit clear, standard query opcode.
export function isValidQuery(buf) {
  if (!buf || buf.length < 17 || buf.length > MAX_QUERY) return false;
  const flags = buf.readUInt16BE(2);
  const qd = buf.readUInt16BE(4);
  return (flags & 0x8000) === 0 && ((flags >> 11) & 0xf) === 0 && qd === 1;
}

export async function handleDoh(req, res, { upstream, readBody }) {
  let query;
  if (req.method === "GET") {
    const param = new URL(req.url, "http://x").searchParams.get("dns");
    query = param ? b64urlDecode(param) : null;
  } else if (req.method === "POST") {
    if ((req.headers["content-type"] || "") !== "application/dns-message") {
      res.writeHead(415).end();
      return;
    }
    query = await readBody(req, MAX_QUERY);
  } else {
    res.writeHead(405, { Allow: "GET, POST, OPTIONS" }).end();
    return;
  }
  if (!isValidQuery(query)) {
    res.writeHead(400).end();
    return;
  }
  try {
    const r = await fetch(upstream, {
      method: "POST",
      headers: { "content-type": "application/dns-message", accept: "application/dns-message" },
      body: query,
      signal: AbortSignal.timeout(5000),
    });
    const answer = Buffer.from(await r.arrayBuffer());
    if (!r.ok || answer.length > 65535) throw new Error("upstream " + r.status);
    res.writeHead(200, {
      "content-type": "application/dns-message",
      "cache-control": "no-store",
      "content-length": answer.length,
    }).end(answer);
  } catch {
    res.writeHead(502).end();
  }
}
