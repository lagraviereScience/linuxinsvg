// Networking through the production relay: DNS, HTTP, HTTPS and APT.
// Needs Internet access; run with SVG_URL=https://linuxsvg.lagraviere.science/linux.svg
import { test, expect } from "@playwright/test";
import { SVG_FILE, watch, waitForShell, run } from "./vm.mjs";

test.skip(!/^https:/.test(SVG_FILE), "networking tests need the deployed site (SVG_URL=https://…)");

test("the VM reaches the Internet through the relay and installs vim with APT", async ({ page }, info) => {
  test.setTimeout(30 * 60 * 1000);
  const log = watch(page);
  await page.goto(SVG_FILE);
  await waitForShell(page);
  await page.waitForFunction(() => window.linuxsvg.network.status === "connected", null, { timeout: 60000 });
  await page.locator("#screen").click();
  const r = {};
  const step = async (name, cmd, timeout) => {
    const t = Date.now();
    r[name] = { output: await run(page, cmd, timeout) };
    r[name].seconds = (Date.now() - t) / 1000;
    return r[name].output;
  };
  expect(await step("address", "ip -4 addr show eth0 | grep inet")).toContain("192.168.86.100/24");
  expect(await step("dns", "getent ahostsv4 deb.debian.org | head -3")).toMatch(/^\d+\.\d+\.\d+\.\d+\s+STREAM/m);
  expect(await step("http", "curl -sS -o /dev/null -w 'http=%{http_code}\\n' http://deb.debian.org/debian/dists/trixie/Release")).toContain("http=200");
  expect(await step("https", "curl -sS -o /dev/null -w 'https=%{http_code} tls=%{ssl_verify_result}\\n' https://www.debian.org/")).toContain("https=200 tls=0");
  // v86 completes the guest's TCP handshake itself, so a port the relay
  // refuses looks like a connection that closes at once: no SSH banner.
  const ssh = await step("blocked-port", "timeout 20 nc github.com 22 </dev/null | head -c 40; echo '[end]'");
  expect(ssh).toContain("[end]");
  expect(ssh).not.toContain("SSH-");
  const update = await step("apt-update", "apt update 2>&1 | tail -3", 900000);
  expect(update).toMatch(/packages can be upgraded|All packages are up to date/);
  expect(await step("apt-install", "DEBIAN_FRONTEND=noninteractive apt install -y vim 2>&1 | tail -2", 1500000)).toMatch(/Processing triggers|Setting up vim/);
  expect(await step("vim", "vim --version | head -1")).toContain("VIM - Vi IMproved 9.1");
  await step("free", "free -m");
  await step("cpu", "grep -m1 -E '^(model name|flags)' /proc/cpuinfo; grep -m1 flags /proc/cpuinfo");
  await step("ping-router", "ping -c1 -W5 192.168.86.1 2>&1 | tail -2");
  await step("ping-internet", "ping -c1 -W5 1.1.1.1 2>&1 | tail -2");
  const summary = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { seconds: v.seconds, output: v.output.slice(-400) }]));
  info.attachments.push({ name: "network-results", contentType: "application/json", body: Buffer.from(JSON.stringify(summary, null, 2)) });
  console.log(JSON.stringify({ browser: info.project.name, summary, errors: log.errors }, null, 1));
  expect(log.errors).toEqual([]);
});
