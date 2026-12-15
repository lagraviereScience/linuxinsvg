#!/usr/bin/env node
// Assemble linux.svg: the SVG template, the inline scripts (configuration,
// v86, xterm.js, this project's runtime) and every binary the VM needs,
// embedded as Base64 in 1 MiB parts.
//
// Usage: node packaging/svg/build-svg.mjs [--out build/svg/linux.svg]
//        [--relay wisps://host/wisp/] [--doh host]
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

const root = new URL("../../", import.meta.url).pathname;
const { values: args } = parseArgs({
  options: {
    out: { type: "string", default: join(root, "build/svg/linux.svg") },
    relay: { type: "string", default: "wisps://linuxsvg.lagraviere.science/wisp/" },
    doh: { type: "string", default: "linuxsvg.lagraviere.science" },
  },
});

const read = p => readFileSync(join(root, p));
const text = p => readFileSync(join(root, p), "utf8");
const pkg = JSON.parse(text("package.json"));
const v86pkg = JSON.parse(text("node_modules/v86/package.json"));

function gitCommit() {
  try {
    const sha = execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { cwd: root }).toString().trim();
    const dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: root }).toString().trim();
    return sha + (dirty ? "-dirty" : "");
  } catch {
    return process.env.LINUXSVG_COMMIT || "unknown";
  }
}

// Kernel version string from the bzImage setup header (boot protocol 2.x):
// a pointer at 0x20e, relative to 0x200.
function kernelVersion(bz) {
  const ptr = bz.readUInt16LE(0x20e) + 0x200;
  const s = bz.subarray(ptr, ptr + 128).toString("latin1");
  return s.slice(0, s.indexOf("\0")).split(" ")[0];
}

const resources = {
  bios: read("build/bios/seabios.bin"),
  vgabios: read("build/bios/vgabios.bin"),
  wasm: read("node_modules/v86/build/v86.wasm"),
  kernel: read("build/kernel/bzImage"),
  rootfs: read("build/rootfs/rootfs.lxfs"),
};
const debianVersion = text("build/rootfs/debian_version").trim();
const meta = {};
for (const [name, buf] of Object.entries(resources)) {
  meta[name] = { size: buf.length, sha256: createHash("sha256").update(buf).digest("hex") };
}

const config = {
  version: pkg.version,
  commit: gitCommit(),
  buildDate: new Date((Number(process.env.SOURCE_DATE_EPOCH) || Date.now() / 1000) * 1000).toISOString(),
  kernel: kernelVersion(resources.kernel),
  debian: debianVersion,
  emulator: `v86 ${v86pkg.version}`,
  memoryMiB: 512,
  cmdline: [
    "console=ttyS0,115200", "tsc=reliable",
    "root=host9p", "rootfstype=9p", "rootflags=trans=virtio,version=9p2000.L,cache=loose,msize=131072", "rw",
    "init=/usr/bin/tini", "--", "/usr/local/sbin/linuxsvg-init",
  ].join(" "),
  relay: args.relay,
  doh: args.doh,
  resources: meta,
};

// XML 1.0 forbids most C0 control characters even inside CDATA. Bundled
// JavaScript only contains them inside string and regular expression
// literals, where a \uXXXX escape means the same thing.
const xmlSafe = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,
  c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const cdata = s => {
  if (s.includes("]]>")) throw new Error("script contains ]]>");
  return `<script><![CDATA[\n${xmlSafe(s)}\n]]></script>`;
};
const xterm = text("node_modules/@xterm/headless/lib-headless/xterm-headless.js")
  .replace(/\n\/\/# sourceMappingURL=.*$/m, "");
const v86 = text("node_modules/v86/build/libv86.js").replace(/\n\/\/# sourceMappingURL=.*$/m, "");
const scripts = [
  `// Linux in SVG ${config.version} (${config.commit}). Source: https://github.com/lagraviereScience/linuxinsvg\n` +
  `const CONFIG = ${JSON.stringify(config)};`,
  `// v86 ${v86pkg.version}, https://github.com/copy/v86, BSD-2-Clause, (c) Fabian Hemmer and contributors\n${v86}`,
  `// @xterm/headless 6.0.0, https://github.com/xtermjs/xterm.js, MIT, (c) The xterm.js authors\n` +
  `const XtermHeadless = (() => { const exports = {};\n${xterm}\nreturn exports; })();`,
  text("packaging/svg/src/lxfs.js"),
  text("packaging/svg/src/terminal.js"),
  text("packaging/svg/src/keyboard.js"),
  text("packaging/svg/src/app.js"),
].map(cdata).join("\n");

const PART = 1 << 20; // characters per element, a multiple of 4
const data = [];
for (const [name, buf] of Object.entries(resources)) {
  const b64 = buf.toString("base64");
  for (let i = 0, part = 0; i < b64.length; i += PART, part++) {
    data.push(`<lx:data name="${name}" part="${part}">${b64.slice(i, i + PART)}</lx:data>`);
  }
}

const svg = text("packaging/svg/src/template.svg")
  .replaceAll("{{VERSION}}", config.version)
  .replaceAll("{{COMMIT}}", config.commit)
  .replaceAll("{{BUILD_DATE}}", config.buildDate)
  .replaceAll("{{KERNEL_VERSION}}", config.kernel)
  .replaceAll("{{DEBIAN_VERSION}}", config.debian)
  .replaceAll("{{V86_VERSION}}", v86pkg.version)
  // Third-party notices go in an XML comment, which may not contain "--".
  .replace("{{NOTICES}}", () => text("packaging/svg/NOTICES.txt").replace(/-{2,}/g, m => "=".repeat(m.length)).trim())
  .replace("{{STYLE}}", text("packaging/svg/src/style.css").trim())
  .replace("{{SCRIPTS}}", () => scripts)
  .replace("{{DATA}}", () => data.join("\n"));

mkdirSync(dirname(args.out), { recursive: true });
writeFileSync(args.out, svg);
const manifest = {
  file: "linux.svg",
  bytes: Buffer.byteLength(svg),
  sha256: createHash("sha256").update(svg).digest("hex"),
  ...config,
};
writeFileSync(join(dirname(args.out), "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify({ out: args.out, bytes: manifest.bytes, sha256: manifest.sha256,
  kernel: config.kernel, debian: config.debian,
  resources: Object.fromEntries(Object.entries(meta).map(([k, v]) => [k, v.size])) }, null, 1));
