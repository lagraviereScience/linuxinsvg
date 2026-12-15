# Boot process

![Boot sequence](diagrams/boot-sequence.svg)

## Stage by stage

| Stage | Component | What happens | Median time (Chromium, test host) |
| --- | --- | --- | --- |
| Parse + unpack | Browser, `app.js` | Parse the 47 MB XML document, decode Base64 into five buffers, verify SHA-256 | 0.7 s from navigation |
| Emulator | v86 | Compile `v86.wasm`, create devices, load the LXFS index | 0.06 s |
| Firmware | SeaBIOS | POST, then v86 hands over to the kernel's 32-bit entry point | 0.6 s until the first serial output |
| Kernel | Linux | Decompress, set up memory, probe PCI, mount 9p root, start init | about 1 s |
| Init + login | `linuxsvg-init`, `agetty`, `login`, `bash` | Mounts, `lo`/`eth0`, automatic root login, profile, prompt | about 3.5 s; shell at 6.0 s |

The browser tests record these timings; see
[Performance considerations](12-performance-considerations.md).

## The init script

`/usr/local/sbin/linuxsvg-init` replaces systemd, which is not installed: a
service manager would add tens of seconds of emulated work and nothing a
single-user serial console needs. It:

1. mounts the pseudo file systems the kernel did not mount;
2. sets the host name and limits kernel console messages to warnings
   (`dmesg -n 4`) so they do not overwrite the shell;
3. brings up `lo` and, when the virtual network card exists, `eth0` with
   `192.168.86.100/24` and a default route via `192.168.86.1`;
4. writes a one-line banner with the kernel and Debian versions;
5. runs `agetty --autologin root` on `ttyS0` with `TERM=xterm-256color`, in a
   loop, so `exit` or Ctrl+D starts a new login.

`tini` is PID 1. It starts the init script and reaps orphaned processes,
which a shell running as PID 1 would leave as zombies.

## The terminal size

A serial line cannot report a window size, so the profile runs
`stty cols 80 rows 24`, matching the 80×24 console drawn by the SVG.
Full-screen programs (vim, nano, less, top) then lay out correctly.

## Shutdown

There is nothing to shut down: the VM's state is in memory. *Restart* in the
toolbar destroys the emulator and boots a new one from the same embedded,
unmodified image; closing the tab discards everything.
