// Boot the built kernel and root file system in v86 under Node.js and run a
// few commands over the serial console. A fast feedback loop for development;
// the browser tests exercise the real SVG.
//
// Usage: node tests/boot/node-boot.mjs [command ...]
//
// Networking: set RELAY=wisp://127.0.0.1:8080/wisp/ to attach a virtio NIC
// to a local relay (relay/src/server.js). v86 always sends DNS-over-HTTPS
// queries to https://<doh_server>/dns-query, so DOH_HTTP=http://127.0.0.1:8080
// redirects them to the local relay's plain-HTTP endpoint.
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { V86 } from "v86";

const root = new URL("../../", import.meta.url).pathname;
// lxfs.js is a classic script (it is inlined into the SVG); evaluate it.
const { LxfsImage, mountLxfs } = new Function(
  readFileSync(root + "packaging/svg/src/lxfs.js", "utf8") + "\nreturn { LxfsImage, mountLxfs };")();
const file = p => readFileSync(root + p);
const buf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

const commands = process.argv.slice(2).length ? process.argv.slice(2)
  : ["uname -a", "cat /etc/os-release", "pwd", "ls -la", "ps", "df -h"];
const prompt = /root@linuxsvg:[^\n]*# $/;
const plain = s => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
const t0 = performance.now();
const elapsed = () => ((performance.now() - t0) / 1000).toFixed(1) + "s";

if (process.env.DOH_HTTP) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, opts) => realFetch(String(url).replace("https://relay.local", process.env.DOH_HTTP), opts);
}
const network = process.env.RELAY
  ? { net_device: { type: "virtio", relay_url: process.env.RELAY, dns_method: "doh", doh_server: "relay.local" } }
  : {};

const emulator = new V86({
  ...network,
  wasm_path: root + "node_modules/v86/build/v86.wasm",
  bios: { buffer: buf(file("build/bios/seabios.bin")) },
  vga_bios: { buffer: buf(file("build/bios/vgabios.bin")) },
  bzimage: { buffer: buf(file("build/kernel/bzImage")) },
  cmdline: process.env.CMDLINE || "console=ttyS0,115200 root=host9p rootfstype=9p rootflags=trans=virtio,version=9p2000.L,cache=loose,msize=131072 rw tsc=reliable init=/usr/bin/tini -- /usr/local/sbin/linuxsvg-init",
  memory_size: 512 << 20,
  filesystem: {},
  autostart: false,
  disable_keyboard: true,
  disable_mouse: true,
  disable_speaker: true,
});

let out = "";
emulator.add_listener("serial0-output-byte", b => {
  const c = String.fromCharCode(b);
  out += c;
  process.stdout.write(c);
});

emulator.add_listener("emulator-ready", () => {
  const storage = mountLxfs(emulator, new LxfsImage(file("build/rootfs/rootfs.lxfs")));
  console.error(`[harness ${elapsed()}] emulator ready, file system mounted`);
  emulator.run();
  const wait = (re, ms) => new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => /Kernel panic/.test(out) ? reject(new Error("kernel panic"))
      : re.test(plain(out)) ? resolve() : Date.now() - start > ms
      ? reject(new Error("timeout waiting for " + re)) : setTimeout(tick, 100);
    tick();
  });
  (async () => {
    await wait(prompt, 600000);
    console.error(`[harness ${elapsed()}] shell prompt`);
    for (const cmd of commands) {
      out = "";
      emulator.serial0_send(cmd + "\n");
      await wait(prompt, Number(process.env.COMMAND_TIMEOUT_MS) || 600000);
    }
    console.error(`\n[harness ${elapsed()}] done; chunk loads ${storage.stats.chunkLoads}, ` +
      `decoded ${(storage.stats.bytesDecoded / 1048576).toFixed(1)} MiB`);
    emulator.destroy();
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
});
