# Performance considerations

All numbers below were measured on 2026-12-15 on the project's build host:
Intel Xeon E5-2680 v4 (Broadwell, 2.4 GHz, 2016), Playwright 1.66 browsers
(Chromium 160, Firefox 162), headless, in a container without network
access. A recent desktop CPU is typically faster per core. Commands to
reproduce them are at the end of this page.

## Download size

| Item | Bytes |
| --- | --- |
| `linux.svg` on disk | 47,174,559 (45.0 MiB) |
| Transferred with HTTP gzip (`linux.svg.gz`, precompressed) | 33,513,712 (32.0 MiB) |
| Reference project's SVG, for comparison | 114,189,571 |

What the file contains:

| Resource | Bytes | Share |
| --- | --- | --- |
| Root file system image (LXFS, zstd) | 30,973,898 | 87.5% of the binaries |
| WebAssembly core (`v86.wasm`) | 1,994,187 | 5.6% |
| Linux kernel (`bzImage`) | 1,806,848 | 5.1% |
| SeaBIOS + VGA BIOS | 167,424 | 0.5% |
| Scripts (v86, xterm.js, runtime) | about 0.8 MB | |
| Base64 overhead | one third of the binaries | |

Choices that keep the file small:

| Choice | Effect |
| --- | --- |
| `minbase` Debian with 11 extra packages; no documentation, manual pages or translations | 105 MB root tree |
| zstd level 19 in 4 MiB chunks instead of one gzip stream | 31 MB instead of 41 MB |
| Content deduplication (identical files and hard links stored once) | Small but free |
| `tinyconfig`-based kernel, no modules, no initramfs | 1.8 MB instead of about 10 MB for a general kernel |
| zstd decoder taken from `v86.wasm` instead of shipping one | No extra code |
| Production-only v86 build (`v86.wasm`, not the 12 MB debug build) | |

## Boot time

Median of three runs, from navigation to the shell prompt, networking off,
file loaded from disk:

| Milestone | Chromium | Firefox |
| --- | --- | --- |
| Resources decoded and verified | 0.70 s | 1.32 s |
| Emulator ready | 0.76 s | 1.45 s |
| First serial output (kernel starting) | 1.34 s | 1.97 s |
| Shell prompt | **6.0 s** | **6.2 s** |

The kernel reaches userspace about one second (emulated) after it starts;
most of the remaining time is the userspace: `agetty`, `login` with PAM and
`bash` reading its profile, each loading glibc and its libraries through the
emulated MMU and the 9p file system. Booting to the shell decodes 20 of the
27 root file system chunks (77 MB of the 104 MB).

Over the Internet, add the download: about 32 MB once, then served from the
browser cache for an hour.

## Responsiveness

| Measure | Chromium | Firefox |
| --- | --- | --- |
| Longest main-thread task during boot | 153–162 ms (2 tasks over 50 ms) | not reported (no Long Tasks API) |
| CPU time used to reach the shell (all browser processes) | 27–30 CPU s | 11–12 CPU s |
| CPU use while idle at the prompt | 2–4% of one core | 6–9% of one core |

Decoding runs in slices that yield to the browser between 1 MiB parts, so
the status screen keeps updating. Chromium's high CPU total during boot comes
from its background WebAssembly compiler threads optimising the code v86's
JIT generates; it does not block the page. When the guest is idle, its kernel
halts the CPU and v86 sleeps.

## Throughput

| Workload | Chromium | Firefox |
| --- | --- | --- |
| `for i in $(seq 1 200); do ls /usr/bin >/dev/null; done` | 15.0 s | 16.1 s |
| `apt update` (through the production relay) | 77 s | 101 s |
| `apt install -y vim` (about 10 MB of packages) | 72 s | 90 s |

Every process creation costs tens of milliseconds of emulated work (`fork`,
`execve`, dynamic linking), so shell loops are the slowest workload. APT's
time is dominated by parsing package lists in the emulated CPU, not by the
download.

## Memory

| Measure | Chromium | Firefox |
| --- | --- | --- |
| Resident memory, all browser processes, idle at the prompt | 688 MiB | 974 MiB |
| Largest single process (the tab's renderer or content process) | 361 MiB | 389 MiB |
| Guest view (`free -m` after `apt install vim`) | 487 MiB total, 56 MiB used, 140 MiB cache | same |

The guest's 512 MiB are reserved in the WebAssembly memory but only touched
pages become resident. JavaScript holds the decoded resources (35 MiB) and at
most 64 MiB of decompressed root file system chunks. Files written by the
guest are held in memory until the tab closes.

## Reproducing

```sh
ENGINE=chromium RUNS=3 scripts/benchmark.sh   # tests/perf/benchmark.mjs
ENGINE=firefox  RUNS=3 scripts/benchmark.sh
SVG_URL=https://linuxsvg.lagraviere.science/linux.svg scripts/test-browser.sh tests/browser/network.spec.mjs
```

The benchmark reads CPU and memory from `/proc` for the browser's processes
inside the container; the network test attaches per-step timings to its
report.
