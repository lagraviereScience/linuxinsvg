#!/usr/bin/env python3
"""Pack a root file system tarball into an LXFS image for the SVG.

LXFS layout (all integers little-endian):

    8 bytes   magic  b"LXFS0001"
    4 bytes   header length H
    H bytes   header, UTF-8 JSON:
                {"format": 1,
                 "fs": {"version": 3, "size": N, "fsroot": [...]},  # v86 fs2json v3
                 "chunks": [[offset, compressed_len, raw_len], ...],
                 "files": {"<sha256>": [chunk, offset_in_chunk, length], ...},
                 "root": [mode, uid, gid, mtime]}          # attributes of "/"
    ...       zstd frames, one per chunk; offsets are relative to the end
              of the header.

The "fs" object is the index format that v86's 9p file system loads with
load_from_json(). Each regular file's content key is the SHA-256 of its data,
so identical files (and hard links) are stored once. File contents are
grouped, in path order, into chunks of about CHUNK_SIZE bytes and compressed
independently, so the browser only decompresses the chunks the guest reads.

Usage: pack-rootfs.py ROOTFS.tar OUTPUT.lxfs [--chunk-size BYTES] [--level N]
"""
import argparse
import hashlib
import json
import stat
import struct
import subprocess
import sys
import tarfile

MAGIC = b"LXFS0001"


def zstd(data: bytes, level: int) -> bytes:
    args = ["zstd", "-q", "-c", f"-{level}"]
    if level > 19:
        args.insert(1, "--ultra")
    return subprocess.run(args, input=data, stdout=subprocess.PIPE, check=True).stdout


def build(tar_path, chunk_size, level):
    root = {"children": {}}
    contents = {}  # sha256 -> bytes
    order = []     # sha256 in first-seen path order
    total = 0
    skipped = []
    links = []

    def node_for(path):
        parts = [p for p in path.split("/") if p not in ("", ".")]
        node = root
        for part in parts:
            node = node["children"].setdefault(part, {"children": {}})
        return node

    with tarfile.open(tar_path) as tar:
        members = tar.getmembers()
        by_name = {m.name.lstrip("./"): m for m in members}
        for m in members:
            name = m.name.lstrip("./")
            if not name:
                root.update(entry=m)
                continue
            if m.islnk():
                links.append(m)
                continue
            if m.ischr() or m.isblk() or m.isfifo():
                skipped.append(name)  # /dev is provided by devtmpfs
                continue
            node = node_for(name)
            node["entry"] = m
            if m.isfile():
                data = tar.extractfile(m).read()
                digest = hashlib.sha256(data).hexdigest()
                node["sha"] = digest
                if digest not in contents:
                    contents[digest] = data
                    order.append(digest)
            total += max(m.size, 0)
        for m in links:  # hard links become regular files sharing one blob
            target = by_name[m.linkname.lstrip("./")]
            node = node_for(m.name.lstrip("./"))
            src = node_for(target.name.lstrip("./"))
            node["entry"] = target
            node["sha"] = src["sha"]
            node["mtime_from"] = m

    def encode(name, node):
        m = node["entry"]
        mode = m.mode | {
            tarfile.DIRTYPE: stat.S_IFDIR,
            tarfile.SYMTYPE: stat.S_IFLNK,
        }.get(m.type, stat.S_IFREG)
        if m.isdir():
            target = [encode(k, v) for k, v in sorted(node["children"].items())]
            size = 0
        elif m.issym():
            target = m.linkname
            size = len(m.linkname.encode())
        else:
            target = node["sha"]
            size = m.size
        return [name, size, int(m.mtime), mode, m.uid, m.gid, target]

    fsroot = [encode(k, v) for k, v in sorted(root["children"].items())]

    chunks, files, frames, offset = [], {}, [], 0
    current, current_raw = [], 0

    def flush():
        nonlocal offset, current, current_raw
        if not current:
            return
        raw = b"".join(contents[d] for d in current)
        frame = zstd(raw, level)
        pos = 0
        for d in current:
            files[d] = [len(chunks), pos, len(contents[d])]
            pos += len(contents[d])
        chunks.append([offset, len(frame), len(raw)])
        frames.append(frame)
        offset += len(frame)
        current, current_raw = [], 0

    for digest in order:
        size = len(contents[digest])
        if current and current_raw + size > chunk_size:
            flush()
        current.append(digest)
        current_raw += size
    flush()

    r = root.get("entry")
    root_meta = [stat.S_IFDIR | (r.mode if r else 0o755), r.uid if r else 0,
                 r.gid if r else 0, int(r.mtime) if r else 0]
    header = json.dumps(
        {"format": 1,
         "root": root_meta,
         "fs": {"version": 3, "size": total, "fsroot": fsroot},
         "chunks": chunks, "files": files},
        separators=(",", ":")).encode()
    stats = {"files": sum(1 for _ in files), "raw_bytes": sum(c[2] for c in chunks),
             "compressed_bytes": offset, "chunks": len(chunks),
             "header_bytes": len(header), "skipped_device_nodes": len(skipped)}
    return MAGIC + struct.pack("<I", len(header)) + header + b"".join(frames), stats


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("tar")
    ap.add_argument("output")
    ap.add_argument("--chunk-size", type=int, default=4 << 20)
    ap.add_argument("--level", type=int, default=19)
    args = ap.parse_args()
    image, stats = build(args.tar, args.chunk_size, args.level)
    with open(args.output, "wb") as f:
        f.write(image)
    json.dump(stats, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
