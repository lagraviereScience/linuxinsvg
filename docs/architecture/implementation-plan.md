# Implementation plan

| Phase | Outcome | Proof |
| --- | --- | --- |
| 1. Audit | Repository, identity, Portainer, Traefik, DNS, tools inspected | `DEVLOG.md` |
| 2. Feasibility | Linux 6.8.12 boots to a shell in v86 in a browser | Playwright run in Chromium |
| 3. Linux | Debian 13.8 i386 root filesystem, init, login shell | `uname -a`, `cat /etc/os-release` inside the VM |
| 4. SVG packaging | One `linux.svg` with every boot resource embedded | Offline boot from `file://` |
| 5. Networking | WISP relay + DoH endpoint with abuse limits | `apt update && apt install vim` inside the VM |
| 6. Website | Homepage, launch button, documentation | Route tests |
| 7. Docker | Multi-stage image, Compose file | Local container test |
| 8. Deployment | Portainer stack `proglinuxinsvg` behind Traefik | HTTPS checks |
| 9. Validation | Acceptance tests, final report | Test logs |

Heavy builds (kernel, root filesystem, browser tests) run in pinned Docker
containers so the host needs only Docker, Node.js and GNU Make.
