import { test } from "node:test";
import assert from "node:assert/strict";
import { createPolicy } from "../src/netpolicy.js";

const policy = createPolicy({ allowedPorts: [80, 443], blockedCidrs: ["203.0.114.7/32"] });

test("public IPv4 addresses are allowed", () => {
  for (const ip of ["1.1.1.1", "151.101.2.132", "92.90.191.165"]) assert.equal(policy.isPublicV4(ip), true, ip);
});

test("private, loopback, link-local, CGNAT, multicast and reserved ranges are refused", () => {
  for (const ip of ["10.1.2.3", "127.0.0.1", "172.16.4.2", "172.31.255.255", "192.168.1.42",
    "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1"]) {
    assert.equal(policy.isPublicV4(ip), false, ip);
  }
});

test("extra blocked CIDRs are refused", () => {
  assert.equal(policy.isPublicV4("203.0.114.7"), false);
  assert.equal(policy.isPublicV4("203.0.114.8"), true);
});

test("IPv6 destinations are refused", () => {
  assert.equal(policy.isPublicV4("2606:4700::1111"), false);
});

test("only allowed ports pass", () => {
  assert.equal(policy.portAllowed(443), true);
  assert.equal(policy.portAllowed(80), true);
  for (const p of [22, 25, 53, 3306, 8080]) assert.equal(policy.portAllowed(p), false, String(p));
});

test("resolve() refuses names that resolve to private addresses", async () => {
  await assert.rejects(policy.resolve("localhost"), e => e.reason === "blocked");
  await assert.rejects(policy.resolve("10.0.0.1"), e => e.reason === "blocked");
  await assert.rejects(policy.resolve(""), e => e.reason === "invalid");
});

test("resolve() returns literal public addresses unchanged", async () => {
  assert.equal(await policy.resolve("1.1.1.1"), "1.1.1.1");
});

test("addresses of the deployment's own host names are refused", async () => {
  const fake = async name => name === "self.test" ? [{ address: "93.184.215.14" }] : [];
  const p = createPolicy({ allowedPorts: [443], selfHostnames: ["self.test"] }, fake);
  await p.refreshSelf();
  assert.equal(p.isPublicV4("93.184.215.14"), false);
  assert.equal(p.isPublicV4("93.184.215.15"), true);
  await assert.rejects(p.resolve("93.184.215.14"), e => e.reason === "blocked");
  p.close();
});
