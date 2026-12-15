// Offline boot: run with the container's network disabled
// (PLAYWRIGHT_NETWORK=none). The file is opened with networking left on, as
// a user would; the only network activity must be the relay's WebSocket,
// which fails, while the VM boots from the embedded resources alone.
import { test, expect } from "@playwright/test";
import { SVG_FILE, watch, waitForShell, run } from "./vm.mjs";

test.skip(process.env.OFFLINE !== "1", "set OFFLINE=1 and PLAYWRIGHT_NETWORK=none");

test("linux.svg boots from file:// with no network at all", async ({ page }, info) => {
  const log = watch(page);
  const sockets = [];
  page.on("websocket", ws => sockets.push(ws.url()));
  await page.goto(SVG_FILE);
  const timings = await waitForShell(page);
  await page.locator("#screen").click();
  expect(await run(page, "uname -r")).toContain("6.8.12");
  expect(await run(page, "cat /etc/debian_version")).toContain("13.8");
  expect(await run(page, "df -h / | tail -1")).toContain("host9p");
  const net = await run(page, "getent ahostsv4 deb.debian.org >/dev/null 2>&1 && echo dns-ok || echo dns-failed", 120000);
  expect(net).toContain("dns-failed");
  await page.waitForFunction(() => ["unreachable", "connecting"].includes(window.linuxsvg.network.status), null, { timeout: 30000 });
  const status = await page.evaluate(() => window.linuxsvg.network.status);
  const http = log.requests.filter(u => /^https?:/.test(u) && !u.endsWith("/favicon.ico"));
  console.log(JSON.stringify({ browser: info.project.name, timings, status, sockets, http }));
  // Only the DoH lookups the guest itself triggered may appear.
  expect(http.every(u => u.startsWith("https://linuxsvg.lagraviere.science/dns-query"))).toBe(true);
  expect(sockets.every(u => u.startsWith("wss://linuxsvg.lagraviere.science/wisp/"))).toBe(true);
});
