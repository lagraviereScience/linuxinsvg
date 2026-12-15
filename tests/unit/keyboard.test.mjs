import { test } from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load-script.mjs";

const { keyToSequence } = loadScript("packaging/svg/src/keyboard.js", ["keyToSequence"]);
const key = (k, mods = {}) => ({ key: k, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });

test("printable characters pass through", () => {
  assert.equal(keyToSequence(key("a")), "a");
  assert.equal(keyToSequence(key("A", { shiftKey: true })), "A");
  assert.equal(keyToSequence(key("é")), "é");
  assert.equal(keyToSequence(key("€")), "€");
});

test("editing keys map to VT sequences", () => {
  assert.equal(keyToSequence(key("Enter")), "\r");
  assert.equal(keyToSequence(key("Backspace")), "\x7f");
  assert.equal(keyToSequence(key("Tab")), "\t");
  assert.equal(keyToSequence(key("Tab", { shiftKey: true })), "\x1b[Z");
  assert.equal(keyToSequence(key("Delete")), "\x1b[3~");
  assert.equal(keyToSequence(key("F1")), "\x1bOP");
  assert.equal(keyToSequence(key("F12")), "\x1b[24~");
});

test("cursor keys follow DECCKM and modifiers", () => {
  assert.equal(keyToSequence(key("ArrowUp"), false), "\x1b[A");
  assert.equal(keyToSequence(key("ArrowUp"), true), "\x1bOA");
  assert.equal(keyToSequence(key("ArrowRight", { ctrlKey: true })), "\x1b[1;5C");
  assert.equal(keyToSequence(key("Home")), "\x1b[H");
});

test("Ctrl and Alt combinations", () => {
  assert.equal(keyToSequence(key("c", { ctrlKey: true })), "\x03");
  assert.equal(keyToSequence(key("d", { ctrlKey: true })), "\x04");
  assert.equal(keyToSequence(key("[", { ctrlKey: true })), "\x1b");
  assert.equal(keyToSequence(key(" ", { ctrlKey: true })), "\x00");
  assert.equal(keyToSequence(key("b", { altKey: true })), "\x1bb");
});

test("browser shortcuts are left alone", () => {
  assert.equal(keyToSequence(key("c", { ctrlKey: true, shiftKey: true })), null);
  assert.equal(keyToSequence(key("v", { metaKey: true })), null);
  assert.equal(keyToSequence(key("Shift", { shiftKey: true })), null);
  assert.equal(keyToSequence(key("CapsLock")), null);
});

test("AltGr characters are not treated as Ctrl+Alt", () => {
  const ev = key("@", { ctrlKey: true, altKey: true });
  ev.getModifierState = m => m === "AltGraph";
  assert.equal(keyToSequence(ev), "@");
});
