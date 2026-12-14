// Structured JSON logging without personal data: client addresses are
// replaced by a salted hash whose salt rotates every 24 hours, enough to
// correlate abuse within a day and nothing more. Terminal contents,
// payloads and destinations of allowed connections are never logged.
import { createHash, randomBytes } from "node:crypto";

let salt = randomBytes(16);
setInterval(() => { salt = randomBytes(16); }, 24 * 3600000).unref();

export const clientTag = ip =>
  createHash("sha256").update(salt).update(String(ip)).digest("hex").slice(0, 12);

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
let threshold = LEVELS.info;

export function setLevel(level) {
  threshold = LEVELS[level] ?? LEVELS.info;
}

export function log(level, event, fields = {}) {
  if ((LEVELS[level] ?? 20) < threshold) return;
  process.stdout.write(JSON.stringify({ t: new Date().toISOString(), level, event, ...fields }) + "\n");
}
