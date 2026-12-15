// Static checks of the generated linux.svg (skipped when it is not built).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const root = new URL("../../", import.meta.url).pathname;
const svgPath = process.env.SVG_PATH || root + "build/svg/linux.svg";
const built = existsSync(svgPath);
const svg = built ? readFileSync(svgPath, "utf8") : "";

test("linux.svg is well-formed XML", { skip: !built }, t => {
  try {
    execFileSync("xmllint", ["--noout", "--huge", svgPath], { stdio: "pipe" });
  } catch (e) {
    if (e.code === "ENOENT") return t.skip("xmllint not installed");
    assert.fail(String(e.stderr));
  }
});

test("the root element is SVG with the private data namespace", { skip: !built }, () => {
  assert.match(svg.slice(0, 400), /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" xmlns:lx="https:\/\/linuxsvg\.lagraviere\.science\/ns\/1"/);
});

test("every embedded resource is complete and matches its digest", { skip: !built }, () => {
  const config = JSON.parse(svg.match(/const CONFIG = (\{.*?\});\n/)[1]);
  for (const name of ["bios", "vgabios", "wasm", "kernel", "rootfs"]) {
    const parts = [...svg.matchAll(new RegExp(`<lx:data name="${name}" part="(\\d+)">([A-Za-z0-9+/=]*)</lx:data>`, "g"))]
      .sort((a, b) => a[1] - b[1]);
    assert.ok(parts.length > 0, name);
    parts.forEach((p, i) => assert.equal(Number(p[1]), i, `${name} parts are contiguous`));
    const bytes = Buffer.from(parts.map(p => p[2]).join(""), "base64");
    assert.equal(bytes.length, config.resources[name].size, name);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), config.resources[name].sha256, name);
  }
  assert.equal(config.kernel, "6.8.12");
  assert.match(config.debian, /^13\.\d+$/);
});

test("nothing is loaded from outside the file", { skip: !built }, () => {
  const markup = svg.replace(/<lx:data[^>]*>[^<]*<\/lx:data>/g, "");
  assert.doesNotMatch(markup, /<script[^>]+src=/i);
  assert.doesNotMatch(markup, /<(image|use|link|iframe|foreignObject)[^>]+(xlink:)?href="(https?:)?\/\//i);
  const style = markup.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.doesNotMatch(style, /@import|url\((?!#|data:)/i);
});

test("the only network endpoints are the configured relay and DoH server", { skip: !built }, () => {
  const config = JSON.parse(svg.match(/const CONFIG = (\{.*?\});\n/)[1]);
  assert.match(config.relay, /^wisps:\/\/linuxsvg\.lagraviere\.science\//);
  assert.equal(config.doh, "linuxsvg.lagraviere.science");
});
