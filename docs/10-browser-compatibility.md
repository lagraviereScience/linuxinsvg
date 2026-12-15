# Browser compatibility

## Requirements

| Feature | Why | Since |
| --- | --- | --- |
| SVG documents with script | The program is inline script in the SVG | All modern browsers |
| WebAssembly (MVP + bulk memory, sign extension, multi-value as used by v86) | v86 core and JIT | Chrome 91, Firefox 90, Safari 15 |
| `WebAssembly.instantiate` from bytes | `v86.wasm` comes from the document, not a URL | Same |
| Web Workers from `blob:` URLs | v86's timer loop | All modern browsers |
| Web Crypto `subtle.digest` | Integrity check (skipped, with a note, if unavailable) | Secure contexts: HTTPS, localhost, `file://` |
| WebSocket | Networking only | All modern browsers |
| About 1 GB of free memory | 512 MiB guest RAM, decoded resources, JIT code | — |

## Tested

| Browser | Version | How | Result |
| --- | --- | --- | --- |
| Chromium | 160 (Playwright 1.66) | `file://`, HTTP with production headers, production HTTPS | Boots; all command, keyboard, restart and network tests pass |
| Firefox | 162 (Playwright 1.66) | `file://`, HTTP with production headers, production HTTPS | Boots; all command, keyboard, restart and network tests pass |
| WebKit | 27.2 (Playwright 1.66), Linux | `file://` | Boots (shell after 8.1 s); command, keyboard and restart tests pass |

Chrome, Edge, Brave, Opera and other Chromium-based browsers use the same
engine as the tested Chromium. Safari uses WebKit; the Linux WebKit build
passes the tests, but Safari itself on macOS has not been tested.

## Mobile devices

The VM boots on recent phones with enough memory, but SVG documents cannot
summon a software keyboard (there is no text field), so it is not usable for
typing. Desktop browsers are the supported target.

## Opening the file from disk

Opening `linux.svg` from disk (`file://`) works in Chrome, Edge and Firefox:
the document is a secure context, so Web Crypto is available, and no response
headers are needed because nothing requires cross-origin isolation. Some
browsers show a download prompt for `.svg` files instead of opening them;
drag the file onto a browser window or use *File → Open*.
