import { test } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
};
globalThis.window = globalThis;

const { createOnCallGame } = await import("../src/onCall.js");
const { createLoadBalancerGame } = await import("../src/loadBalancer.js");
const { createSnakeGame } = await import("../src/snake.js");
const { fetchTopScores, submitScore } = await import("../src/scores.js");

// A canvas context that accepts every call and draws nothing.
const ctx = new Proxy(
  {},
  {
    get: (t, k) =>
      k in t ? t[k] : (...a) => (k === "measureText" ? { width: String(a[0]).length * 8 } : { addColorStop() {} }),
    set: (t, k, v) => ((t[k] = v), true),
  }
);

const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "];
const games = { "On-Call": createOnCallGame, "Load Balancer": createLoadBalancerGame, Snake: createSnakeGame };

for (const [name, create] of Object.entries(games)) {
  test(`${name} survives five minutes of button mashing`, () => {
    let score = 0;
    const hud = {
      setScore: (v) => (score = v),
      setLives() {},
      setLevel() {},
      setMessage() {},
      gameOver() {},
    };
    const game = create({ size: 480, hud });
    for (let frame = 0; frame < 300 * 60; frame++) {
      if (frame % 9 === 0) {
        const key = KEYS[Math.floor(Math.random() * KEYS.length)];
        const e = { key, preventDefault() {} };
        game.keydown?.(e);
        if (frame % 18 === 0) game.keyup?.(e);
      }
      if (frame % 240 === 0) game.onEnter?.();
      game.update(1000 / 60);
      if (frame % 10 === 0) game.draw(ctx);
      assert.ok(Number.isFinite(score) && score >= 0, `bad score ${score} at frame ${frame}`);
    }
  });
}

test("the scoreboard ranks, sorts and keeps ten", async () => {
  for (let i = 1; i <= 12; i++) await submitScore({ token: "snake", name: "AAA", score: i * 10, level: 1 });
  const { rank } = await submitScore({ token: "snake", name: "BBB", score: 115, level: 2 });
  const top = await fetchTopScores("snake");
  assert.equal(rank, 2);
  assert.equal(top.length, 10);
  assert.deepEqual(top.slice(0, 3).map((s) => s.score), [120, 115, 110]);
});
