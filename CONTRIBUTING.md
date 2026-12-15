# Contributing

## Development setup

Follow [docs/14-building-locally.md](docs/14-building-locally.md): Docker,
Node.js 22, Python 3 and zstd on an x86-64 Linux host. `make all` builds
everything; `make test` runs the fast test suites.

## Before sending a change

1. `make test` passes.
2. If the change touches the kernel, root file system or SVG runtime:
   `make svg && make test-boot && make test-browser` pass.
3. If it touches the relay: `make test-relay` passes, and any new limit is
   documented in `docs/11-security-model.md` and `docs/17-configuration.md`.
4. Documentation describes the change as implemented, with measured numbers
   where numbers are given.
5. Commits are small and use [Conventional Commits](https://www.conventionalcommits.org/)
   (`feat:`, `fix:`, `docs:`, `build:`, `test:`, `refactor:`, `chore:`).

## Layout

| Path | Contents |
| --- | --- |
| `linux/kernel/` | Kernel configuration fragment and build script |
| `linux/rootfs/` | Debian package list, overlay files and build script |
| `emulator/` | Pinned BIOS images (v86 itself comes from npm) |
| `packaging/rootfs/` | Root file system → LXFS image packer |
| `packaging/svg/` | SVG template, runtime scripts and assembler |
| `relay/` | WISP relay and DNS-over-HTTPS endpoint |
| `website/` | Website templates, assets and generator |
| `docs/` | Documentation (also published on the website) |
| `deploy/` | nginx configuration, network and Portainer deployment scripts |
| `tests/` | Unit, Node.js boot and Playwright browser tests |
| `scripts/` | Image build and browser test runners |

Generated files (`build/`, `website/dist/`, `test-results/`) are never
committed.
