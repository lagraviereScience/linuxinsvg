# Third-party notices

The same text is embedded in every `linux.svg` as an XML comment. See
[docs/20-dependencies-and-licensing.md](docs/20-dependencies-and-licensing.md) for corresponding source.

```text
Linux in SVG — third-party notices

This file is embedded in every linux.svg. The project's own code is MIT
licensed (see LICENSE in https://github.com/lagraviereScience/linuxinsvg).
linux.svg also contains the following third-party software.

------------------------------------------------------------------------------
v86 0.5.494 (libv86.js, v86.wasm) — https://github.com/copy/v86
------------------------------------------------------------------------------
Copyright (c) 2012, The v86 contributors
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

------------------------------------------------------------------------------
@xterm/headless 6.0.0 — https://github.com/xtermjs/xterm.js
------------------------------------------------------------------------------
Copyright (c) 2017-2019, The xterm.js authors (https://github.com/xtermjs/xterm.js)
Copyright (c) 2014-2016, SourceLair Private Company (https://www.sourcelair.com)
Copyright (c) 2012-2013, Christopher Jeffrey (https://github.com/chjj/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

------------------------------------------------------------------------------
SeaBIOS and the VGA BIOS (seabios.bin, vgabios.bin) — LGPL-3.0
------------------------------------------------------------------------------
Binaries from the v86 repository, commit
3d290f2fcdde31e41a70374fc87fc6ba19bc6849 (directory bios/), built from SeaBIOS
(https://www.seabios.org/, git https://review.coreboot.org/seabios.git). The
v86 repository documents the configuration used. Source: the SeaBIOS
repository above, and the v86 repository at that commit.

------------------------------------------------------------------------------
Linux 6.8.12 (bzImage) — GPL-2.0-only
------------------------------------------------------------------------------
Copyright the Linux kernel contributors. Corresponding source: the unmodified
release tarball https://cdn.kernel.org/pub/linux/kernel/v6.x/linux-6.8.12.tar.xz
(SHA-256 19b31956d229b5b9ca5671fa1c74320179682a3d8d00fc86794114b21da86039)
plus the configuration fragment and build script in linux/kernel/ of
https://github.com/lagraviereScience/linuxinsvg. The effective configuration
is available inside the VM at /proc/config.gz.

------------------------------------------------------------------------------
Debian GNU/Linux 13.8 (root file system)
------------------------------------------------------------------------------
Unmodified binary packages from the Debian archive, as of snapshot
20261213T000000Z. Each package's licence is in
/usr/share/doc/<package>/copyright inside the VM. Corresponding source for
every package version: https://snapshot.debian.org/ (for example
"apt source <package>" against the snapshot, or the package's page on
https://snapshot.debian.org/package/<source-package>/). The list of
packages and versions is printed by "dpkg -l" inside the VM. Debian is a
registered trademark of Software in the Public Interest, Inc.; this project
is not affiliated with Debian.
```
