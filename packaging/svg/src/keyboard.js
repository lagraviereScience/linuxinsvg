/*
 * Translate browser keyboard events to the byte sequences a VT220/xterm
 * terminal sends. SVG documents have no text input element, so the console
 * listens to keydown on the document and uses this table.
 */
"use strict";

const KEY_SEQUENCES = {
  Enter: "\r", Backspace: "\x7f", Tab: "\t", Escape: "\x1b",
  Insert: "\x1b[2~", Delete: "\x1b[3~", PageUp: "\x1b[5~", PageDown: "\x1b[6~",
  F1: "\x1bOP", F2: "\x1bOQ", F3: "\x1bOR", F4: "\x1bOS",
  F5: "\x1b[15~", F6: "\x1b[17~", F7: "\x1b[18~", F8: "\x1b[19~",
  F9: "\x1b[20~", F10: "\x1b[21~", F11: "\x1b[23~", F12: "\x1b[24~",
};
const CURSOR_KEYS = { ArrowUp: "A", ArrowDown: "B", ArrowRight: "C", ArrowLeft: "D", Home: "H", End: "F" };

/*
 * Returns the string to send, or null when the event should be left to the
 * browser (shortcuts such as Ctrl+Shift+C, or keys with no terminal meaning).
 * `ev` needs key, ctrlKey, altKey, shiftKey, metaKey and optionally
 * getModifierState; `appCursor` is the DECCKM state.
 */
function keyToSequence(ev, appCursor) {
  const key = ev.key;
  if (ev.metaKey) return null;
  const altGr = typeof ev.getModifierState === "function" && ev.getModifierState("AltGraph");
  let seq = null;
  if (CURSOR_KEYS[key]) {
    const mod = 1 + (ev.shiftKey ? 1 : 0) + (ev.altKey ? 2 : 0) + (ev.ctrlKey ? 4 : 0);
    seq = mod > 1 ? `\x1b[1;${mod}${CURSOR_KEYS[key]}` : (appCursor ? "\x1bO" : "\x1b[") + CURSOR_KEYS[key];
    return seq;
  }
  if (key === "Tab" && ev.shiftKey) return "\x1b[Z";
  if (KEY_SEQUENCES[key]) seq = KEY_SEQUENCES[key];
  else if (key.length === 1 || [...key].length === 1) {
    if (ev.ctrlKey && !altGr) {
      // Ctrl+Shift+<key> stays with the browser (copy, paste, devtools).
      if (ev.shiftKey && /^[A-Za-z]$/.test(key)) return null;
      const c = key.toUpperCase().charCodeAt(0);
      if (c >= 64 && c <= 95) seq = String.fromCharCode(c & 31);
      else if (key === " " || key === "2" || key === "@") seq = "\x00";
      else if (key === "/") seq = "\x1f";
      else return null;
    } else {
      seq = key;
    }
  } else {
    return null;
  }
  if (ev.altKey && !altGr) seq = "\x1b" + seq;
  return seq;
}
