# x86 emulation

## The emulated PC

| Device | Model | Used by the guest |
| --- | --- | --- |
| CPU | 32-bit x86 reported as family 6 model 7 ("Pentium III (Katmai)") with CMOV, MMX, SSE, SSE2, SSE3, POPCNT and RDRAND (`/proc/cpuinfo`) | yes |
| Memory | 512 MiB | yes |
| Firmware | SeaBIOS, Bochs VGA BIOS | boot only |
| Interrupts and timers | 8259 PIC, 8254 PIT, CMOS RTC | yes |
| Serial port | 16550A UART at 0x3f8 (`ttyS0`) | console |
| File sharing | virtio-9p (PCI 1af4:1049), mount tag `host9p` | root file system |
| Network | virtio-net (when networking is on) | `eth0` |
| Display | Bochs VGA | not used by the kernel (no console driver) |
| Disk controllers | IDE, floppy | present but no media; not used |

The kernel's view of the PCI bus is printed at boot (`dmesg | grep pci`).

## Why 32-bit

v86 emulates a 32-bit processor; it has no long mode. Debian 13 still
publishes complete i386 package archives (it only dropped the i386 kernel and
installer images), so a 32-bit Debian userspace is available, and this
project builds the 32-bit kernel itself.

## Why there is no APIC

v86 exposes a local APIC and an IO-APIC and describes them in an MP table.
A uniprocessor kernel built with `X86_UP_IOAPIC` crashed while reprogramming
the IO-APIC ID that table reports (a NULL pointer dereference during
`setup_IO_APIC`). The kernel therefore uses the legacy 8259 PIC and the PIT,
which v86 emulates faithfully and which are sufficient for one CPU.

## Timekeeping

The RTC is initialised from the host clock, so the guest's date is correct,
which TLS certificate validation and APT need. The TSC runs at a nominal
1 GHz; `tsc=reliable` on the kernel command line stops the kernel's clock
watchdog from flagging it as unstable, because the emulator's TSC rate
varies with load.

## Speed

Performance depends on the host CPU and the browser. On the test host (a
2016 Xeon) the kernel reaches userspace about 1 second after it starts and the
shell prompt appears about 5 seconds after the emulator starts; see
[Performance considerations](12-performance-considerations.md) for the
measurements and their method.
