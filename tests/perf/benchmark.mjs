// Measure boot timings, main-thread blocking, memory and CPU of linux.svg in
// Chromium. Runs inside the Playwright container (scripts/benchmark.sh).
//
// Memory and CPU are read from /proc for the browser's processes, which is
// why this runs in a container where the browser is the only workload.
import { chromium, firefox } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";

const url = process.env.SVG_URL || "file:///work/build/svg/linux.svg#net=off";
const runs = Number(process.env.RUNS || 3);
const engines = { chromium, firefox };
const engineName = process.env.ENGINE || "chromium";
const HZ = 100;

function browserProcs() {
  const out = [];
  for (const pid of readdirSync("/proc").filter(d => /^\d+$/.test(d))) {
    try {
      const cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8");
      if (!/chrom|firefox|headless_shell/i.test(cmd)) continue;
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
      const rss = Number(readFileSync(`/proc/${pid}/statm`, "utf8").split(" ")[1]) * 4096;
      out.push({ pid, cpu: (Number(stat[11]) + Number(stat[12])) / HZ, rss });
    } catch { /* process exited */ }
  }
  return out;
}
const totals = () => browserProcs().reduce((a, p) => ({ cpu: a.cpu + p.cpu, rss: a.rss + p.rss, max: Math.max(a.max, p.rss) }), { cpu: 0, rss: 0, max: 0 });
const mib = n => Math.round(n / 1048576);

const results = [];
for (let i = 0; i < runs; i++) {
  const browser = await engines[engineName].launch();
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.__longTasks = [];
    try {
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.__longTasks.push(e.duration); })
        .observe({ type: "longtask", buffered: true });
    } catch { /* not supported */ }
  });
  const c0 = totals();
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.linuxsvg && window.linuxsvg.timings.shell, null, { timeout: 300000, polling: 200 });
  const wall = (Date.now() - t0) / 1000;
  const c1 = totals();
  const timings = await page.evaluate(() => window.linuxsvg.timings);
  const longTasks = await page.evaluate(() => window.__longTasks);
  // Idle at the prompt for 10 s.
  await page.waitForTimeout(2000);
  const i0 = totals();
  await page.waitForTimeout(10000);
  const i1 = totals();
  // A command workload: about 3 s of shell activity.
  await page.locator("#screen").click();
  const w0 = totals();
  const tw = Date.now();
  await page.evaluate(() => window.linuxsvg.send("for i in $(seq 1 200); do ls /usr/bin >/dev/null; done; echo bench-done\r"));
  await page.waitForFunction(() => /^bench-done$/m.test(window.linuxsvg.allText()), null, { timeout: 300000, polling: 200 });
  const workSeconds = (Date.now() - tw) / 1000;
  const w1 = totals();
  results.push({
    run: i + 1,
    wallToShellSeconds: wall,
    timingsMs: Object.fromEntries(Object.entries(timings).map(([k, v]) => [k, Math.round(v)])),
    longTasks: { count: longTasks.length, maxMs: Math.round(Math.max(0, ...longTasks)), totalMs: Math.round(longTasks.reduce((a, b) => a + b, 0)) },
    cpuSecondsToShell: +(c1.cpu - c0.cpu).toFixed(1),
    idleCpuPercent: +(100 * (i1.cpu - i0.cpu) / 10).toFixed(1),
    loop200xLs: { seconds: workSeconds, cpuPercent: +(100 * (w1.cpu - w0.cpu) / workSeconds).toFixed(0) },
    rssMiB: { allProcesses: mib(i1.rss), largestProcess: mib(i1.max) },
  });
  await browser.close();
}
console.log(JSON.stringify({ engine: engineName, url, results }, null, 1));
