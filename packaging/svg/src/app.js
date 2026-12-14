/*
 * Linux in SVG: boot controller.
 *
 * 1. Decode the Base64 resources embedded in this document.
 * 2. Verify their SHA-256 digests.
 * 3. Start v86 with the embedded BIOS, kernel and WebAssembly core.
 * 4. Mount the LXFS root file system image through v86's 9p device.
 * 5. Connect the serial port to the SVG terminal and the keyboard.
 *
 * CONFIG, V86, LxfsImage, mountLxfs, SvgTerminal and keyToSequence are
 * defined by the other inline scripts of this document.
 */
"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const NS = "https://linuxsvg.lagraviere.science/ns/1";
  const t0 = performance.now();
  const seconds = ms => (ms / 1000).toFixed(1) + " s";

  const app = {
    state: "loading",
    version: CONFIG.version,
    timings: {},
    network: { enabled: true, relay: CONFIG.relay, doh: CONFIG.doh, status: "off" },
    error: null,
    vm: null,
    storage: null,
  };
  window.linuxsvg = app;

  // --- Status display -----------------------------------------------------
  const chipClass = { loading: "dot-wait", unpacking: "dot-wait", booting: "dot-wait",
    running: "dot-ok", paused: "dot-pause", error: "dot-err", stopped: "dot-err" };
  const chipLabel = { loading: "Loading", unpacking: "Unpacking", booting: "Booting",
    running: "Running", paused: "Paused", error: "Error", stopped: "Stopped" };
  function setState(state) {
    app.state = state;
    $("chip-dot").setAttribute("class", chipClass[state] || "dot-wait");
    $("chip-text").textContent = chipLabel[state] || state;
    document.documentElement.setAttribute("data-state", state);
    renderStats();
  }
  function overlay(title, line1 = "", line2 = "", progress = null, isError = false) {
    $("overlay").style.display = "";
    $("ov-title").textContent = title;
    $("ov-line1").textContent = line1;
    $("ov-line2").textContent = line2;
    for (const id of ["ov-line1", "ov-line2"]) $(id).setAttribute("class", isError ? "ov-text ov-error" : "ov-text");
    const show = progress === null ? "hidden" : "visible";
    $("ov-bar-bg").setAttribute("visibility", show);
    $("ov-bar").setAttribute("visibility", show);
    if (progress !== null) $("ov-bar").setAttribute("width", String(320 * Math.max(0, Math.min(1, progress))));
  }
  const hideOverlay = () => { $("overlay").style.display = "none"; };
  function renderStats() {
    const t = app.timings;
    const parts = [`v${CONFIG.version}`];
    if (t.unpacked) parts.push(`unpacked ${seconds(t.unpacked)}`);
    if (t.shell) parts.push(`shell after ${seconds(t.shell - (t.vmStart || 0))}`);
    if (app.storage) parts.push(`root fs decoded ${(app.storage.stats.bytesDecoded / 1048576).toFixed(0)} MiB`);
    parts.push(app.network.enabled ? `network ${app.network.status}` : "network disabled");
    $("stats").textContent = parts.join(" · ");
  }

  function fail(err) {
    const message = String(err && err.message ? err.message : err);
    app.error = message;
    console.error("[linuxsvg]", err);
    if (app.state === "running" || app.state === "paused") {
      // The VM keeps running; report in the footer only.
      $("stats").textContent = "Warning: " + message.slice(0, 120);
      return;
    }
    setState("error");
    overlay("The virtual machine could not start", message.slice(0, 110), "Use Restart to try again, or see the browser console for details.", null, true);
  }
  window.addEventListener("error", e => fail(e.error || e.message));
  window.addEventListener("unhandledrejection", e => fail(e.reason));

  // --- Embedded resources ---------------------------------------------------
  function decodeBase64(text) {
    if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(text);
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const nextFrame = () => new Promise(r => setTimeout(r, 0));

  async function unpackAll() {
    const parts = [...document.getElementsByTagNameNS(NS, "data")];
    const byName = new Map();
    for (const el of parts) {
      const name = el.getAttribute("name");
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(el);
    }
    const total = parts.reduce((n, el) => n + el.textContent.length, 0);
    let done = 0;
    const blobs = {};
    for (const [name, els] of byName) {
      const meta = CONFIG.resources[name];
      if (!meta) throw new Error(`Unexpected embedded resource "${name}"`);
      els.sort((a, b) => Number(a.getAttribute("part")) - Number(b.getAttribute("part")));
      const out = new Uint8Array(meta.size);
      let offset = 0;
      for (const el of els) {
        const bytes = decodeBase64(el.textContent.trim());
        out.set(bytes, offset);
        offset += bytes.length;
        done += el.textContent.length;
        el.textContent = ""; // release the text node's memory
        overlay("Unpacking the embedded system", `${name} · ${(done / 1048576 * 0.75).toFixed(0)} of ${(total / 1048576 * 0.75).toFixed(0)} MiB`,
          "Nothing is downloaded: every byte comes from this SVG file.", 0.1 + 0.6 * done / total);
        await nextFrame();
      }
      if (offset !== meta.size) throw new Error(`Embedded resource "${name}" is truncated (${offset} of ${meta.size} bytes)`);
      blobs[name] = out;
    }
    for (const name of Object.keys(CONFIG.resources)) {
      if (!blobs[name]) throw new Error(`Embedded resource "${name}" is missing`);
    }
    return blobs;
  }

  async function verify(blobs) {
    if (!(globalThis.crypto && crypto.subtle)) {
      app.integrity = "skipped (Web Crypto unavailable)";
      return;
    }
    let i = 0;
    for (const [name, bytes] of Object.entries(blobs)) {
      overlay("Verifying integrity", `SHA-256 of ${name}`, "", 0.72 + 0.18 * (i++ / Object.keys(blobs).length));
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const hex = [...digest].map(b => b.toString(16).padStart(2, "0")).join("");
      if (hex !== CONFIG.resources[name].sha256) throw new Error(`Embedded resource "${name}" is corrupt (SHA-256 mismatch)`);
    }
    app.integrity = "verified";
  }

  // --- Terminal and keyboard ------------------------------------------------
  const terminal = new SvgTerminal({
    Terminal: XtermHeadless.Terminal, rowsGroup: $("rows"), cursor: $("cursor"), scrollbar: $("scrollbar"),
  });
  app.screenText = () => terminal.screenText();
  app.allText = () => terminal.allText();
  const encoder = new TextEncoder();
  function send(text) {
    if (!app.vm || app.state !== "running") return false;
    terminal.term.scrollToBottom();
    app.vm.serial_send_bytes(0, encoder.encode(text));
    return true;
  }
  app.send = send;
  // Replies the terminal itself generates (cursor position reports etc.).
  terminal.term.onData(data => send(data));

  document.addEventListener("keydown", ev => {
    if (ev.defaultPrevented || ev.isComposing) return;
    if (ev.target && ev.target.closest && ev.target.closest(".btn") && (ev.key === "Enter" || ev.key === " ")) return;
    if (ev.shiftKey && (ev.key === "PageUp" || ev.key === "PageDown")) {
      ev.preventDefault();
      terminal.scroll(ev.key === "PageUp" ? -(terminal.rows - 1) : terminal.rows - 1);
      return;
    }
    if (app.state !== "running") return;
    const seq = keyToSequence(ev, terminal.term.modes.applicationCursorKeysMode);
    if (seq === null) return;
    ev.preventDefault();
    const sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed) sel.removeAllRanges();
    send(seq);
  });
  document.addEventListener("paste", ev => {
    const text = ev.clipboardData && ev.clipboardData.getData("text/plain");
    if (!text || app.state !== "running") return;
    ev.preventDefault();
    const data = text.replace(/\r?\n/g, "\r");
    send(terminal.term.modes.bracketedPasteMode ? `\x1b[200~${data}\x1b[201~` : data);
  });
  $("screen").addEventListener("wheel", ev => {
    if (!ev.deltaY) return;
    ev.preventDefault();
    terminal.scroll(Math.sign(ev.deltaY) * Math.max(1, Math.min(10, Math.round(Math.abs(ev.deltaY) / 40))));
  }, { passive: false });
  $("screen").addEventListener("mousedown", () => $("screen").focus());

  // --- Virtual machine --------------------------------------------------------
  let blobs = null;
  let image = null;
  let promptSeen = false;
  let recent = "";

  function readNetworkPreference() {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.get("net") === "off") app.network.enabled = false;
    const relay = params.get("relay");
    if (relay && /^wisps?:\/\/[^\s/]+\/?[^\s]*$/.test(relay)) app.network.relay = relay;
    const doh = params.get("doh");
    if (doh && /^[A-Za-z0-9.-]+(:\d+)?$/.test(doh)) app.network.doh = doh;
  }

  function startVM() {
    promptSeen = false;
    recent = "";
    terminal.reset();
    setState("booting");
    overlay("Starting the virtual machine", "Initialising the emulated i386 PC", "", 0.92);
    app.timings.vmStart = performance.now() - t0;
    const options = {
      wasm_fn: async env => (await WebAssembly.instantiate(blobs.wasm, env)).instance.exports,
      bios: { buffer: blobs.bios.slice().buffer },
      vga_bios: { buffer: blobs.vgabios.slice().buffer },
      bzimage: { buffer: blobs.kernel.slice().buffer },
      cmdline: CONFIG.cmdline,
      memory_size: CONFIG.memoryMiB << 20,
      vga_memory_size: 2 << 20,
      filesystem: {},
      autostart: false,
      disable_keyboard: true,
      disable_mouse: true,
      disable_speaker: true,
    };
    if (app.network.enabled) {
      options.net_device = { type: "virtio", relay_url: app.network.relay, dns_method: "doh", doh_server: app.network.doh };
    }
    const vm = new V86(options);
    app.vm = vm;
    vm.add_listener("emulator-ready", () => {
      if (app.vm !== vm) return;
      app.storage = mountLxfs(vm, image);
      app.timings.emulatorReady = performance.now() - t0;
      vm.run();
      setState("running");
      hideOverlay();
      $("screen").focus();
    });
    vm.add_listener("serial0-output-byte", byte => {
      if (app.vm !== vm) return;
      if (app.timings.firstOutput === undefined) app.timings.firstOutput = performance.now() - t0;
      terminal.write(Uint8Array.of(byte));
      if (!promptSeen) {
        recent = (recent + String.fromCharCode(byte)).slice(-64);
        if (/# $/.test(recent.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")) && recent.includes("@")) {
          promptSeen = true;
          app.timings.shell = performance.now() - t0;
          renderStats();
        }
      }
    });
  }

  async function restart() {
    if (!blobs || app.state === "booting" || app.state === "unpacking") return;
    const old = app.vm;
    app.vm = null;
    app.storage = null;
    if (old) await old.destroy();
    delete app.timings.shell;
    delete app.timings.firstOutput;
    $("btn-pause-text").textContent = "Pause";
    terminal.active = true;
    startVM();
  }
  app.restart = restart;

  async function togglePause() {
    if (!app.vm || (app.state !== "running" && app.state !== "paused")) return;
    if (app.state === "running") {
      await app.vm.stop();
      terminal.active = false;
      setState("paused");
      $("btn-pause-text").textContent = "Resume";
    } else {
      await app.vm.run();
      terminal.active = true;
      setState("running");
      $("btn-pause-text").textContent = "Pause";
    }
    terminal.render();
  }

  function toggleNetwork() {
    if (!blobs) return;
    const next = !app.network.enabled;
    const verb = next ? "enable" : "disable";
    if (!confirm(`Restart the VM to ${verb} networking? Changes made inside the VM will be lost.`)) return;
    app.network.enabled = next;
    $("btn-net-text").textContent = next ? "Network: on" : "Network: off";
    restart();
  }

  function button(id, handler) {
    const el = $(id);
    el.addEventListener("click", () => { handler(); });
    el.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); handler(); }
    });
  }
  button("btn-restart", () => {
    if (app.state === "error" && !blobs) { location.reload(); return; }
    if (confirm("Restart the VM? Changes made inside the VM will be lost.")) restart();
  });
  button("btn-pause", togglePause);
  button("btn-net", toggleNetwork);

  // Network status, from the WebSocket of v86's WISP adapter.
  setInterval(() => {
    const ws = app.vm && app.vm.network_adapter && app.vm.network_adapter.wispws;
    const status = !app.network.enabled ? "disabled" : !ws ? "off"
      : ws.readyState === 1 ? "connected" : ws.readyState === 0 ? "connecting" : "unreachable";
    if (status !== app.network.status) {
      app.network.status = status;
      renderStats();
    }
  }, 1000);

  // --- Boot -------------------------------------------------------------------
  async function main() {
    readNetworkPreference();
    $("btn-net-text").textContent = app.network.enabled ? "Network: on" : "Network: off";
    if (typeof WebAssembly !== "object") throw new Error("This browser does not support WebAssembly.");
    setState("unpacking");
    overlay("Unpacking the embedded system", "Reading the resources stored in this SVG file", "", 0.05);
    // Inline scripts run while the parser is still reading the document;
    // the embedded data elements follow them, so wait for the whole file.
    if (document.readyState === "loading") {
      await new Promise(resolve => document.addEventListener("DOMContentLoaded", resolve, { once: true }));
    }
    await nextFrame();
    blobs = await unpackAll();
    await verify(blobs);
    image = new LxfsImage(blobs.rootfs);
    app.timings.unpacked = performance.now() - t0;
    startVM();
  }
  main().catch(fail);
})();
