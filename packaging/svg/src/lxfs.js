/*
 * LXFS: read-only, content-addressed root file system image for v86.
 *
 * The image (see packaging/rootfs/pack-rootfs.py) carries a v86 fs2json v3
 * index and zstd-compressed chunks of file contents. LxfsStorage implements
 * the storage interface that v86's 9p file system calls (read, cache,
 * uncache), decompressing chunks on first access with the zstd decoder built
 * into v86's WebAssembly module, and keeping a small LRU of decoded chunks.
 *
 * This file is plain script so it can be inlined into the SVG and also
 * loaded by the Node.js test harness.
 */
"use strict";

class LxfsImage {
  constructor(bytes) {
    const magic = new TextDecoder().decode(bytes.subarray(0, 8));
    if (magic !== "LXFS0001") throw new Error("Not an LXFS image (bad magic)");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const headerLength = view.getUint32(8, true);
    const header = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + headerLength)));
    if (header.format !== 1) throw new Error("Unsupported LXFS format " + header.format);
    this.fs = header.fs;
    this.root = header.root || null; // [mode, uid, gid, mtime] of "/"
    this.chunks = header.chunks;
    this.files = header.files;
    this.data = bytes.subarray(12 + headerLength);
  }
}

class LxfsStorage {
  constructor(image, decompress, maxCachedBytes = 64 << 20) {
    this.image = image;
    this.decompress = decompress; // (rawLength, Uint8Array) => ArrayBuffer
    this.maxCachedBytes = maxCachedBytes;
    this.cachedBytes = 0;
    this.decoded = new Map(); // chunk index -> Uint8Array, in LRU order
    this.overrides = new Map(); // content key -> data handed to cache()
    this.stats = { chunkLoads: 0, bytesDecoded: 0 };
  }

  chunk(index) {
    let data = this.decoded.get(index);
    if (data) {
      this.decoded.delete(index);
    } else {
      const [offset, length, rawLength] = this.image.chunks[index];
      const frame = this.image.data.subarray(offset, offset + length);
      data = new Uint8Array(this.decompress(rawLength, frame));
      if (data.length !== rawLength) throw new Error("LXFS chunk " + index + " is corrupt");
      this.stats.chunkLoads++;
      this.stats.bytesDecoded += rawLength;
      while (this.decoded.size && this.cachedBytes + rawLength > this.maxCachedBytes) {
        const oldest = this.decoded.keys().next().value;
        this.cachedBytes -= this.decoded.get(oldest).length;
        this.decoded.delete(oldest);
      }
      this.cachedBytes += rawLength;
    }
    this.decoded.set(index, data);
    return data;
  }

  async read(key, offset, count) {
    const override = this.overrides.get(key);
    if (override) return override.subarray(offset, offset + count);
    const entry = this.image.files[key];
    if (!entry) return null;
    const [index, start, length] = entry;
    const end = start + Math.min(length, offset + count);
    // A copy, so later writes by the guest can never alias shared chunks.
    return this.chunk(index).slice(start + offset, end);
  }

  async cache(key, data) {
    this.overrides.set(key, data);
  }

  uncache(key) {
    this.overrides.delete(key);
  }
}

/* Plug the image into a v86 instance. Call after "emulator-ready". */
function mountLxfs(emulator, image) {
  const fs = emulator.fs9p;
  if (!fs) throw new Error("The emulator has no 9p file system");
  fs.storage = new LxfsStorage(image, (size, data) => emulator.zstd_decompress(size, data));
  fs.load_from_json(image.fs);
  if (image.root) {
    const [mode, uid, gid, mtime] = image.root;
    Object.assign(fs.inodes[0], { mode, uid, gid, mtime, ctime: mtime, atime: mtime });
  }
  return fs.storage;
}
