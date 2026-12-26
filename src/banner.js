const CLEAR_STYLE = {
  tint: "rgba(8, 8, 12, 0.78)",
  accent: "#f2fbff",
  subColor: "#cac3b3",
  edge: null,
};

const GAME_OVER_STYLE = {
  tint: "rgba(28, 6, 10, 0.9)",
  accent: "#ff4d5e",
  subColor: "#f2dfe1",
  edge: "#ff4d5e",
};

export function drawBanner(ctx, size, line1, line2, opts = {}) {
  const { tint, accent, subColor, edge, line3 = null } = { ...CLEAR_STYLE, ...opts };
  const h = line3 ? 112 : 84;
  const top = Math.round(size / 2 - h / 2);

  ctx.save();
  ctx.fillStyle = tint;
  ctx.fillRect(0, top, size, h);
  if (edge) {
    ctx.fillStyle = edge;
    ctx.fillRect(0, top, size, 2);
    ctx.fillRect(0, top + h - 2, size, 2);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  let y = top + 36;
  ctx.font = "700 25px 'JetBrains Mono', monospace";
  ctx.fillStyle = accent;
  ctx.fillText(line1, size / 2, y);

  if (line2) {
    y += 26;
    ctx.font = "400 14px 'JetBrains Mono', monospace";
    ctx.fillStyle = subColor;
    ctx.fillText(line2, size / 2, y);
  }
  if (line3) {
    y += 22;
    ctx.font = "400 12px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#8f8a7e";
    ctx.fillText(line3, size / 2, y);
  }
  ctx.restore();
}

export function drawGameOverBanner(ctx, size, { title, stat, hint = "Enter to retry" }) {
  drawBanner(ctx, size, title, stat, { ...GAME_OVER_STYLE, line3: hint });
}
