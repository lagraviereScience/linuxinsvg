// WISP v1 framing (https://github.com/MercuryWorkshop/wisp-protocol).
// Frame: type u8, stream id u32 LE, payload.
export const CONNECT = 0x01;
export const DATA = 0x02;
export const CONTINUE = 0x03;
export const CLOSE = 0x04;

export const STREAM_TCP = 0x01;

// Close reasons from the protocol specification.
export const REASON = {
  unspecified: 0x01,
  voluntary: 0x02,
  networkError: 0x03,
  invalid: 0x41,
  unreachable: 0x42,
  timeout: 0x43,
  refused: 0x44,
  tcpTimeout: 0x47,
  blocked: 0x48,
  throttled: 0x49,
};

export function parseFrame(buf) {
  if (buf.length < 5) throw new Error("short frame");
  const type = buf[0];
  const streamId = buf.readUInt32LE(1);
  const payload = buf.subarray(5);
  switch (type) {
    case CONNECT: {
      if (payload.length < 3) throw new Error("short CONNECT");
      return { type, streamId, streamType: payload[0], port: payload.readUInt16LE(1),
        host: payload.subarray(3).toString("utf8") };
    }
    case DATA:
      return { type, streamId, data: payload };
    case CONTINUE:
      if (payload.length < 4) throw new Error("short CONTINUE");
      return { type, streamId, buffer: payload.readUInt32LE(0) };
    case CLOSE:
      if (payload.length < 1) throw new Error("short CLOSE");
      return { type, streamId, reason: payload[0] };
    default:
      return { type, streamId };
  }
}

function header(type, streamId, length) {
  const buf = Buffer.allocUnsafe(5 + length);
  buf[0] = type;
  buf.writeUInt32LE(streamId, 1);
  return buf;
}

export function connectFrame(streamId, port, host, streamType = STREAM_TCP) {
  const name = Buffer.from(host, "utf8");
  const buf = header(CONNECT, streamId, 3 + name.length);
  buf[5] = streamType;
  buf.writeUInt16LE(port, 6);
  name.copy(buf, 8);
  return buf;
}

export function dataFrame(streamId, data) {
  const buf = header(DATA, streamId, data.length);
  data.copy ? data.copy(buf, 5) : buf.set(data, 5);
  return buf;
}

export function continueFrame(streamId, remaining) {
  const buf = header(CONTINUE, streamId, 4);
  buf.writeUInt32LE(remaining, 5);
  return buf;
}

export function closeFrame(streamId, reason) {
  const buf = header(CLOSE, streamId, 1);
  buf[5] = reason;
  return buf;
}
