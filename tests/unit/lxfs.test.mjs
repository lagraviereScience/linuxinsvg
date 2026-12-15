// Packs a small tarball with pack-rootfs.py and reads it back with lxfs.js.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, linkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { loadScript } from "./load-script.mjs";

const { LxfsImage, LxfsStorage } = loadScript("packaging/svg/src/lxfs.js", ["LxfsImage", "LxfsStorage"]);
const root = new URL("../../", import.meta.url).pathname;
const zstdDecode = (size, data) => {
  const out = execFileSync("zstd", ["-d", "-q", "-c"], { input: Buffer.from(data) });
  assert.equal(out.length, size);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.length);
};
let image;
const big = Buffer.alloc(300000, 7);

before(() => {
  const dir = mkdtempSync(join(tmpdir(), "lxfs-"));
  const tree = join(dir, "tree");
  mkdirSync(join(tree, "etc"), { recursive: true });
  mkdirSync(join(tree, "usr/bin"), { recursive: true });
  writeFileSync(join(tree, "etc/hostname"), "linuxsvg\n");
  writeFileSync(join(tree, "etc/copy"), "linuxsvg\n"); // identical content
  writeFileSync(join(tree, "usr/bin/big"), big);
  linkSync(join(tree, "usr/bin/big"), join(tree, "usr/bin/big-link"));
  symlinkSync("usr/bin", join(tree, "bin"));
  execFileSync("tar", ["-C", tree, "--owner=0", "--group=0", "-cf", join(dir, "t.tar"), "."]);
  execFileSync("python3", [join(root, "packaging/rootfs/pack-rootfs.py"), join(dir, "t.tar"), join(dir, "t.lxfs"),
    "--chunk-size", "200000", "--level", "3"], { stdio: "ignore" });
  image = new LxfsImage(new Uint8Array(readFileSync(join(dir, "t.lxfs"))));
  rmSync(dir, { recursive: true, force: true });
});

const find = (entries, path) => {
  let node = null;
  for (const part of path.split("/")) {
    node = entries.find(e => e[0] === part);
    entries = Array.isArray(node[6]) ? node[6] : [];
  }
  return node;
};

test("the index uses v86's fs2json v3 layout", () => {
  assert.equal(image.fs.version, 3);
  const host = find(image.fs.fsroot, "etc/hostname");
  assert.equal(host[1], 9);
  assert.equal(host[3] & 0o170000, 0o100000);
  assert.equal(find(image.fs.fsroot, "bin")[6], "usr/bin");
  assert.ok(image.root && (image.root[0] & 0o170000) === 0o040000);
});

test("identical files and hard links share one blob", () => {
  assert.equal(find(image.fs.fsroot, "etc/hostname")[6], find(image.fs.fsroot, "etc/copy")[6]);
  assert.equal(find(image.fs.fsroot, "usr/bin/big")[6], find(image.fs.fsroot, "usr/bin/big-link")[6]);
  assert.equal(Object.keys(image.files).length, 2);
});

test("storage reads return exact file slices", async () => {
  const storage = new LxfsStorage(image, zstdDecode);
  const hostKey = find(image.fs.fsroot, "etc/hostname")[6];
  assert.equal(Buffer.from(await storage.read(hostKey, 0, 100)).toString(), "linuxsvg\n");
  assert.equal(Buffer.from(await storage.read(hostKey, 5, 3)).toString(), "svg");
  const bigKey = find(image.fs.fsroot, "usr/bin/big")[6];
  assert.equal(bigKey, createHash("sha256").update(big).digest("hex"));
  const data = await storage.read(bigKey, 299990, 100);
  assert.equal(data.length, 10);
  assert.equal(await storage.read("missing", 0, 1), null);
});

test("cached overrides win and decoded chunks are evicted by size", async () => {
  const storage = new LxfsStorage(image, zstdDecode, 1);
  const key = find(image.fs.fsroot, "etc/hostname")[6];
  await storage.read(key, 0, 9);
  await storage.read(find(image.fs.fsroot, "usr/bin/big")[6], 0, 1);
  assert.ok(storage.decoded.size <= 1);
  await storage.cache(key, new Uint8Array([65, 66]));
  assert.equal(Buffer.from(await storage.read(key, 0, 9)).toString(), "AB");
  storage.uncache(key);
  assert.equal(Buffer.from(await storage.read(key, 0, 9)).toString(), "linuxsvg\n");
});

test("returned data never aliases the decoded chunk", async () => {
  const storage = new LxfsStorage(image, zstdDecode);
  const key = find(image.fs.fsroot, "etc/hostname")[6];
  const a = await storage.read(key, 0, 9);
  a[0] = 0;
  assert.equal(Buffer.from(await storage.read(key, 0, 9)).toString(), "linuxsvg\n");
});

test("bad images are rejected", () => {
  assert.throws(() => new LxfsImage(new Uint8Array(32)), /magic/);
});
