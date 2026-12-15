# Development roadmap

Done in version 0.1.0:

- Linux 6.8.12 built from source, Debian 13.8 i386 root file system,
  LXFS image with on-demand decompression, standalone 47 MB SVG.
- Serial console drawn in SVG, keyboard map, pause, restart, network toggle.
- Own WISP relay and DNS-over-HTTPS endpoint with destination, rate and
  resource limits.
- Website with documentation and search; Docker images; Portainer deployment
  behind Traefik.
- Unit, relay, Node.js boot and Playwright browser tests, including offline
  boot and APT over the network.

Candidates for later versions, in rough order of value:

1. **Snapshots.** v86 can save and restore its full state. A "save" button
   could store a compressed state image in the browser, and an SVG could be
   generated with a pre-booted state to show the shell instantly.
2. **Smaller download.** The root file system dominates the file. Options:
   a zstd dictionary shared between chunks, larger chunks for rarely read
   files, or Base85 instead of Base64 (about 7% smaller in the file).
3. **Newer kernel.** A maintained long-term-support kernel (6.12) instead of
   the end-of-life 6.8 series, once its behaviour under v86 is checked.
4. **Resizable terminal.** Track the browser window and resize the console
   (`stty` plus a different row count).
5. **Mobile input.** A `<foreignObject>` text field to summon software
   keyboards.
6. **Safari testing** on macOS (WebKit on Linux already passes).
7. **Relay metrics** in the existing Prometheus and Grafana stack.
