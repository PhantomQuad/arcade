export function createEngine({ canvas, hud, factories }) {
  const ctx = canvas.getContext("2d");
  const size = canvas.width;

  let current = null;
  let currentKey = null;
  let running = false;
  let paused = false;
  let locked = false;
  let last = 0;
  let rafId = null;

  function loop(now) {
    if (!running) return;
    // The first frame can be stamped slightly before start(), so never go below 0.
    const dt = Math.max(0, Math.min(48, now - last));
    last = now;
    if (!paused && current) {
      current.update(dt);
      current.draw(ctx);
    }
    rafId = requestAnimationFrame(loop);
  }

  function start(key) {
    currentKey = key;
    current = factories[key]({ size, hud });
    running = true;
    paused = false;
    last = performance.now();
    current.draw(ctx);
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    current = null;
    currentKey = null;
  }

  function setPaused(v) {
    paused = v;
    // A key let go while the page is hidden never sends its keyup.
    if (v) current?.releaseKeys?.();
  }

  function setLocked(v) {
    locked = v;
  }

  function press(key) {
    if (locked) return;
    current?.keydown?.({ key, preventDefault() {} });
  }
  // Releases always get through, or a key held at game over stays stuck down.
  function release(key) {
    current?.keyup?.({ key });
  }
  function onEnter() {
    if (locked) return;
    current?.onEnter?.();
  }

  const INTERACTIVE = "button, a[href], input, select, textarea, [contenteditable]";

  function keydownHandler(e) {
    if (!current || locked) return;
    if (e.key === "Enter") {
      const active = document.activeElement;
      if (active && active !== canvas && active.matches?.(INTERACTIVE)) return;
      e.preventDefault();
      current.onEnter?.();
      return;
    }
    // Space presses a focused button, so leave it alone there.
    if (e.key === " " && document.activeElement?.matches?.(INTERACTIVE)) return;
    current.keydown?.(e);
  }
  function keyupHandler(e) {
    current?.keyup?.(e);
  }

  function bindKeyboard() {
    window.addEventListener("keydown", keydownHandler);
    window.addEventListener("keyup", keyupHandler);
  }
  function unbindKeyboard() {
    window.removeEventListener("keydown", keydownHandler);
    window.removeEventListener("keyup", keyupHandler);
  }

  document.addEventListener("visibilitychange", () => setPaused(document.hidden));
  window.addEventListener("blur", () => setPaused(true));
  window.addEventListener("focus", () => setPaused(false));

  return {
    start,
    stop,
    press,
    release,
    onEnter,
    setLocked,
    bindKeyboard,
    unbindKeyboard,
    get currentKey() {
      return currentKey;
    },
  };
}
