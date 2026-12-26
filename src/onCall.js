import { sound } from "./sound.js";
import { drawBanner, drawGameOverBanner } from "./banner.js";
import { createPopups } from "./popups.js";

const BG = "#0a0a0f";
const ENEMY_W = 30;
const ENEMY_H = 20;
const ENEMY_GAP = 10;
const PLAYER_W = 34;
const PLAYER_H = 20;
const BRICK = 4;
const PLAYER_COLOR = "#f2fbff";
const BULLET_COLOR = "#eafcff";
const ENEMY_BULLET_COLOR = "#ff4d5e";
const BUNKER_COLOR = "#3ddb7a";
const SAUCER_COLOR = "#ff9a3d";
const LIFE_BONUS_STEP = 1500;
const MAX_LIVES = 4;
const EDGE_MARGIN = 4;
const STEP_PX = 8;
const STEP_MIN_MS = 45;

const KIND = {
  w: { name: "worm", color: "#ff4d94", points: 30 },
  b: { name: "beetle", color: "#39d6ff", points: 20 },
  s: { name: "spark", color: "#c6ff3d", points: 10 },
};

// Mystery-ship bonus, revealed only by the popup. Weighted so 300 is a rare jackpot.
const SAUCER_TABLE = [
  { points: 50, weight: 30 },
  { points: 75, weight: 30 },
  { points: 100, weight: 20 },
  { points: 150, weight: 15 },
  { points: 300, weight: 5 },
];
const SAUCER_TOTAL = SAUCER_TABLE.reduce((n, e) => n + e.weight, 0);

function saucerPoints() {
  let r = Math.random() * SAUCER_TOTAL;
  for (const entry of SAUCER_TABLE) {
    r -= entry.weight;
    if (r <= 0) return entry.points;
  }
  return SAUCER_TABLE[0].points;
}

const SPRITES = {
  worm: [
    [".#####.", "#.....#", "#.###.#", "#.....#", ".#.#.#."],
    [".#####.", "#.....#", "#.###.#", "#.....#", "#.#.#.."],
  ],
  beetle: [
    ["..#####..", ".#######.", "#########", "##.###.##", "#########", "..#...#.."],
    ["..#####..", ".#######.", "#########", "##.###.##", "#########", ".#.....#."],
  ],
  spark: [
    ["#.....#", ".#...#.", "..###..", ".#...#.", "#.....#"],
    [".#...#.", "..#.#..", "..###..", "..#.#..", ".#...#."],
  ],
  player: [["....#....", "...###...", "..#####..", ".#######.", "##.....##", "#########"]],
  saucer: [["...#####...", ".#########.", "###########", "..#.#.#.#..", "...#####..."]],
};

const BUNKER_MASK = [".#######.", "#########", "#########", "###...###", "###...###"];

const LEVELS = [
  { name: "Backlog", mask: ["wwwwwwww", "bbbbbbbb", "bbbbbbbb", "ssssssss", "ssssssss"], startY: 40, speed: 40, fireMin: 700, fireRand: 900, bunkers: 3, enemyStep: 10, zeroDayMul: 1 },
  { name: "Checkerboard", mask: ["w.w.w.w.", "b.b.b.b.", ".b.b.b.b", "s.s.s.s.", ".s.s.s.s"], startY: 40, speed: 42, fireMin: 680, fireRand: 880, bunkers: 3, enemyStep: 10, zeroDayMul: 1 },
  { name: "Pincer", mask: ["www..www", "bbb..bbb", "bbb..bbb", "sss..sss", "sss..sss"], startY: 40, speed: 46, fireMin: 650, fireRand: 850, bunkers: 2, enemyStep: 14, zeroDayMul: 1 },
  { name: "The wedge", mask: ["...ww...", "..wwww..", ".bbbbbb.", "sssssss.", ".ssssss."], startY: 40, speed: 48, fireMin: 620, fireRand: 820, bunkers: 2, enemyStep: 10, zeroDayMul: 1 },
  { name: "Low orbit", mask: [".wwwwww.", "bbbbbbbb", "bbbbbbbb", "ssssssss", ".ssssss."], startY: 80, speed: 50, fireMin: 600, fireRand: 800, bunkers: 2, enemyStep: 10, zeroDayMul: 1 },
  { name: "Escort", mask: ["wwwwwwww", "wwwwwwww", "bbbbbbbb", "ssssssss", "ssssssss"], startY: 40, speed: 52, fireMin: 500, fireRand: 700, bunkers: 2, enemyStep: 10, zeroDayMul: 0.5 },
  { name: "The sieve", mask: ["w.w.w.w.", "b.b.b.b.", "b.b.b.b.", "s.s.s.s.", "s.s.s.s."], startY: 40, speed: 56, fireMin: 480, fireRand: 680, bunkers: 1, enemyStep: 12, zeroDayMul: 1 },
  { name: "Kernel panic", mask: ["wwwwwwww", "wwwwwwww", "bbbbbbbb", "bbbbbbbb", "ssssssss"], startY: 40, speed: 62, fireMin: 420, fireRand: 600, bunkers: 1, enemyStep: 12, zeroDayMul: 1 },
];

function easeOutQuad(t) {
  return 1 - (1 - t) * (1 - t);
}

function levelConfig(level) {
  const base = LEVELS[(level - 1) % LEVELS.length];
  const loop = Math.floor((level - 1) / LEVELS.length);
  return {
    ...base,
    speed: base.speed * (1 + loop * 0.15),
    fireMin: base.fireMin * Math.pow(0.9, loop),
    fireRand: base.fireRand * Math.pow(0.9, loop),
  };
}

export function createOnCallGame({ size, hud }) {
  const width = size;
  const height = size;
  let player, bullets, enemyBullets, enemies, firewalls, zeroDay, zeroDayTimer, particles;
  const keys = new Set();
  let enemyDir, enemyStep, stepIntervalBase, stepTimer, score, lives, level, nextLifeAt, alive, cleared, shootCooldown, fireTimer;
  let walkFrame, dropAnim, spawnAnim, overTitle;
  const popups = createPopups();

  function layoutEnemies(cfg) {
    enemies = [];
    const gridW = cfg.mask[0].length * (ENEMY_W + ENEMY_GAP) - ENEMY_GAP;
    const startX = (width - gridW) / 2;
    cfg.mask.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        if (ch === ".") return;
        enemies.push({
          x: startX + c * (ENEMY_W + ENEMY_GAP),
          y: cfg.startY + r * (ENEMY_H + ENEMY_GAP),
          alive: true,
          kind: KIND[ch].name,
          col: c,
        });
      });
    });
  }

  function layoutFirewalls(count) {
    firewalls = [];
    const cell = 6;
    const maskCols = BUNKER_MASK[0].length;
    const maskRows = BUNKER_MASK.length;
    const w = maskCols * cell;
    const gap = (width - count * w) / (count + 1);
    for (let i = 0; i < count; i++) {
      const fx = gap + i * (w + gap);
      const fy = height - 120;
      const bricks = [];
      for (let r = 0; r < maskRows; r++) {
        for (let c = 0; c < maskCols; c++) {
          if (BUNKER_MASK[r][c] !== "#") continue;
          for (let sr = 0; sr < 2; sr++) {
            for (let sc = 0; sc < 2; sc++) {
              bricks.push({ x: fx + c * cell + sc * BRICK, y: fy + r * cell + sr * BRICK, alive: true });
            }
          }
        }
      }
      firewalls.push(bricks);
    }
  }

  function setupWave() {
    const cfg = levelConfig(level);
    bullets = [];
    enemyBullets = [];
    particles = [];
    popups.clear();
    layoutEnemies(cfg);
    layoutFirewalls(cfg.bunkers);
    enemyDir = 1;
    enemyStep = cfg.enemyStep;
    stepIntervalBase = 9000 / cfg.speed;
    stepTimer = 0;
    zeroDay = null;
    zeroDayTimer = (4000 + Math.random() * 4000) * cfg.zeroDayMul;
    shootCooldown = 0;
    fireTimer = cfg.fireMin;
    walkFrame = 0;
    dropAnim = null;
    spawnAnim = { t: 0, duration: 420 };
    cleared = false;
    hud.setLevel?.(level);
    hud.setMessage(`Level ${level}: ${cfg.name}.`);
  }

  function reset() {
    hud.newRun?.();
    keys.clear();
    player = { x: width / 2 - PLAYER_W / 2, y: height - 40 };
    score = 0;
    lives = 3;
    level = 1;
    nextLifeAt = LIFE_BONUS_STEP;
    alive = true;
    hud.setScore(score);
    hud.setLives(lives);
    setupWave();
    hud.setMessage("The incidents keep coming. Patch faster.");
  }

  function nextLevel() {
    level += 1;
    alive = true;
    setupWave();
  }

  function awardScore(points) {
    score += points;
    hud.setScore(score);
    // Milestones passed at full lives are used up, not saved for later.
    while (score >= nextLifeAt) {
      nextLifeAt += LIFE_BONUS_STEP;
      if (lives < MAX_LIVES) lives += 1;
      hud.setLives(lives);
    }
  }

  function gameOver(title, message) {
    if (!alive) return;
    alive = false;
    overTitle = title;
    sound.gameOver();
    hud.setMessage(message);
    hud.gameOver?.({ score, level });
  }

  function keydown(e) {
    if (["ArrowLeft", "ArrowRight", "a", "A", "d", "D", " "].includes(e.key)) e.preventDefault();
    keys.add(e.key);
  }
  function keyup(e) {
    keys.delete(e.key);
  }

  function fire() {
    if (shootCooldown > 0) return;
    bullets.push({ x: player.x + PLAYER_W / 2 - 2, y: player.y - 8 });
    shootCooldown = 320;
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      particles.push({ x, y, vx: Math.cos(a) * 0.1, vy: Math.sin(a) * 0.1, life: 280, age: 0, color });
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

    if (spawnAnim) {
      spawnAnim.t += dt;
      if (spawnAnim.t >= spawnAnim.duration) spawnAnim = null;
    }

    if (shootCooldown > 0) shootCooldown -= dt;
    if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) player.x -= 0.32 * dt;
    if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) player.x += 0.32 * dt;
    player.x = Math.max(8, Math.min(width - PLAYER_W - 8, player.x));
    if (keys.has(" ")) fire();

    if (dropAnim) {
      dropAnim.t += dt;
      if (dropAnim.t >= dropAnim.duration) dropAnim = null;
    }

    bullets.forEach((b) => (b.y -= 0.5 * dt));
    bullets = bullets.filter((b) => b.y > -10);
    enemyBullets.forEach((b) => (b.y += 0.28 * dt));
    enemyBullets = enemyBullets.filter((b) => b.y < height + 10);

    const alive_ = enemies.filter((e) => e.alive);
    if (alive_.length === 0) {
      cleared = true;
      awardScore(50 * level);
      sound.clear();
      hud.setMessage(`Level ${level} patched. Enter for level ${level + 1}.`);
      return;
    }

    const total = enemies.length;
    const remainingRatio = alive_.length / total;
    const stepInterval = Math.max(STEP_MIN_MS, stepIntervalBase * (0.25 + 0.75 * remainingRatio));
    stepTimer += dt;
    if (stepTimer >= stepInterval) {
      stepTimer -= stepInterval;
      let minX = Infinity;
      let maxX = -Infinity;
      alive_.forEach((e) => {
        if (e.x < minX) minX = e.x;
        if (e.x + ENEMY_W > maxX) maxX = e.x + ENEMY_W;
      });
      const wouldHitEdge =
        maxX + enemyDir * STEP_PX >= width - EDGE_MARGIN || minX + enemyDir * STEP_PX <= EDGE_MARGIN;
      if (wouldHitEdge) {
        enemyDir *= -1;
        alive_.forEach((e) => (e.y += enemyStep));
        dropAnim = { t: 0, duration: 160, amount: enemyStep };
        sound.step?.(true);
      } else {
        alive_.forEach((e) => (e.x += enemyDir * STEP_PX));
        sound.step?.(walkFrame === 0);
      }
      walkFrame = walkFrame === 0 ? 1 : 0;
    }

    fireTimer -= dt;
    if (fireTimer <= 0 && alive_.length) {
      const cfg = levelConfig(level);
      fireTimer = cfg.fireMin + Math.random() * cfg.fireRand;
      const frontByCol = new Map();
      alive_.forEach((e) => {
        const front = frontByCol.get(e.col);
        if (!front || e.y > front.y) frontByCol.set(e.col, e);
      });
      const shooters = [...frontByCol.values()];
      const shooter = shooters[Math.floor(Math.random() * shooters.length)];
      enemyBullets.push({ x: shooter.x + ENEMY_W / 2 - 2, y: shooter.y + ENEMY_H });
    }

    zeroDayTimer -= dt;
    if (!zeroDay && zeroDayTimer <= 0) {
      zeroDay = { x: -50, y: 26, dir: 1 };
    }
    if (zeroDay) {
      zeroDay.x += zeroDay.dir * 0.24 * dt;
      if (zeroDay.x > width + 50) {
        zeroDay = null;
        zeroDayTimer = (6000 + Math.random() * 6000) * levelConfig(level).zeroDayMul;
      }
    }

    for (const b of bullets) {
      for (const brick of firewalls.flat()) {
        if (!brick.alive) continue;
        if (b.x > brick.x && b.x < brick.x + BRICK && b.y > brick.y && b.y < brick.y + BRICK) {
          brick.alive = false;
          b.y = -100;
        }
      }
      for (const e of alive_) {
        if (b.y < -50) continue;
        if (b.x > e.x && b.x < e.x + ENEMY_W && b.y > e.y && b.y < e.y + ENEMY_H) {
          e.alive = false;
          b.y = -100;
          const k = KIND[Object.keys(KIND).find((key) => KIND[key].name === e.kind)];
          spawnBurst(e.x + ENEMY_W / 2, e.y + ENEMY_H / 2, k.color);
          popups.spawn(e.x + ENEMY_W / 2, e.y + ENEMY_H / 2, `+${k.points}`, k.color);
          awardScore(k.points);
          sound.score();
        }
      }
      if (zeroDay && b.y > -50 && b.x > zeroDay.x && b.x < zeroDay.x + 40 && Math.abs(b.y - zeroDay.y) < 14) {
        const bonus = saucerPoints();
        awardScore(bonus);
        spawnBurst(zeroDay.x + 20, zeroDay.y, SAUCER_COLOR);
        popups.spawn(zeroDay.x + 20, zeroDay.y + 4, `+${bonus}`, SAUCER_COLOR, {
          size: bonus >= 300 ? 22 : 18,
          life: 1300,
          rise: 28,
          hold: 0.65,
        });
        sound.score();
        zeroDay = null;
        zeroDayTimer = (6000 + Math.random() * 6000) * levelConfig(level).zeroDayMul;
        b.y = -100;
      }
    }

    for (const b of enemyBullets) {
      for (const brick of firewalls.flat()) {
        if (!brick.alive) continue;
        if (b.x > brick.x && b.x < brick.x + BRICK && b.y > brick.y && b.y < brick.y + BRICK) {
          brick.alive = false;
          b.y = height + 100;
        }
      }
      if (b.y > player.y && b.y < player.y + PLAYER_H && b.x > player.x && b.x < player.x + PLAYER_W) {
        b.y = height + 100;
        lives -= 1;
        hud.setLives(lives);
        sound.hit();
        if (lives <= 0) {
          gameOver("PRODUCTION'S DOWN", "Production's down. Press Enter to retry.");
        }
      }
    }

    if (alive_.some((e) => e.y + ENEMY_H >= player.y)) {
      gameOver("THEY REACHED PROD", "The incidents reached prod. Press Enter to retry.");
    }
  }

  function drawSprite(ctx, bitmap, x, y, w, h, color) {
    const rows = bitmap.length;
    const cols = bitmap[0].length;
    const bw = w / cols;
    const bh = h / rows;
    ctx.fillStyle = color;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (bitmap[r][c] === "#") ctx.fillRect(x + c * bw, y + r * bh, Math.ceil(bw), Math.ceil(bh));
      }
    }
  }

  function draw(ctx) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    if (zeroDay) {
      drawSprite(ctx, SPRITES.saucer[0], zeroDay.x, zeroDay.y - 8, 44, 18, SAUCER_COLOR);
    }

    const dropOffset = dropAnim ? dropAnim.amount * (1 - easeOutQuad(Math.min(1, dropAnim.t / dropAnim.duration))) : 0;
    const spawnOffset = spawnAnim ? -40 * (1 - easeOutQuad(Math.min(1, spawnAnim.t / spawnAnim.duration))) : 0;
    enemies
      .filter((e) => e.alive)
      .forEach((e) => {
        const k = KIND[Object.keys(KIND).find((key) => KIND[key].name === e.kind)];
        const bitmap = SPRITES[e.kind][walkFrame];
        drawSprite(ctx, bitmap, e.x, e.y - dropOffset + spawnOffset, ENEMY_W, ENEMY_H, k.color);
      });

    firewalls.flat().forEach((brick) => {
      if (!brick.alive) return;
      ctx.fillStyle = BUNKER_COLOR;
      ctx.fillRect(brick.x, brick.y, BRICK, BRICK);
    });

    particles.forEach((p) => {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.globalAlpha = 1;
    });

    ctx.fillStyle = BULLET_COLOR;
    ctx.shadowColor = BULLET_COLOR;
    ctx.shadowBlur = 6;
    bullets.forEach((b) => ctx.fillRect(b.x, b.y, 4, 10));
    ctx.shadowBlur = 0;
    ctx.fillStyle = ENEMY_BULLET_COLOR;
    enemyBullets.forEach((b) => ctx.fillRect(b.x, b.y, 4, 10));

    drawSprite(ctx, SPRITES.player[0], player.x, player.y, PLAYER_W, PLAYER_H, PLAYER_COLOR);

    popups.draw(ctx);

    if (cleared) drawBanner(ctx, width, `LEVEL ${level} PATCHED`, `Enter for level ${level + 1}`);
    else if (!alive) {
      drawGameOverBanner(ctx, width, { title: overTitle ?? "GAME OVER", stat: `Score ${score} · Level ${level}` });
    }
  }

  function onEnter() {
    if (!alive) reset();
    else if (cleared) nextLevel();
  }

  reset();
  return { name: "on-call", update, draw, keydown, keyup, releaseKeys: () => keys.clear(), onEnter, reset };
}
