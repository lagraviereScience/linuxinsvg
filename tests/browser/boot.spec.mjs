// Boots the standalone SVG from a file:// URL with networking disabled and
// checks that a real Debian userspace on the expected kernel answers.
import { test, expect } from "@playwright/test";
import { SVG_FILE, watch, waitForShell, run } from "./vm.mjs";

test("the SVG boots Debian and runs commands from the keyboard", async ({ page }, info) => {
  const log = watch(page);
  const t0 = Date.now();
  await page.goto(SVG_FILE + "#net=off");
  const timings = await waitForShell(page);
  const wall = (Date.now() - t0) / 1000;
  await page.locator("#screen").click();

  const results = {};
  for (const cmd of ["uname -a", "cat /etc/os-release", "ls -la", "pwd", "ps", "df -h"]) {
    results[cmd] = await run(page, cmd);
  }
  expect(results["uname -a"]).toMatch(/^Linux linuxsvg 6\.8\.12 .* i686 GNU\/Linux$/m);
  expect(results["cat /etc/os-release"]).toContain('PRETTY_NAME="Debian GNU/Linux 13 (trixie)"');
  expect(results["cat /etc/os-release"]).toContain("DEBIAN_VERSION_FULL=13.8");
  expect(results["pwd"].trim()).toBe("/root");
  expect(results["ls -la"]).toContain(".bashrc");
  expect(results["ps"]).toMatch(/PID TTY\s+TIME CMD/);
  expect(results["df -h"]).toMatch(/host9p/);

  // Keyboard details: Ctrl+C interrupts, arrow-up recalls history.
  await page.keyboard.type("sleep 30");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1500);
  await page.keyboard.press("Control+C");
  expect(await run(page, "echo status=$?")).toContain("status=130");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  // The recalled line is "echo status=$?" from history.

  const memory = await page.evaluate(() => (performance.memory ? performance.memory.usedJSHeapSize : null));
  const stats = await page.evaluate(() => ({ storage: window.linuxsvg.storage.stats, integrity: window.linuxsvg.integrity }));
  // Anything but the SVG itself, data: and blob: URLs (and the favicon a
  // browser may request by itself) would be an external boot dependency.
  const self = new URL(SVG_FILE).href.split("#")[0];
  const external = log.requests.filter(u => !u.startsWith("file:") && !u.startsWith("data:") && !u.startsWith("blob:") &&
    u.split("#")[0] !== self && !u.endsWith("/favicon.ico"));
  info.attachments.push({ name: "results", contentType: "application/json",
    body: Buffer.from(JSON.stringify({ wall, timings, results, memory, stats, external, errors: log.errors }, null, 2)) });
  console.log(JSON.stringify({ browser: info.project.name, wallSeconds: wall, timings, memory, stats, external, errors: log.errors }));
  expect(stats.integrity).toBe("verified");
  expect(external).toEqual([]);
  expect(log.errors).toEqual([]);
});

test("the VM restarts from the Restart button", async ({ page }) => {
  await page.goto(SVG_FILE + "#net=off");
  await waitForShell(page);
  await page.locator("#screen").click();
  await run(page, "touch /root/marker");
  page.once("dialog", d => d.accept());
  await page.locator("#btn-restart").click();
  await page.waitForFunction(() => !window.linuxsvg.timings.shell, null, { timeout: 30000 });
  await waitForShell(page);
  await page.locator("#screen").click();
  expect(await run(page, "ls /root/marker 2>&1 || true")).toContain("No such file");
});
