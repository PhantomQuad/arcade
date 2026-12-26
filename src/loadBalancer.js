import { sound } from "./sound.js";
import { drawBanner, drawGameOverBanner } from "./banner.js";
import { createPopups } from "./popups.js";

const BG = "#0a0a0f";
const COLS = 10;
const ROW_COLORS = ["#ff4d6a", "#ff9a3d", "#ffd23d", "#8fe83d", "#3dd6ff", "#8a7bff"];
const STEEL_COLOR = "#4c5c68";
const PADDLE_H = 10;
const BALL_R = 6;
const BRICK_TOP = 44;
const BRICK_GAP = 4;
const SIDE_MARGIN = 16;
const LIFE_BONUS_LEVELS = [4, 7];
const MAX_LIVES = 4;

const BASE_SPEED = 0.32;
const PADDLE_SPEED = 0.34;
const MAX_BALLS = 5;
const MIN_VY_RATIO = 0.28;
const RALLY_STEP = 0.05;
const RALLY_MAX = 3;
const TUNNEL_HALVE_AT = 0.5;
const HALVED_PADDLE_MIN = 40;
const EXPAND_FACTOR = 1.5;
const PADDLE_TWEEN_MS = 90;

const CAPSULE_W = 28;
const CAPSULE_H = 13;
const CAPSULE_FALL = 0.11;
const CAPSULE_POINTS = 50;
const DROP_MIN = 4;
const DROP_RAND = 4;

const LASER_COOLDOWN = 260;
const LASER_SPEED = 0.55;
const LASER_LEN = 10;
const CATCH_HOLD_MS = 3000;
const SLOW_FACTOR = 0.7;
const SLOW_RECOVER = 0.00005;

const POWERUPS = {
  E: { name: "EXPAND POOL", color: "#4d7bff", weight: 20, blurb: "Expand pool: wider balancer." },
  S: { name: "STICKY SESSIONS", color: "#8fe83d", weight: 16, blurb: "Sticky sessions: Space releases the request." },
  H: { name: "HEALTH CHECKS", color: "#ff4d6a", weight: 16, blurb: "Health checks: hold Space to fire." },
  F: { name: "FAN-OUT", color: "#3dd6ff", weight: 16, blurb: "Fan-out: traffic split three ways." },
  T: { name: "THROTTLE", color: "#ff9a3d", weight: 16, blurb: "Throttle: request slowed down." },
  P: { name: "PROVISION", color: "#e8f4ff", weight: 8, blurb: "Provision: spare node online." },
  D: { name: "DRAIN", color: "#8a7bff", weight: 6, blurb: "Drain: steer right through the gate." },
};

const CAPSULE_BAG = Object.entries(POWERUPS).flatMap(([key, p]) => Array(p.weight).fill(key));

const PADDLE_SKIN = {
  normal: { body: "#e8f4ff", glow: "#3dd6ff" },
  expand: { body: "#cfe2ff", glow: "#4d7bff" },
  sticky: { body: "#dcf7c4", glow: "#8fe83d" },
  laser: { body: "#ffdde2", glow: "#ff4d6a" },
};

const LAYOUTS = [
  { name: "Full stack", paddleW: 76, mask: ["hhhhhhhhhh", "nnnnnnnnnn", "nnnnnnnnnn", "nnnnnnnnnn", "nnnnnnnnnn", "nnnnnnnnnn"] },
  { name: "Blue-green", paddleW: 76, mask: ["nnnn..nnnn", "nnnn..nnnn", "nnnn..nnnn", "nnnn..nnnn", "nnnn..nnnn", "nnnn..nnnn"] },
  { name: "Cache tier", paddleW: 76, mask: ["hhhhhhhhhh", "nnnnnnnnnn", "hhhhhhhhhh", "nnnnnnnnnn", "hhhhhhhhhh", "nnnnnnnnnn"] },
  { name: "The bunker", paddleW: 68, mask: ["xxxxxxxxxx", "x........x", ".nnnnnnnn.", "x.nnnnnn.x", "x........x", "xxxxxxxxxx"] },
  { name: "Chevrons", paddleW: 68, mask: ["n........n", "nn......nn", ".nn....nn.", "..nn..nn..", "...nnnn...", "....nn...."] },
  { name: "Hot aisle", paddleW: 68, mask: ["nnxxnnxxnn", "nnxxnnxxnn", "nnxxnnxxnn", "nnxxnnxxnn", "nnxxnnxxnn", "nnxxnnxxnn"] },
  { name: "Pyramid", paddleW: 60, mask: ["....nn....", "...nnnn...", "..nnhhnn..", ".nnhhhhnn.", "nnhhhhhhnn", "nhhhhhhhhn"] },
  // Cols 4-5 in the bottom two rows are load-bearing: without this chute the
  // core bricks are sealed in by steel on all sides and the level can never clear.
  { name: "Single point of failure", paddleW: 60, mask: ["xxxxxxxxxx", "xxx.nn.xxx", "xxx.nn.xxx", "xxx.nn.xxx", "xxxx..xxxx", "xxxx..xxxx"] },
];

const BRICK_TYPES = {
  n: { hp: 1, points: 10, destructible: true },
  h: { hp: 2, points: 25, destructible: true },
  x: { hp: Infinity, points: 0, destructible: false },
};

function layoutConfig(level) {
  const base = LAYOUTS[(level - 1) % LAYOUTS.length];
  const loop = Math.floor((level - 1) / LAYOUTS.length);
  return { ...base, speedBase: 1 + 0.05 * (level - 1) + loop * 0.1 };
}

export function createLoadBalancerGame({ size, hud }) {
  const width = size;
  const height = size;
  const brickW = (width - SIDE_MARGIN * 2 - BRICK_GAP * (COLS - 1)) / COLS;
  const brickH = 16;
  const popups = createPopups();

  let paddle, balls, bricks, capsules, lasers, particles;
  let score, lives, level, alive, cleared, clearedByWarp, overTitle;
  let speedMul, slowFactor, rallySteps, brickHits, deepHit, topWallHit;
  let paddleMode, laserTimer, dropIn, lastCapsule, gateOpen, clock;

  function layoutBricks(cfg) {
    bricks = [];
    cfg.mask.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        if (ch === ".") return;
        const type = BRICK_TYPES[ch];
        bricks.push({
          x: SIDE_MARGIN + c * (brickW + BRICK_GAP),
          y: BRICK_TOP + r * (brickH + BRICK_GAP),
          w: brickW,
          h: brickH,
          row: r,
          hp: type.hp,
          maxHp: type.hp,
          points: type.points,
          destructible: type.destructible,
          alive: true,
          color: ch === "x" ? STEEL_COLOR : ROW_COLORS[r % ROW_COLORS.length],
        });
      });
    });
  }

  function ballSpeed() {
    return BASE_SPEED * speedMul * (1 + RALLY_STEP * rallySteps) * slowFactor;
  }

  function clampPaddleX(x) {
    const max = gateOpen ? width - 8 : width - paddle.w - 8;
    return Math.max(8, Math.min(max, x));
  }

  function setPaddleWidth(w) {
    const cx = paddle.x + paddle.w / 2;
    paddle.w = w;
    paddle.x = clampPaddleX(cx - w / 2);
  }

  function applyPaddleMode(snap = false) {
    paddle.targetW = paddleMode === "expand" ? paddle.baseW * EXPAND_FACTOR : paddle.baseW;
    if (snap) setPaddleWidth(paddle.targetW);
  }

  function clearPowerups() {
    paddleMode = "normal";
    slowFactor = 1;
    laserTimer = 0;
    lasers = [];
    capsules = [];
    applyPaddleMode(true);
  }

  function serveBall() {
    return {
      x: paddle.x + paddle.w / 2,
      y: paddle.y - BALL_R - 2,
      vx: 0,
      vy: 0,
      stuck: true,
      serve: true,
      hold: 0,
      offset: paddle.w / 2,
    };
  }

  const keys = new Set();

  function resetBalls() {
    balls = [serveBall()];
  }

  function setupLevel() {
    const cfg = layoutConfig(level);
    paddle = { x: width / 2 - cfg.paddleW / 2, y: height - 28, w: cfg.paddleW, baseW: cfg.paddleW, targetW: cfg.paddleW };
    layoutBricks(cfg);
    particles = [];
    popups.clear();
    speedMul = cfg.speedBase;
    rallySteps = 0;
    brickHits = 0;
    deepHit = false;
    topWallHit = false;
    gateOpen = false;
    cleared = false;
    clearedByWarp = false;
    clock = 0;
    dropIn = DROP_MIN + Math.floor(Math.random() * DROP_RAND);
    lastCapsule = null;
    clearPowerups();
    resetBalls();
    hud.setLevel?.(level);
    hud.setMessage(`Level ${level}: ${cfg.name}. Space to launch.`);
  }

  function reset() {
    hud.newRun?.();
    keys.clear();
    score = 0;
    lives = 3;
    level = 1;
    alive = true;
    hud.setScore(score);
    hud.setLives(lives);
    setupLevel();
    hud.setMessage("Keep traffic flowing. Space to launch.");
  }

  function nextLevel() {
    level += 1;
    alive = true;
    if (LIFE_BONUS_LEVELS.includes(((level - 1) % LAYOUTS.length) + 1) && lives < MAX_LIVES) {
      lives += 1;
      hud.setLives(lives);
    }
    setupLevel();
  }

  function gameOver(title, message) {
    if (!alive) return;
    alive = false;
    overTitle = title;
    sound.gameOver();
    hud.setMessage(message);
    hud.gameOver?.({ score, level });
  }

  function loseLife() {
    lives -= 1;
    hud.setLives(lives);
    sound.hit();
    clearPowerups();
    if (lives <= 0) {
      gameOver("CONNECTION DROPPED", "Dropped the connection. Press Enter to retry.");
    } else {
      resetBalls();
      hud.setMessage("Space to launch.");
    }
  }

  function clearLevel(warped = false) {
    cleared = true;
    clearedByWarp = warped;
    score += 50 * level;
    hud.setScore(score);
    capsules = [];
    lasers = [];
    sound.clear();
    hud.setMessage(
      warped
        ? `Traffic drained early. Enter for level ${level + 1}.`
        : `Level ${level} drained. Enter for level ${level + 1}.`,
    );
  }

  function releaseStuck() {
    let released = false;
    for (const b of balls) {
      if (!b.stuck) continue;
      const s = ballSpeed();
      const hit = Math.max(-1, Math.min(1, (b.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2)));
      const jitter = b.serve ? Math.random() * 0.6 - 0.3 : 0;
      const angle = -Math.PI / 2 + hit * (Math.PI / 3) + jitter;
      b.vx = Math.cos(angle) * s;
      b.vy = Math.sin(angle) * s;
      b.stuck = false;
      b.serve = false;
      b.hold = 0;
      released = true;
    }
    return released;
  }

  function fireLaser() {
    if (laserTimer > 0) return;
    laserTimer = LASER_COOLDOWN;
    lasers.push({ x: paddle.x + 5, y: paddle.y - 4 });
    lasers.push({ x: paddle.x + paddle.w - 7, y: paddle.y - 4 });
    sound.laser();
  }

  function fanOut() {
    if (balls.every((b) => b.stuck)) releaseStuck();
    const seeds = balls.filter((b) => !b.stuck);
    for (const b of seeds) {
      for (let i = 0; i < 2 && balls.length < MAX_BALLS; i++) {
        const a = Math.atan2(b.vy, b.vx) + (i === 0 ? -0.4 : 0.4);
        const s = Math.hypot(b.vx, b.vy) || ballSpeed();
        balls.push({
          x: b.x,
          y: b.y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          stuck: false,
          serve: false,
          hold: 0,
          offset: 0,
        });
      }
    }
    sound.split();
  }

  function keydown(e) {
    if (["ArrowLeft", "ArrowRight", "a", "A", "d", "D", " "].includes(e.key)) e.preventDefault();
    keys.add(e.key);
    if (e.key !== " " || !alive || cleared) return;
    if (releaseStuck()) return;
    if (paddleMode === "laser") fireLaser();
  }
  function keyup(e) {
    keys.delete(e.key);
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 7; i++) {
      const a = (Math.PI * 2 * i) / 7;
      particles.push({ x, y, vx: Math.cos(a) * 0.12, vy: Math.sin(a) * 0.12, life: 260, age: 0, color });
    }
  }

  function pickCapsuleType() {
    let type = CAPSULE_BAG[Math.floor(Math.random() * CAPSULE_BAG.length)];
    if (type === lastCapsule) type = "F";
    lastCapsule = type;
    return type;
  }

  function maybeDropCapsule(br) {
    if (capsules.length > 0) return;
    dropIn -= 1;
    if (dropIn > 0) return;
    dropIn = DROP_MIN + Math.floor(Math.random() * DROP_RAND);
    capsules.push({ x: br.x + br.w / 2 - CAPSULE_W / 2, y: br.y, type: pickCapsuleType(), age: 0, caught: false });
  }

  function applyPowerup(type) {
    const p = POWERUPS[type];
    score += CAPSULE_POINTS;
    hud.setScore(score);
    popups.spawn(paddle.x + paddle.w / 2, paddle.y - 20, p.name, p.color, { size: 13, life: 1100, rise: 26 });
    hud.setMessage(p.blurb);
    sound.capsule();

    if (type === "E" || type === "S" || type === "H") {
      paddleMode = type === "E" ? "expand" : type === "S" ? "sticky" : "laser";
      applyPaddleMode();
      if (paddleMode !== "sticky") releaseStuck();
      return;
    }
    if (type === "T") {
      slowFactor = SLOW_FACTOR;
      return;
    }
    if (type === "F") {
      fanOut();
      return;
    }
    if (type === "P") {
      if (lives < MAX_LIVES) {
        lives += 1;
        hud.setLives(lives);
      } else {
        score += 150;
        hud.setScore(score);
        popups.spawn(paddle.x + paddle.w / 2, paddle.y - 40, "+150", p.color, { size: 12 });
      }
      return;
    }
    if (type === "D") {
      gateOpen = true;
      sound.warp();
    }
  }

  function updateCapsules(dt) {
    if (capsules.length === 0) return;
    for (const c of capsules) {
      c.age += dt;
      c.y += CAPSULE_FALL * dt;
      if (c.caught) continue;
      if (
        c.x < paddle.x + paddle.w &&
        c.x + CAPSULE_W > paddle.x &&
        c.y + CAPSULE_H > paddle.y &&
        c.y < paddle.y + PADDLE_H
      ) {
        c.caught = true;
        applyPowerup(c.type);
      }
    }
    capsules = capsules.filter((c) => !c.caught && c.y < height);
  }

  function updateLasers(dt) {
    if (lasers.length === 0) return;
    for (const l of lasers) {
      l.y -= LASER_SPEED * dt;
      if (l.y < -LASER_LEN) continue;
      for (const br of bricks) {
        if (!br.alive) continue;
        if (l.x + 2 < br.x || l.x > br.x + br.w || l.y > br.y + br.h || l.y + LASER_LEN < br.y) continue;
        if (br.destructible) damageBrick(br);
        else sound.hit();
        l.y = -100;
        break;
      }
    }
    lasers = lasers.filter((l) => l.y > -LASER_LEN);
  }

  function damageBrick(br) {
    br.hp -= 1;
    if (br.hp > 0) {
      sound.score();
      return;
    }
    br.alive = false;
    score += br.points;
    hud.setScore(score);
    spawnBurst(br.x + br.w / 2, br.y + br.h / 2, br.color);
    sound.eat();
    brickHits += 1;
    if (brickHits === 4 || brickHits === 12) rallySteps = Math.min(RALLY_MAX, rallySteps + 1);
    if (br.row <= 1 && !deepHit) {
      deepHit = true;
      rallySteps = Math.min(RALLY_MAX, rallySteps + 1);
    }
    maybeDropCapsule(br);
  }

  function onTopWall() {
    if (topWallHit) return;
    const destructible = bricks.filter((b) => b.destructible);
    const gone = destructible.filter((b) => !b.alive).length;
    if (destructible.length === 0 || gone / destructible.length < TUNNEL_HALVE_AT) return;
    topWallHit = true;
    paddle.baseW = Math.max(HALVED_PADDLE_MIN, paddle.baseW * 0.5);
    applyPaddleMode();
    popups.spawn(width / 2, 78, "CAPACITY HALVED", "#ff9a3d", { size: 13, life: 1300, rise: 24 });
    hud.setMessage("Traffic broke through the top: balancer capacity halved.");
    sound.hit();
  }

  function normaliseBalls() {
    const target = ballSpeed();
    for (const b of balls) {
      if (b.stuck) continue;
      if (Math.abs(b.vy) < target * MIN_VY_RATIO) b.vy = (b.vy > 0 ? 1 : -1) * target * MIN_VY_RATIO;
      const s = Math.hypot(b.vx, b.vy) || target;
      const k = target / s;
      b.vx *= k;
      b.vy *= k;
    }
  }

  function hitBricks(b) {
    for (const br of bricks) {
      if (!br.alive) continue;
      if (b.x + BALL_R < br.x || b.x - BALL_R > br.x + br.w || b.y + BALL_R < br.y || b.y - BALL_R > br.y + br.h) continue;

      const overlapX = Math.min(b.x + BALL_R - br.x, br.x + br.w - (b.x - BALL_R));
      const overlapY = Math.min(b.y + BALL_R - br.y, br.y + br.h - (b.y - BALL_R));
      if (overlapX < overlapY) b.vx *= -1;
      else b.vy *= -1;

      if (!br.destructible) {
        sound.hit();
        break;
      }
      damageBrick(br);
      break;
    }
  }

  function moveBalls(dt) {
    for (const b of balls) {
      if (b.stuck) {
        if (!b.serve) {
          b.hold += dt;
          if (b.hold >= CATCH_HOLD_MS) {
            releaseStuck();
            continue;
          }
        }
        b.x = paddle.x + Math.min(b.offset, paddle.w - BALL_R);
        b.y = paddle.y - BALL_R - 2;
        continue;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.x - BALL_R < 0) {
        b.x = BALL_R;
        b.vx *= -1;
      } else if (b.x + BALL_R > width) {
        b.x = width - BALL_R;
        b.vx *= -1;
      }
      if (b.y - BALL_R < 0) {
        b.y = BALL_R;
        b.vy *= -1;
        onTopWall();
      }

      if (
        b.vy > 0 &&
        b.y + BALL_R > paddle.y &&
        b.y - BALL_R < paddle.y + PADDLE_H &&
        b.x > paddle.x - BALL_R &&
        b.x < paddle.x + paddle.w + BALL_R
      ) {
        if (paddleMode === "sticky") {
          b.stuck = true;
          b.serve = false;
          b.hold = 0;
          b.offset = Math.max(BALL_R, Math.min(paddle.w - BALL_R, b.x - paddle.x));
          b.vx = 0;
          b.vy = 0;
          b.y = paddle.y - BALL_R - 2;
          sound.score();
        } else {
          const hit = Math.max(-1, Math.min(1, (b.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2)));
          const s = ballSpeed();
          const angle = -Math.PI / 2 + hit * (Math.PI / 3);
          b.vx = Math.cos(angle) * s;
          b.vy = Math.sin(angle) * s;
          b.y = paddle.y - BALL_R - 1;
          sound.hit();
        }
      }

      hitBricks(b);
    }
  }

  function updateEffects(dt) {
    particles.forEach((p) => {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    });
    particles = particles.filter((p) => p.age < p.life);
    popups.update(dt);
  }

  function update(dt) {
    updateEffects(dt);
    if (!alive || cleared) return;
    clock += dt;

    if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) paddle.x -= PADDLE_SPEED * dt;
    if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) paddle.x += PADDLE_SPEED * dt;
    paddle.x = clampPaddleX(paddle.x);

    if (Math.abs(paddle.w - paddle.targetW) > 0.5) {
      setPaddleWidth(paddle.w + (paddle.targetW - paddle.w) * Math.min(1, dt / PADDLE_TWEEN_MS));
    } else if (paddle.w !== paddle.targetW) {
      setPaddleWidth(paddle.targetW);
    }

    if (gateOpen && paddle.x >= width - 10) {
      clearLevel(true);
      return;
    }

    if (slowFactor < 1) slowFactor = Math.min(1, slowFactor + SLOW_RECOVER * dt);
    if (laserTimer > 0) laserTimer -= dt;
    if (paddleMode === "laser" && keys.has(" ") && !balls.some((b) => b.stuck)) fireLaser();

    updateCapsules(dt);
    updateLasers(dt);
    normaliseBalls();
    moveBalls(dt);

    if (!bricks.some((b) => b.destructible && b.alive)) {
      clearLevel(false);
      return;
    }

    const before = balls.length;
    balls = balls.filter((b) => b.y - BALL_R <= height);
    if (balls.length === 0) loseLife();
    else if (balls.length < before) sound.step?.(false);
  }

  function drawBrick(ctx, b) {
    if (!b.alive) return;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 3);
    ctx.fill();
    if (b.maxHp > 1 && b.hp === 1) {
      ctx.strokeStyle = BG;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x + b.w * 0.2, b.y + 2);
      ctx.lineTo(b.x + b.w * 0.55, b.y + b.h - 3);
      ctx.lineTo(b.x + b.w * 0.8, b.y + 3);
      ctx.stroke();
    }
    if (b.destructible) {
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, 2);
    } else {
      ctx.strokeStyle = "rgba(232,163,61,0.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    }
  }

  function drawCapsule(ctx, c) {
    const p = POWERUPS[c.type];
    ctx.save();
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(c.age / 110);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(c.x, c.y, CAPSULE_W, CAPSULE_H, CAPSULE_H / 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.beginPath();
    ctx.roundRect(c.x + 2, c.y + 2, CAPSULE_W - 4, CAPSULE_H - 4, (CAPSULE_H - 4) / 2);
    ctx.fill();
    ctx.fillStyle = p.color;
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c.type, c.x + CAPSULE_W / 2, c.y + CAPSULE_H / 2 + 0.5);
    ctx.restore();
  }

  function drawGate(ctx) {
    if (!gateOpen) return;
    const color = POWERUPS.D.color;
    const top = paddle.y - 10;
    const h = PADDLE_H + 20;
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.4 * Math.sin(clock / 200);
    ctx.fillStyle = color;
    ctx.fillRect(width - 5, top, 5, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width - 24, top - 5);
    ctx.lineTo(width - 4, top - 5);
    ctx.moveTo(width - 24, top + h + 5);
    ctx.lineTo(width - 4, top + h + 5);
    ctx.stroke();
    ctx.restore();
  }

  function drawPaddle(ctx) {
    const skin = PADDLE_SKIN[paddleMode] ?? PADDLE_SKIN.normal;
    ctx.fillStyle = skin.body;
    ctx.shadowColor = skin.glow;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(paddle.x, paddle.y, paddle.w, PADDLE_H, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (paddleMode === "sticky") {
      ctx.fillStyle = "#8fe83d";
      ctx.fillRect(paddle.x + 4, paddle.y - 2, paddle.w - 8, 3);
    } else if (paddleMode === "laser") {
      ctx.fillStyle = "#ff4d6a";
      ctx.fillRect(paddle.x + 4, paddle.y - 5, 4, 5);
      ctx.fillRect(paddle.x + paddle.w - 8, paddle.y - 5, 4, 5);
    }
  }

  function draw(ctx) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    drawGate(ctx);
    bricks.forEach((b) => drawBrick(ctx, b));

    particles.forEach((p) => {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.globalAlpha = 1;
    });

    capsules.forEach((c) => drawCapsule(ctx, c));

    ctx.fillStyle = "#ff8a97";
    ctx.shadowColor = "#ff4d6a";
    ctx.shadowBlur = 6;
    lasers.forEach((l) => ctx.fillRect(l.x, l.y, 2, LASER_LEN));
    ctx.shadowBlur = 0;

    drawPaddle(ctx);

    const slowed = slowFactor < 0.98;
    ctx.fillStyle = slowed ? "#ffd7a8" : "#ffffff";
    ctx.shadowColor = slowed ? "#ff9a3d" : "#8fe0ff";
    ctx.shadowBlur = 12;
    balls.forEach((b) => {
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.shadowBlur = 0;

    popups.draw(ctx);

    if (cleared) {
      drawBanner(ctx, width, clearedByWarp ? "TRAFFIC REROUTED" : `LEVEL ${level} DRAINED`, `Enter for level ${level + 1}`);
    } else if (!alive) {
      drawGameOverBanner(ctx, width, { title: overTitle ?? "GAME OVER", stat: `Score ${score} · Level ${level}` });
    }
  }

  function onEnter() {
    if (!alive) reset();
    else if (cleared) nextLevel();
  }

  reset();
  return { name: "load-balancer", update, draw, keydown, keyup, releaseKeys: () => keys.clear(), onEnter, reset };
}
