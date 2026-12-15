# Building the project locally

## Requirements

| Tool | Version used | Purpose |
| --- | --- | --- |
| Linux on x86-64 | Debian 13 | i386 binaries in the root file system build run natively |
| Docker | 29.10 | Kernel and root file system builds, browser tests, images |
| Node.js | 22 | SVG and website builds, tests, relay |
| Python | 3.11 or later | Root file system packer |
| zstd | 1.5 | Root file system compression |
| GNU Make, curl, git, xmllint (optional) | | |

About 4 GB of free disk space and 8 GB of RAM are enough. The kernel build
uses all CPU cores.

## Steps

```sh
git clone git@github.com:lagraviereScience/linuxinsvg.git
cd linuxinsvg
make deps        # npm ci for the build tools and the relay
make bios        # SeaBIOS + VGA BIOS, checked against emulator/bios.lock
make kernel      # Linux 6.8.12 → build/kernel/bzImage     (about 4 min)
make rootfs      # Debian 13.8 i386 → build/rootfs/rootfs.tar (5–15 min)
make image       # rootfs.tar → build/rootfs/rootfs.lxfs   (about 45 s)
make svg         # → build/svg/linux.svg + manifest.json
make site        # → website/dist/
```

`make all` runs the build steps in order. Downloads (the kernel tarball) are
cached in `build/cache/`; set `CACHE=/some/dir` to keep them elsewhere.

## Testing

```sh
make test          # unit tests, SVG artifact checks, relay tests (seconds)
make test-boot     # boot the VM under Node.js and run commands (about 10 s)
make test-browser  # Chromium, Firefox and WebKit, file:// (about 2 min)
SVG_URL=https://linuxsvg.lagraviere.science/linux.svg \
  scripts/test-browser.sh tests/browser/network.spec.mjs   # networking, APT
```

`tests/boot/node-boot.mjs` accepts commands as arguments and can attach to a
local relay:

```sh
(cd relay && PORT=8090 ALLOWED_ORIGINS=none node src/server.js) &
RELAY=wisp://127.0.0.1:8090/wisp/ DOH_HTTP=http://127.0.0.1:8090 \
  node tests/boot/node-boot.mjs "apt update" "apt install -y vim"
```

## Trying the result

Open `build/svg/linux.svg` in a browser, or serve the website:

```sh
make images
docker run --rm -p 127.0.0.1:8080:8080 --read-only --tmpfs /tmp linuxinsvg-web:latest
```

and visit `http://127.0.0.1:8080/`. Networking from a locally served copy
still uses the production relay unless you pass `#relay=` and `#doh=`.

## Where the large artifact lives

`linux.svg` is generated, never committed: at 47 MB it would bloat the Git
history with every rebuild, and Git LFS would add a dependency for no gain,
since the file is fully reproducible from the repository. Releases are kept
in the deployment's artifact directory and served by the website; the image
build copies it from `build/svg/`.
