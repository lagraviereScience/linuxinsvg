# How SVG execution works

## SVG is a document format, not only an image format

An SVG file is an XML document in the `http://www.w3.org/2000/svg`
namespace. Browsers treat it in two very different ways:

| How the SVG is used | Scripts | Interaction | Network |
| --- | --- | --- | --- |
| Opened directly (address bar, link, `file://`) | Run | Full | Allowed |
| `<iframe>`, `<object>`, `<embed>` | Run (subject to the embedding page's policies) | Full | Allowed |
| `<img>`, CSS `background-image`, favicons | **Never run** | None | Blocked |

Linux in SVG must therefore be opened as a document: the website's *Launch
Linux* button links straight to `/linux.svg` in a new tab. When the file is
displayed as an image, only its static markup is visible, and that markup is
a message explaining how to open it.

## Structure of linux.svg

```xml
<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     xmlns:lx="https://linuxsvg.lagraviere.science/ns/1" viewBox="0 0 1040 720">
  <title>…</title> <desc>…</desc>
  <metadata><lx:build version="…" commit="…" kernel="6.8.12" debian="13.8"/></metadata>
  <style>…</style>
  <!-- header, console and status overlay: plain SVG shapes and text -->
  <script><![CDATA[ const CONFIG = {…} ]]></script>
  <script><![CDATA[ libv86.js ]]></script>
  <script><![CDATA[ xterm.js (headless) ]]></script>
  <script><![CDATA[ lxfs.js, terminal.js, keyboard.js, app.js ]]></script>
  <lx:data name="bios" part="0">…Base64…</lx:data>
  <lx:data name="kernel" part="0">…</lx:data>
  …
</svg>
```

- **Scripts** are inline, in CDATA sections, so the file has no external
  dependency. XML 1.0 forbids most C0 control characters even in CDATA;
  `build-svg.mjs` rewrites the few that appear inside string literals of the
  bundled libraries as `\uXXXX` escapes, which JavaScript reads identically.
- **Binary data** sits in elements of a private XML namespace. Browsers
  ignore unknown elements when rendering, but keep them in the DOM where the
  script can read them. Each element holds at most 1 MiB of Base64 text,
  which keeps every text node small for the XML parser.
- **`CONFIG`** carries the build metadata, the kernel command line, the
  default relay addresses, and the size and SHA-256 digest of every embedded
  resource.

## Script execution order

In an XML document, an inline script runs as soon as the parser reaches its
closing tag, possibly long before the rest of the file has been parsed. The
first scripts only define code and draw the status screen; `app.js` then
waits for `DOMContentLoaded` before it reads the data elements. (An early
build skipped this wait and read only the first part of each resource.)

## Decoding

Each part is decoded with `Uint8Array.fromBase64()` where available, or
`atob()` otherwise, copied into a preallocated buffer, and its text node is
emptied to release memory. After all parts are decoded, the SHA-256 digest of
each resource is computed with Web Crypto and compared with `CONFIG`. A
mismatch stops the boot with an explicit error.

## Interface

The interface is drawn with SVG primitives: a header with the status chip and
the *Network*, *Pause* and *Restart* buttons; an 80×24 console; a footer with
timing, root file system and network statistics; and an overlay for progress
and errors. Buttons are `<g role="button" tabindex="0">` elements that react
to clicks, Enter and Space.

SVG documents have no text input elements, so the console listens to
`keydown` on the document and translates keys itself
(`packaging/svg/src/keyboard.js`): printable characters, Enter, Backspace
(DEL), Tab and Shift+Tab, Escape, arrows (normal and application cursor
mode, with modifiers), Home, End, Insert, Delete, Page Up/Down, F1 to F12,
Ctrl+letter control codes and Alt as an Escape prefix. Ctrl+Shift+letter
stays with the browser for copy and paste; the `paste` event is forwarded,
with bracketed paste when the shell asks for it. Shift+Page Up/Down and the
mouse wheel scroll the 3,000-line scrollback.

## Error handling

| Situation | What the user sees |
| --- | --- |
| File displayed as an image or scripts disabled | Static message: open the file directly in a browser tab |
| WebAssembly unavailable | "This browser does not support WebAssembly." |
| Truncated or corrupt embedded data | Resource name and the size or digest problem |
| Emulator or JavaScript error before the shell | Error message, the *Restart* button stays available |
| Error after the shell appeared | Warning in the footer; the VM keeps running |
| Relay unreachable | Footer shows `network unreachable`; v86 retries every 10 s |

## Debug interface

`window.linuxsvg` exposes the state (`loading`, `unpacking`, `booting`,
`running`, `paused`, `error`), boot timings, network status, root file system
statistics, `screenText()`, `allText()`, `send(text)` and `restart()`. The
browser tests use it; you can too, from the developer console.
