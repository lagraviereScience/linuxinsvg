# Standalone SVG usage

## Launching from the website

*Launch Linux* opens `https://linuxsvg.lagraviere.science/linux.svg` in a new
tab. The browser downloads the file once (about 33 MB with HTTP compression;
47 MB on disk) and keeps it in its cache for an hour.

## Downloading the file

Download it with the footer link, or:

```sh
curl -LO https://linuxsvg.lagraviere.science/linux.svg
sha256sum linux.svg
curl -s https://linuxsvg.lagraviere.science/manifest.json   # compare "sha256"
```

Then open it as a document: drag it onto a browser window, use *File → Open*,
or run `firefox linux.svg` / `google-chrome linux.svg`. Double-clicking may
open an image viewer instead, which shows the static instructions only.

## Offline use

The file contains every byte needed to boot: SeaBIOS, the VGA BIOS, the v86
WebAssembly core and its JavaScript, the terminal, the kernel and the Debian
root file system. With no network connection at all, it boots to the shell;
the footer then reports `network unreachable`, and commands that need the
Internet fail as they would on a disconnected computer. To avoid the
connection attempts entirely, open `linux.svg#net=off`.

This was verified by running Chromium and Firefox in a container with no
network interface except loopback (`docker run --network none`), opening the
file from `file://` and running the standard command set; see
[Troubleshooting](18-troubleshooting.md) for the command and the test
results in the repository's `DEVLOG.md`.

## URL fragment options

| Fragment | Effect |
| --- | --- |
| `#net=off` | Boot without a network card |
| `#relay=wisps://host/path/` | Use another WISP relay |
| `#doh=host` | Use another DNS-over-HTTPS server (`https://host/dns-query`) |

Options combine: `linux.svg#relay=wisps://example.org/wisp/&doh=example.org`.

## Using the VM

- Click the console, then type. The VM logs in as root automatically.
- Ctrl+C, Ctrl+D, Ctrl+Z, arrows, Tab completion, Home/End and function keys
  work as in a terminal emulator. Ctrl+Shift+C / Ctrl+Shift+V (or the browser
  menu) copy and paste.
- Shift+Page Up / Page Down or the mouse wheel scroll back through 3,000
  lines.
- *Pause* freezes the emulated CPU; *Restart* boots a fresh machine;
  *Network* toggles the network card (and restarts).
- Everything you change is lost on restart or when the tab closes.

## Embedding

Displaying the SVG with `<img src="linux.svg">` shows the static instruction
screen only: browsers never run scripts in images. Embedding it with an
`<iframe>` runs the VM, provided the file is served from the same site (the
production server forbids framing by other sites).
