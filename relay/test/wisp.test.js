import { test } from "node:test";
import assert from "node:assert/strict";
import * as W from "../src/wisp.js";

test("CONNECT frames round-trip", () => {
  const f = W.parseFrame(W.connectFrame(7, 443, "deb.debian.org"));
  assert.deepEqual(f, { type: W.CONNECT, streamId: 7, streamType: W.STREAM_TCP, port: 443, host: "deb.debian.org" });
});

test("DATA, CONTINUE and CLOSE frames round-trip", () => {
  assert.deepEqual(W.parseFrame(W.dataFrame(3, Buffer.from("hi"))).data, Buffer.from("hi"));
  assert.equal(W.parseFrame(W.continueFrame(0, 128)).buffer, 128);
  assert.equal(W.parseFrame(W.closeFrame(9, W.REASON.blocked)).reason, 0x48);
});

test("short frames are rejected", () => {
  assert.throws(() => W.parseFrame(Buffer.from([1, 0, 0])));
  assert.throws(() => W.parseFrame(Buffer.from([1, 1, 0, 0, 0, 1])));
});
