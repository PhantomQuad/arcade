const DEFAULTS = {
  life: 900,
  rise: 20,
  size: 12,
  weight: 700,
  hold: 0.55,
};

function easeOutQuad(t) {
  return 1 - (1 - t) * (1 - t);
}

export function createPopups() {
  let items = [];

  return {
    spawn(x, y, text, color, opts = {}) {
      items.push({ ...DEFAULTS, ...opts, x, y, text, color, age: 0 });
    },
    clear() {
      items = [];
    },
    update(dt) {
      for (const p of items) p.age += dt;
      items = items.filter((p) => p.age < p.life);
    },
    draw(ctx) {
      if (items.length === 0) return;
      const maxX = ctx.canvas.width;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const p of items) {
        const t = Math.min(1, p.age / p.life);
        const alpha = t <= p.hold ? 1 : 1 - (t - p.hold) / (1 - p.hold);
        const half = (p.text.length * p.size * 0.6) / 2;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `${p.weight} ${p.size}px 'JetBrains Mono', monospace`;
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, Math.max(half + 2, Math.min(maxX - half - 2, p.x)), p.y - p.rise * easeOutQuad(t));
      }
      ctx.restore();
    },
  };
}
