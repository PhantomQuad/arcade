import assert from "node:assert/strict";
import { test } from "node:test";

import { createEngine } from "../src/engine.js";

// Just enough browser for the engine: listeners, a focused element, a canvas.
function setup() {
  const on = {};
  const listen = (type, fn) => (on[type] = fn);
  globalThis.window = { addEventListener: listen, removeEventListener: (type) => delete on[type] };
  globalThis.document = { addEventListener: listen, activeElement: null, hidden: false };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  const seen = [];
  const game = {
    update() {},
    draw() {},
    keydown: (e) => seen.push(`down ${e.key}`),
    keyup: (e) => seen.push(`up ${e.key}`),
    onEnter: () => seen.push("enter"),
    releaseKeys: () => seen.push("release all"),
  };
  const engine = createEngine({ canvas: { width: 480, getContext: () => ({}) }, hud: {}, factories: { g: () => game } });
  engine.bindKeyboard();
  engine.start("g");
  return { engine, on, seen, key: (type, key) => on[type]({ key, preventDefault() {} }) };
}

const button = { matches: () => true };

test("Space and Enter on a focused button stay with the button", () => {
  const { seen, key } = setup();
  document.activeElement = button;
  key("keydown", " ");
  key("keydown", "Enter");
  assert.deepEqual(seen, []);
  document.activeElement = null;
  key("keydown", " ");
  key("keydown", "Enter");
  assert.deepEqual(seen, ["down  ", "enter"]);
});

test("a locked game ignores presses but still sees releases", () => {
  const { engine, seen, key } = setup();
  engine.setLocked(true);
  key("keydown", "ArrowLeft");
  key("keydown", "Enter");
  key("keyup", "ArrowLeft");
  assert.deepEqual(seen, ["up ArrowLeft"]);
});

test("losing focus lets go of every key", () => {
  const { on, seen } = setup();
  on.blur();
  assert.deepEqual(seen, ["release all"]);
});

test("a stopped game gets no more input", () => {
  const { engine, seen, key } = setup();
  engine.stop();
  key("keydown", "ArrowLeft");
  engine.press("ArrowLeft");
  assert.deepEqual(seen, []);
});
