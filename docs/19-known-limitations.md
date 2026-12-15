# Known limitations

## The virtual machine

- **Speed.** Every guest instruction is emulated. Interactive commands take
  from a fraction of a second to a few seconds; `apt update` and
  `apt install vim` take minutes ([Performance considerations](12-performance-considerations.md)).
- **32-bit, single CPU, 512 MiB.** Software that needs x86-64, several cores
  or more memory does not run. Debian i386 packages are available for most
  of the archive, but not all.
- **No persistence.** Changes are kept in the tab's memory and lost on
  restart, reload or close. There is no way to save or export the machine's
  state.
- **No graphics or sound.** The console is a serial terminal; there is no X
  server, framebuffer or audio device.
- **No systemd.** The init script is minimal; services that require systemd
  do not start, and `systemctl` is not installed.
- **Kernel 6.8.12 is end of life.** The 6.8 series no longer receives
  security fixes. The kernel runs inside an emulator inside a browser sandbox,
  with no hardware or host access, so the practical impact is small, but it
  is not a kernel to rely on. The version matches the reference project.
- **Serial console size.** The terminal is fixed at 80×24.

## Networking

- Outbound TCP to public IPv4 addresses on ports 80 and 443 only. No SSH,
  SMTP, IRC, `git://`, database ports, UDP (other than DNS) or ICMP to the
  Internet. `ping` answers instantly for any address because v86's virtual
  router replies itself.
- No inbound connections; nothing in the VM can be reached from outside.
- No IPv6.
- Bandwidth is throttled (4 MiB/s, 1 GiB per session) and sessions are limited
  (3 per client address); shared or corporate networks behind one address
  share these limits.
- Because v86 completes TCP handshakes locally, a connection the relay
  refuses appears to the guest as one that connects and closes immediately,
  rather than as "connection refused".
- Plain-HTTP traffic (including Debian's default mirror URLs) passes through
  the relay unencrypted; the relay does not record it, and APT verifies
  signatures, but users who care can use `https://` URLs.
- Networking depends on this deployment's relay. A copy of the file keeps
  working offline, without networking, indefinitely.

## Browsers and devices

- Desktop browsers only in practice: SVG documents cannot open a mobile
  software keyboard.
- Safari on macOS was not tested (the WebKit engine was, on Linux).
- Some browsers offer to download `.svg` files opened from disk rather than
  displaying them; open them with *File → Open*.

## Compared with the reference

| Characteristic | Reference | Linux in SVG |
| --- | --- | --- |
| Kernel | 6.8.12, prebuilt (v86 buildroot image) | 6.8.12, built from kernel.org sources |
| Debian | 13.8 | 13.8 |
| File size | 114 MB | 47 MB |
| Networking | Third-party public WISP relay or `fetch()` | Own restricted relay and DoH endpoint |
