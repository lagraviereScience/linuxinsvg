// Website checks against a served copy (SITE_URL, default production).
import { test, expect } from "@playwright/test";

const SITE = (process.env.SITE_URL || "https://linuxsvg.lagraviere.science").replace(/\/$/, "");

test.describe("website", () => {
  test("homepage introduces the project and launches the VM in a new tab", async ({ page, context }) => {
    const errors = [];
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    const response = await page.goto(SITE + "/");
    expect(response.status()).toBe(200);
    await expect(page).toHaveTitle("Linux in SVG");
    await expect(page.locator("h1")).toHaveText("Linux in SVG");
    await expect(page.locator(".lede")).toContainText("single SVG file");
    const launch = page.locator("a.cta", { hasText: "Launch Linux" });
    await expect(launch).toBeVisible();
    await expect(launch).toHaveAttribute("href", "/linux.svg");
    await expect(launch).toHaveAttribute("target", "_blank");
    for (const t of ["An actual Linux kernel", "A Debian userspace", "x86 emulation in WebAssembly", "One standalone SVG", "Internet access"]) {
      await expect(page.getByRole("heading", { name: t })).toBeVisible();
    }
    await expect(page.locator("footer")).toContainText("Source code on GitHub");
    await expect(page.locator(".footer-version")).toContainText("Linux 6.8.12");
    const [popup] = await Promise.all([context.waitForEvent("page"), launch.click()]);
    await popup.waitForLoadState("domcontentloaded");
    expect(popup.url()).toBe(SITE + "/linux.svg");
    await popup.waitForFunction(() => window.linuxsvg && window.linuxsvg.timings.shell, null, { timeout: 300000, polling: 500 });
    expect(await popup.evaluate(() => window.linuxsvg.screenText())).toContain("root@linuxsvg");
    await popup.close();
    expect(errors).toEqual([]);
  });

  test("documentation pages render with navigation and search", async ({ page }) => {
    await page.goto(SITE + "/docs/");
    await expect(page.locator("article h1")).toHaveText("Introduction");
    const links = await page.locator(".sidebar nav a").evaluateAll(as => as.map(a => a.getAttribute("href")));
    expect(links.length).toBeGreaterThanOrEqual(22);
    for (const href of links) {
      const r = await page.request.get(SITE + href);
      expect(r.status(), href).toBe(200);
    }
    await page.goto(SITE + "/docs/networking-architecture/");
    await expect(page.locator("article h1")).toHaveText("Networking architecture");
    await page.locator("#search").fill("wisp relay");
    await expect(page.locator("#search-results a").first()).toBeVisible();
  });

  test("the SVG is served as an SVG document with its own policy", async ({ request }) => {
    const r = await request.get(SITE + "/linux.svg", { headers: { "accept-encoding": "gzip" } });
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toMatch(/^image\/svg\+xml/);
    expect(r.headers()["content-security-policy"]).toContain("'wasm-unsafe-eval'");
    expect(r.headers()["cross-origin-resource-policy"]).toBe("same-origin");
    const home = await request.get(SITE + "/");
    expect(home.headers()["content-security-policy"]).toContain("script-src 'self'");
    expect(home.headers()["content-security-policy"]).not.toContain("unsafe-inline");
    expect((await request.get(SITE + "/no-such-page")).status()).toBe(404);
  });

  test("the layout works on a phone-sized screen", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(SITE + "/");
    await expect(page.locator("a.cta")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);
    await page.goto(SITE + "/docs/security-model/");
    await page.locator("#menu").click();
    await expect(page.locator("#sidebar")).toBeVisible();
    await page.close();
  });
});
