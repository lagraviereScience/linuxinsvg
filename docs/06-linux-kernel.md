# Linux kernel

## Version and source

| Item | Value |
| --- | --- |
| Version | Linux 6.8.12 (the last 6.8 stable release) |
| Source | `https://cdn.kernel.org/pub/linux/kernel/v6.x/linux-6.8.12.tar.xz` |
| SHA-256 | `19b31956d229b5b9ca5671fa1c74320179682a3d8d00fc86794114b21da86039` (pinned in the build script) |
| Architecture | `ARCH=i386`, `CONFIG_M686`, uniprocessor, no PAE, no HIGHMEM |
| Image | `bzImage`, gzip-compressed, about 1.8 MB |
| Build string | `linuxsvg@builder #1 2026-12-14` (fixed `KBUILD_BUILD_*` values) |

6.8.12 matches the reference project. It is an end-of-life series; see
[Known limitations](19-known-limitations.md) for what that means for a VM that
lives in a browser tab.

## Build

`linux/kernel/build-kernel.sh` downloads the tarball into the cache, checks
its SHA-256, then builds in a `debian:trixie-slim` container pinned by
digest:

```sh
make ARCH=i386 tinyconfig
scripts/kconfig/merge_config.sh -m .config linux/kernel/linuxsvg.config
make ARCH=i386 olddefconfig
make ARCH=i386 -j"$(nproc)" bzImage
```

The script warns about any fragment option that did not survive `olddefconfig`
(an unmet dependency), so the published configuration is the effective one.
The full resulting `.config` is written next to the image as
`build/kernel/config`, and is also readable inside the VM at
`/proc/config.gz` (`CONFIG_IKCONFIG_PROC`).

## Configuration

Starting from `tinyconfig` keeps the kernel small and fast to boot: every
enabled feature is listed, with its reason, in
[`linux/kernel/linuxsvg.config`](../linux/kernel/linuxsvg.config).

| Area | Options | Why |
| --- | --- | --- |
| Platform | `M686`, `X86_TSC`, `PCI`, `RTC_DRV_CMOS`, no `SMP`, no APIC | Matches v86's single i686 CPU; the APIC path crashes under v86 |
| Console | `SERIAL_8250`, `SERIAL_8250_CONSOLE`; no `VT`, `FB`, `DRM`, `INPUT` | The only console is `ttyS0` |
| Virtio | `VIRTIO_PCI` (+ legacy), `VIRTIO_NET` | v86's virtio devices |
| Root file system | `NET_9P`, `NET_9P_VIRTIO`, `9P_FS`; no `BLOCK` | The root is a 9p share; there are no disks |
| File systems | `PROC_FS`, `SYSFS`, `TMPFS`, `DEVTMPFS` (+ automount) | Standard Linux userspace |
| Networking | `NET`, `INET`, `UNIX`, `PACKET`; no IPv6, no netfilter | v86's virtual network is IPv4 only |
| Userspace ABI | `FUTEX`, `EPOLL`, `SIGNALFD`, `TIMERFD`, `EVENTFD`, `AIO`, `SYSVIPC`, `POSIX_MQUEUE`, `SECCOMP_FILTER`, `MEMBARRIER`, `RSEQ`, `KCMP`, `FHANDLE`, `INOTIFY_USER` | System calls that glibc, bash, APT and systemd-free Debian tools use |
| 32-bit time | `COMPAT_32BIT_TIME` | Debian i386 kept a 32-bit `time_t` (it was excluded from the 64-bit time transition), so its binaries call the 32-bit time system calls; without them `tini` failed with `ENOSYS` |
| Not built | modules, sound, USB, HID, ACPI, cgroups, namespaces, security modules, audit, debug info, CPU mitigations | Not needed in an emulator; smaller and faster |

## Boot parameters

```text
console=ttyS0,115200 tsc=reliable
root=host9p rootfstype=9p rootflags=trans=virtio,version=9p2000.L,cache=loose,msize=131072 rw
init=/usr/bin/tini -- /usr/local/sbin/linuxsvg-init
```

| Parameter | Meaning |
| --- | --- |
| `console=ttyS0,115200` | Kernel messages and the login go to the serial port |
| `tsc=reliable` | Trust the emulated TSC (no clock-source watchdog) |
| `root=host9p rootfstype=9p` | Mount the 9p share with tag `host9p` as `/` (supported for non-block root devices since Linux 6.5) |
| `trans=virtio,version=9p2000.L` | 9p over virtio with Linux extensions (permissions, symlinks, ownership) |
| `cache=loose` | Cache file data and metadata in the guest; the share has no other writer |
| `msize=131072` | 128 KiB 9p messages, fewer round trips through the emulator |
| `init=/usr/bin/tini -- …` | Start `tini` as PID 1, which runs the init script and reaps orphans |

No initramfs is used.

## Memory requirements

The boot log reports `Memory: 498564K/507512K available (2053K kernel code,
644K rwdata, 724K rodata, 216K init, 204K bss, 8948K reserved)`: 496 MiB of
low memory, no HIGHMEM needed. `free -m` reports 487 MiB in total. Measured
after `apt update` and `apt install vim`: 56 MiB used, 140 MiB of page cache,
430 MiB available.
