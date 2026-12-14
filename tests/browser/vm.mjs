// Helpers to drive the Linux in SVG VM from Playwright.
import { expect } from "@playwright/test";

export const SVG_FILE = process.env.SVG_URL || "file:///work/build/svg/linux.svg";

// Collect console errors and network requests for the report.
export function watch(page) {
  const log = { errors: [], requests: [] };
  page.on("console", m => { if (m.type() === "error") log.errors.push(m.text()); });
  page.on("pageerror", e => log.errors.push(String(e)));
  page.on("request", r => log.requests.push(r.url().slice(0, 120)));
  return log;
}

export async function waitForShell(page, timeout = 300000) {
  await page.waitForFunction(() => window.linuxsvg && window.linuxsvg.timings.shell, null, { timeout, polling: 500 });
  return page.evaluate(() => ({ ...window.linuxsvg.timings, state: window.linuxsvg.state }));
}

const plainTail = async page => page.evaluate(() => window.linuxsvg.allText());

// Type a command with the real keyboard and wait for the next prompt.
export async function run(page, command, timeout = 120000) {
  const marker = `__done_${Math.random().toString(36).slice(2, 8)}__`;
  const before = (await plainTail(page)).length;
  await page.keyboard.type(`${command}; echo ${marker}`, { delay: 5 });
  await page.keyboard.press("Enter");
  await expect.poll(async () => {
    const t = await plainTail(page);
    return t.slice(before).split("\n").some(l => l.trim() === marker);
  }, { timeout, intervals: [250, 500, 1000] }).toBe(true);
  const text = (await plainTail(page)).slice(before);
  const lines = text.split("\n");
  const start = lines.findIndex(l => l.includes(marker)); // echoed command line
  const end = lines.findIndex((l, i) => i > start && l.trim() === marker);
  return lines.slice(start + 1, end).join("\n");
}
