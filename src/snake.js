import { sound } from "./sound.js";
import { drawBanner, drawGameOverBanner } from "./banner.js";

const GRID = 20;
const BG = "#0a0e0a";
const GRID_LINE = "#131a13";
const HEAD_COLOR = "#5dffa0";
const BODY_FROM = "#3ddb7a";
const BODY_TO = "#1b7a41";
const APPLE_COLOR = "#ff3b4a";
const APPLE_HIGHLIGHT = "#ff8a8a";
const LEAF_COLOR = "#5dffa0";
const WALL_COLOR = "#4c5c68";
const APPLES_PER_STAGE = 8;

const STAGES = [
  { name: "Open floor", border: false, walls: [], start: { x: 10, y: 10, dir: { x: 1, y: 0 } }, tickMs: 130 },
  { name: "The perimeter", border: true, walls: [], start: { x: 10, y: 10, dir: { x: 1, y: 0 } }, tickMs: 122 },
  {
    name: "Firewalls",
    border: false,
    walls: [
      { x: 2, y: 6, w: 7, h: 1 },
      { x: 11, y: 6, w: 7, h: 1 },
      { x: 2, y: 14, w: 7, h: 1 },
      { x: 11, y: 14, w: 7, h: 1 },
    ],
    start: { x: 10, y: 10, dir: { x: 1, y: 0 } },
    tickMs: 116,
  },
  {
    name: "Server racks",
    border: false,
    walls: [
      { x: 4, y: 2, w: 1, h: 6 },
      { x: 9, y: 12, w: 1, h: 5 },
      { x: 14, y: 2, w: 1, h: 6 },
      { x: 16, y: 12, w: 1, h: 5 },
    ],
    start: { x: 10, y: 17, dir: { x: 1, y: 0 } },
    tickMs: 110,
  },
  {
    name: "The cross",
    border: false,
    walls: [
      { x: 9, y: 4, w: 2, h: 12 },
      { x: 4, y: 9, w: 12, h: 2 },
    ],
    start: { x: 3, y: 3, dir: { x: 1, y: 0 } },
    tickMs: 104,
  },
  {
    name: "Chicanes",
    border: true,
    walls: [
      { x: 3, y: 5, w: 4, h: 1 },
      { x: 13, y: 5, w: 4, h: 1 },
      { x: 3, y: 10, w: 4, h: 1 },
      { x: 13, y: 10, w: 4, h: 1 },
      { x: 3, y: 15, w: 4, h: 1 },
      { x: 13, y: 15, w: 4, h: 1 },
    ],
    start: { x: 10, y: 10, dir: { x: 1, y: 0 } },
    tickMs: 98,
  },
  {
    name: "The airlock",
    border: true,
    walls: [
      { x: 10, y: 1, w: 1, h: 8 },
      { x: 10, y: 11, w: 1, h: 8 },
    ],
    start: { x: 4, y: 10, dir: { x: 1, y: 0 } },
    tickMs: 92,
  },
  {
    name: "The maze rack",
    border: true,
    walls: [
      { x: 5, y: 2, w: 1, h: 5 },
      { x: 5, y: 10, w: 1, h: 5 },
      { x: 14, y: 2, w: 1, h: 5 },
      { x: 14, y: 10, w: 1, h: 5 },
      { x: 8, y: 8, w: 4, h: 1 },
      { x: 8, y: 14, w: 4, h: 1 },
    ],
    start: { x: 2, y: 17, dir: { x: 1, y: 0 } },
    tickMs: 84,
  },
];

function stageConfig(stage) {
  const base = STAGES[(stage - 1) % STAGES.length];
  const loop = Math.floor((stage - 1) / STAGES.length);
  return { ...base, tickMs: Math.max(60, base.tickMs - loop * 6) };
}

function isWallCell(cfg, x, y) {
  return cfg.walls.some((w) => x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h);
}

export function createSnakeGame({ size, hud }) {
  const cell = size / GRID;
  let snake, prevSnake, dir, nextDir, food, score, alive, tickAcc, tickMs, eatenPulse;
  let stage, cfg, apples, cleared, overTitle;

  function placeFood() {
    let pos;
    do {
      pos = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    } while (snake.some((s) => s.x === pos.x && s.y === pos.y) || isWallCell(cfg, pos.x, pos.y));
    food = pos;
  }

  function setupStage() {
    cfg = stageConfig(stage);
    const start = cfg.start;
    dir = { ...start.dir };
    nextDir = dir;
    snake = [
      { x: start.x, y: start.y },
      { x: start.x - dir.x, y: start.y - dir.y },
      { x: start.x - dir.x * 2, y: start.y - dir.y * 2 },
    ];
    prevSnake = snake.map((s) => ({ ...s }));
    tickAcc = 0;
    tickMs = cfg.tickMs;
    apples = 0;
    cleared = false;
    placeFood();
    hud.setLevel?.(stage);
    hud.setMessage(`Stage ${stage}: ${cfg.name}.`);
  }

  function reset() {
    hud.newRun?.();
    score = 0;
    stage = 1;
    alive = true;
    eatenPulse = 0;
    hud.setScore(score);
    setupStage();
    hud.setMessage("Queue jobs. Don't let the pipeline cross itself.");
  }

  function nextStage() {
    stage += 1;
    alive = true;
    setupStage();
  }

  function gameOver(title, message) {
    if (!alive) return;
    alive = false;
    overTitle = title;
    sound.gameOver();
    hud.setMessage(message);
    hud.gameOver?.({ score, level: stage });
  }

  function keydown(e) {
    const map = {
      ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 }, W: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 }, S: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 }, A: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 }, D: { x: 1, y: 0 },
    };
    const d = map[e.key];
    if (!d) return;
    if (d.x === -dir.x && d.y === -dir.y) return;
    nextDir = d;
    e.preventDefault();
  }

  function update(dt) {
    if (!alive || cleared) return;
    if (eatenPulse > 0) eatenPulse = Math.max(0, eatenPulse - dt);

    tickAcc += dt;
    if (tickAcc < tickMs) return;
    tickAcc = 0;
    dir = nextDir;

    prevSnake = snake.map((s) => ({ ...s }));

    let hx = snake[0].x + dir.x;
    let hy = snake[0].y + dir.y;
    if (cfg.border) {
      if (hx < 0 || hx >= GRID || hy < 0 || hy >= GRID) {
        gameOver("HIT THE PERIMETER", "Pipeline hit the perimeter. Press Enter to retry.");
        return;
      }
    } else {
      hx = (hx + GRID) % GRID;
      hy = (hy + GRID) % GRID;
    }
    const head = { x: hx, y: hy };
    // The tail cell is vacated this same tick unless the move eats food (no
    // pop that tick), so it must be excluded from self-collision - otherwise
    // a legal move into the cell the tail is leaving reads as a crash.
    const willEat = head.x === food.x && head.y === food.y;
    const body = willEat ? snake : snake.slice(0, -1);

    if (isWallCell(cfg, head.x, head.y) || body.some((s) => s.x === head.x && s.y === head.y)) {
      gameOver("PIPELINE CRASHED", "Pipeline consumed itself. Press Enter to retry.");
      return;
    }

    snake.unshift(head);
    if (willEat) {
      score += 10;
      apples += 1;
      hud.setScore(score);
      sound.eat();
      eatenPulse = 220;
      if (apples >= APPLES_PER_STAGE) {
        cleared = true;
        score += 25 * stage;
        hud.setScore(score);
        sound.clear();
        hud.setMessage(`Stage ${stage} queued. Enter for stage ${stage + 1}.`);
        return;
      }
      hud.setMessage(`Stage ${stage}: ${apples}/${APPLES_PER_STAGE} queued.`);
      placeFood();
    } else {
      snake.pop();
    }
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function segmentPos(i) {
    const curr = snake[i];
    const prev = prevSnake[i] ?? prevSnake.at(-1);
    const t = Math.min(1, tickAcc / tickMs);
    let dx = curr.x - prev.x;
    let dy = curr.y - prev.y;
    if (Math.abs(dx) > 1) dx = 0;
    if (Math.abs(dy) > 1) dy = 0;
    return {
      x: (prev.x + dx * t + GRID) % GRID,
      y: (prev.y + dy * t + GRID) % GRID,
    };
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function lerpColor(from, to, t) {
    const a = hexToRgb(from);
    const b = hexToRgb(to);
    const r = Math.round(lerp(a[0], b[0], t));
    const g = Math.round(lerp(a[1], b[1], t));
    const bl = Math.round(lerp(a[2], b[2], t));
    return `rgb(${r},${g},${bl})`;
  }

  function draw(ctx) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }

    ctx.fillStyle = WALL_COLOR;
    cfg.walls.forEach((w) => {
      ctx.fillRect(w.x * cell, w.y * cell, w.w * cell, w.h * cell);
    });
    if (cfg.border) {
      ctx.strokeStyle = WALL_COLOR;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, size - 4, size - 4);
    }

    const pulse = eatenPulse > 0 ? 1 + 0.25 * (eatenPulse / 220) : 1;
    ctx.fillStyle = APPLE_COLOR;
    ctx.shadowColor = APPLE_COLOR;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(food.x * cell + cell / 2, food.y * cell + cell / 2, cell * 0.34 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = APPLE_HIGHLIGHT;
    ctx.beginPath();
    ctx.arc(food.x * cell + cell * 0.38, food.y * cell + cell * 0.38, cell * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LEAF_COLOR;
    ctx.fillRect(food.x * cell + cell * 0.46, food.y * cell + cell * 0.08, cell * 0.1, cell * 0.16);

    const positions = snake.map((_, i) => segmentPos(i));
    for (let i = positions.length - 1; i >= 0; i--) {
      const p = positions[i];
      const t = snake.length > 1 ? i / (snake.length - 1) : 0;
      const color = i === 0 ? HEAD_COLOR : lerpColor(BODY_FROM, BODY_TO, t);
      ctx.fillStyle = color;
      if (i === 0) {
        ctx.shadowColor = HEAD_COLOR;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.roundRect(p.x * cell + 1, p.y * cell + 1, cell - 2, cell - 2, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    if (cleared) drawBanner(ctx, size, `STAGE ${stage} QUEUED`, `Enter for stage ${stage + 1}`);
    else if (!alive) {
      drawGameOverBanner(ctx, size, { title: overTitle ?? "GAME OVER", stat: `Score ${score} · Stage ${stage}` });
    }
  }

  function onEnter() {
    if (!alive) reset();
    else if (cleared) nextStage();
  }

  reset();
  return { name: "snake", update, draw, keydown, onEnter, reset };
}
