const SWIPE_THRESHOLD = 24;

export function bindDeck(deck, engine) {
  const buttons = deck.querySelectorAll("[data-key]");
  buttons.forEach((btn) => {
    const key = btn.dataset.key;
    const start = (e) => {
      e.preventDefault();
      engine.press(key);
      btn.classList.add("is-pressed");
    };
    const end = (e) => {
      e.preventDefault();
      engine.release(key);
      btn.classList.remove("is-pressed");
    };
    btn.addEventListener("pointerdown", start);
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointercancel", end);
    btn.addEventListener("pointerleave", end);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  });
}

export function bindScreenTap(screen, engine, { allowSwipe = () => false } = {}) {
  let touchStart = null;

  screen.addEventListener("pointerdown", (e) => {
    touchStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  });

  screen.addEventListener("pointerup", (e) => {
    if (!touchStart) return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    const dist = Math.hypot(dx, dy);

    if (allowSwipe() && dist > SWIPE_THRESHOLD) {
      const key =
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0
            ? "ArrowRight"
            : "ArrowLeft"
          : dy > 0
            ? "ArrowDown"
            : "ArrowUp";
      engine.press(key);
    } else if (dist < SWIPE_THRESHOLD) {
      engine.onEnter();
    }
    touchStart = null;
  });
}
