// One WISP session: a WebSocket carrying many TCP streams.
import net from "node:net";
import * as W from "./wisp.js";
import { log } from "./log.js";

export class Session {
  constructor({ ws, client, tag, config, policy, connectLimiter, onClose }) {
    this.ws = ws;
    this.client = client;
    this.tag = tag;
    this.config = config;
    this.policy = policy;
    this.connectLimiter = connectLimiter;
    this.onClose = onClose;
    this.streams = new Map();
    this.started = Date.now();
    this.lastActivity = Date.now();
    this.bytesUp = 0;
    this.bytesDown = 0;
    this.streamCount = 0;
    this.denied = {};
    this.closed = false;
    // Download throttle: a token bucket in bytes, refilled every 100 ms.
    this.downTokens = config.sessionBytesPerSecond;
    this.timer = setInterval(() => this.tick(), 100);

    ws.on("message", (data, isBinary) => this.onMessage(data, isBinary));
    ws.on("close", () => this.close("client closed"));
    ws.on("error", () => this.close("socket error"));
    // Initial flow-control credit for new streams (stream id 0).
    this.send(W.continueFrame(0, config.streamBuffer));
  }

  send(frame) {
    if (this.ws.readyState === 1) this.ws.send(frame);
  }

  deny(reason) {
    this.denied[reason] = (this.denied[reason] || 0) + 1;
  }

  tick() {
    const now = Date.now();
    const cfg = this.config;
    this.downTokens = Math.min(cfg.sessionBytesPerSecond,
      this.downTokens + cfg.sessionBytesPerSecond / 10);
    const congested = this.ws.bufferedAmount > 4 * 1024 * 1024;
    for (const s of this.streams.values()) {
      if (s.socket && s.paused && this.downTokens > 0 && !congested) {
        s.paused = false;
        s.socket.resume();
      }
      if (now - s.lastActivity > cfg.streamIdleMs) this.closeStream(s.id, W.REASON.tcpTimeout, true);
    }
    if (now - this.lastActivity > cfg.sessionIdleMs) this.close("idle");
    else if (now - this.started > cfg.sessionMaxMs) this.close("max duration");
    else if (this.bytesUp + this.bytesDown > cfg.sessionBytesLimit) this.close("byte limit");
  }

  onMessage(data, isBinary) {
    if (!isBinary || data.length > this.config.maxFrameBytes + 5) {
      this.close("protocol violation");
      return;
    }
    this.lastActivity = Date.now();
    let frame;
    try {
      frame = W.parseFrame(data);
    } catch {
      this.close("protocol violation");
      return;
    }
    switch (frame.type) {
      case W.CONNECT: return this.onConnect(frame);
      case W.DATA: return this.onData(frame);
      case W.CLOSE: return this.closeStream(frame.streamId, W.REASON.voluntary, false);
      default: return undefined; // CONTINUE from a client is meaningless in v1
    }
  }

  async onConnect({ streamId, streamType, port, host }) {
    if (streamId === 0 || this.streams.has(streamId)) return this.close("protocol violation");
    const refuse = (reason, code) => {
      this.deny(reason);
      log("info", "stream_denied", { client: this.tag, reason, port });
      this.send(W.closeFrame(streamId, code));
    };
    if (streamType !== W.STREAM_TCP) return refuse("udp", W.REASON.blocked);
    if (this.streams.size >= this.config.maxStreamsPerSession) return refuse("too_many_streams", W.REASON.throttled);
    if (!this.connectLimiter.take(this.client)) return refuse("rate_limited", W.REASON.throttled);
    if (!this.policy.portAllowed(port)) return refuse("port", W.REASON.blocked);

    const stream = { id: streamId, socket: null, sent: 0, paused: false, lastActivity: Date.now(), queue: [] };
    this.streams.set(streamId, stream);
    let address;
    try {
      address = await this.policy.resolve(host);
    } catch (e) {
      this.streams.delete(streamId);
      return refuse(e.reason || "invalid", e.reason === "blocked" ? W.REASON.blocked : W.REASON.unreachable);
    }
    if (this.closed || !this.streams.has(streamId)) return undefined;

    this.streamCount++;
    const socket = net.connect({ host: address, port, timeout: this.config.connectTimeoutMs });
    stream.socket = socket;
    socket.setNoDelay(true);
    socket.once("connect", () => {
      socket.setTimeout(0);
      for (const chunk of stream.queue) socket.write(chunk);
      stream.queue = [];
    });
    socket.on("timeout", () => this.closeStream(streamId, W.REASON.timeout, true));
    socket.on("data", chunk => {
      stream.lastActivity = this.lastActivity = Date.now();
      this.bytesDown += chunk.length;
      this.downTokens -= chunk.length;
      this.send(W.dataFrame(streamId, chunk));
      if (this.downTokens <= 0 || this.ws.bufferedAmount > 4 * 1024 * 1024) {
        stream.paused = true;
        socket.pause();
      }
    });
    socket.on("error", err => {
      const code = err.code === "ECONNREFUSED" ? W.REASON.refused
        : err.code === "ETIMEDOUT" ? W.REASON.timeout : W.REASON.networkError;
      this.closeStream(streamId, code, true);
    });
    socket.on("close", () => this.closeStream(streamId, W.REASON.voluntary, true));
    return undefined;
  }

  onData({ streamId, data }) {
    const s = this.streams.get(streamId);
    if (!s) return;
    s.lastActivity = Date.now();
    this.bytesUp += data.length;
    const chunk = Buffer.from(data);
    if (!s.socket || s.socket.connecting) s.queue.push(chunk);
    else s.socket.write(chunk);
    // Grant more send credit once half of the buffer has been used.
    s.sent++;
    if (s.sent >= this.config.streamBuffer / 2) {
      s.sent = 0;
      const grant = () => this.streams.has(streamId) && this.send(W.continueFrame(streamId, this.config.streamBuffer));
      if (s.socket && s.socket.writableNeedDrain) s.socket.once("drain", grant);
      else grant();
    }
  }

  closeStream(streamId, reason, notify) {
    const s = this.streams.get(streamId);
    if (!s) return;
    this.streams.delete(streamId);
    if (s.socket) s.socket.destroy();
    if (notify) this.send(W.closeFrame(streamId, reason));
  }

  close(why) {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    for (const id of [...this.streams.keys()]) this.closeStream(id, W.REASON.unspecified, false);
    try { this.ws.close(1000, why === "client closed" ? undefined : why.slice(0, 100)); } catch { /* already closed */ }
    log("info", "session_closed", {
      client: this.tag, why, seconds: Math.round((Date.now() - this.started) / 1000),
      streams: this.streamCount, bytes_up: this.bytesUp, bytes_down: this.bytesDown, denied: this.denied,
    });
    this.onClose(this);
  }
}
