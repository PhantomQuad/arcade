import { createSnakeGame } from "./snake.js";
import { createOnCallGame } from "./onCall.js";
import { createLoadBalancerGame } from "./loadBalancer.js";
import { createEngine } from "./engine.js";
import { bindDeck, bindScreenTap } from "./touch.js";
import { sound } from "./sound.js";
import { mintSession, fetchTopScores, fetchAllTopScores, submitScore, renderScoreRows } from "./scores.js";

const NAME_KEY = "arcade-initials";
const NAME_RE = /^[A-Z0-9]{2,3}$/;

(async () => {
  const plates = document.querySelectorAll("[data-scores]");
  if (plates.length === 0) return;
  const all = await fetchAllTopScores();
  plates.forEach((plate) => {
    if (all === null) {
      plate.textContent = "";
      const p = document.createElement("span");
      p.className = "score-plate-loading";
      p.textContent = "Scores offline";
      plate.appendChild(p);
    } else {
      renderScoreRows(plate, (all[plate.dataset.scores] || []).slice(0, 3));
    }
  });
})();

const canvas = document.getElementById("arcade-canvas");
const dialog = document.getElementById("arcade-play");
if (!canvas || !dialog) {
  // Nothing to wire up on pages without the arcade overlay.
} else {
  const scoreEl = document.getElementById("arcade-score");
  const livesEl = document.getElementById("arcade-lives");
  const livesRow = document.getElementById("play-lives-row");
  const levelEl = document.getElementById("arcade-level");
  const messageEl = document.getElementById("arcade-message");
  const soundBtn = document.getElementById("arcade-sound-toggle");
  const exitBtn = document.getElementById("play-exit");
  const titleEl = document.getElementById("play-title");
  const screenEl = dialog.querySelector(".play-screen");
  const screenFrame = dialog.querySelector(".screen-frame");
  const decks = dialog.querySelectorAll(".touch-deck");

  const scoreEntry = document.getElementById("score-entry");
  const nameInput = document.getElementById("score-name-input");
  const scoreError = document.getElementById("score-error");
  const scoreSubmitBtn = document.getElementById("score-submit");
  const scoreSkipBtn = document.getElementById("score-skip");
  const scoreTable = document.getElementById("score-table");
  const scoreTableRows = document.getElementById("score-table-rows");
  const scoreTableTitle = document.getElementById("score-table-title");
  const scoreTableCloseBtn = document.getElementById("score-table-close");

  const GAMES = {
    "on-call": { title: "On-Call", accent: "#ff4d94", hasLives: true },
    "load-balancer": { title: "Load Balancer", accent: "#3dd6ff", hasLives: true },
    snake: { title: "Snake", accent: "#3ddb7a", hasLives: false },
  };

  // Every run gets its own token, because the server accepts each one only once.
  let currentToken = null;
  let run = 0;
  let currentGameKey = null;
  let pending = null;

  function focusCanvas() {
    if (!dialog.open) return;
    canvas.focus({ preventScroll: true });
  }

  function closePanels() {
    scoreEntry.hidden = true;
    scoreTable.hidden = true;
    engine.setLocked(false);
    focusCanvas();
  }

  // False once the player has moved on, so a slow reply cannot cover a new game.
  const isCurrent = (id) => id === run && dialog.open;

  function newRun() {
    run += 1;
    const id = run;
    currentToken = null;
    mintSession(currentGameKey).then((token) => {
      if (id === run) currentToken = token;
    });
  }

  function setScoreError(text) {
    scoreError.textContent = text;
    nameInput.removeAttribute("aria-invalid");
  }

  async function showScoreTable(highlightRank) {
    const id = run;
    const scores = await fetchTopScores(currentGameKey, 10);
    if (!isCurrent(id)) return;
    scoreTableTitle.textContent = `Top scores: ${GAMES[currentGameKey]?.title ?? ""}`;
    renderScoreRows(scoreTableRows, scores, highlightRank);
    scoreEntry.hidden = true;
    scoreTable.hidden = false;
    scoreTableCloseBtn.focus();
  }

  async function handleGameOver({ score, level }) {
    if (!currentToken || score <= 0) return;
    const id = run;
    const token = currentToken;
    // Hold the retry key while the board loads, or a quick Enter loses the score.
    engine.setLocked(true);
    const top = await fetchTopScores(currentGameKey, 10);
    if (!isCurrent(id)) return;
    if (!top || (top.length >= 10 && score <= top[top.length - 1].score)) {
      engine.setLocked(false);
      return;
    }

    pending = { token, score, level };
    setScoreError("");
    nameInput.value = localStorage.getItem(NAME_KEY) || "";
    scoreEntry.hidden = false;
    scoreTable.hidden = true;
    nameInput.focus();
    nameInput.select();
  }

  const hud = {
    setScore: (v) => (scoreEl.textContent = String(v).padStart(4, "0")),
    setLives: (v) => (livesEl.textContent = v >= 0 ? "*".repeat(v) : ""),
    setLevel: (v) => (levelEl.textContent = String(v).padStart(2, "0")),
    setMessage: (v) => (messageEl.textContent = v),
    gameOver: (info) => handleGameOver(info),
    newRun,
  };

  const factories = {
    "on-call": () => createOnCallGame({ size: 480, hud }),
    "load-balancer": () => createLoadBalancerGame({ size: 480, hud }),
    snake: () => createSnakeGame({ size: 480, hud }),
  };

  const engine = createEngine({ canvas, hud, factories });

  decks.forEach((deck) => bindDeck(deck, engine));
  bindScreenTap(screenEl, engine, { allowSwipe: () => engine.currentKey === "snake" });

  function fitCanvas() {
    const box = screenEl.getBoundingClientRect();
    const avail = Math.max(1, Math.min(box.width, box.height));
    // The screen bezel itself (not just the canvas) is sized to a square here,
    // so the game's frame is never bigger than the game: no dead margin inside
    // the visible bezel where the ball/paddle can never actually reach.
    const scale = Math.max(1, Math.floor(avail / 480));
    const integerSize = 480 * scale;
    // Prefer a crisp integer pixel scale, but don't leave a big empty
    // margin inside the screen bezel just to keep it: fill the box once
    // the integer step would waste more than ~8% of the available space.
    const size = avail >= 480 && integerSize / avail >= 0.92 ? integerSize : avail;
    screenFrame.style.width = `${size}px`;
    screenFrame.style.height = `${size}px`;
  }

  let lastCoinButton = null;

  function openGame(key, sourceButton) {
    const meta = GAMES[key];
    if (!meta) return;
    lastCoinButton = sourceButton || null;
    currentGameKey = key;

    titleEl.textContent = meta.title;
    titleEl.style.color = meta.accent;
    titleEl.style.textShadow = `0 0 10px ${meta.accent}66`;
    livesRow.style.display = meta.hasLives ? "inline" : "none";
    closePanels();

    decks.forEach((deck) => {
      deck.hidden = deck.dataset.deck !== key;
    });

    dialog.showModal();
    focusCanvas();
    fitCanvas();
    engine.start(key);
    engine.bindKeyboard();
  }

  dialog.addEventListener("close", () => {
    engine.stop();
    engine.unbindKeyboard();
    closePanels();
    lastCoinButton?.focus();
  });

  dialog.addEventListener("keydown", (e) => {
    // A focused button already handles Enter itself.
    if (e.key !== "Enter" || e.target.closest("button")) return;
    if (!scoreEntry.hidden) {
      e.preventDefault();
      scoreSubmitBtn.click();
    } else if (!scoreTable.hidden) {
      e.preventDefault();
      scoreTableCloseBtn.click();
    }
  });

  new ResizeObserver(() => {
    if (dialog.open) fitCanvas();
  }).observe(screenEl);

  exitBtn.addEventListener("click", () => dialog.close());

  scoreSubmitBtn.addEventListener("click", async () => {
    const name = nameInput.value.trim().toUpperCase();
    if (!NAME_RE.test(name)) {
      setScoreError("Enter 2 or 3 letters or numbers.");
      nameInput.setAttribute("aria-invalid", "true");
      nameInput.focus();
      return;
    }
    localStorage.setItem(NAME_KEY, name);
    setScoreError("");
    const id = run;
    scoreSubmitBtn.disabled = true;
    const result = await submitScore({ ...pending, name });
    scoreSubmitBtn.disabled = false;
    if (!isCurrent(id) || scoreEntry.hidden) return;
    if (!result.ok) {
      setScoreError(result.error || "Score not saved. Try again, or skip.");
      scoreSubmitBtn.focus();
      return;
    }
    await showScoreTable(result.rank);
  });

  scoreSkipBtn.addEventListener("click", () => {
    closePanels();
  });

  scoreTableCloseBtn.addEventListener("click", () => {
    closePanels();
  });

  document.querySelectorAll(".coin-door").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.classList.contains("is-dropping")) return;
      const key = btn.dataset.coin;
      btn.classList.add("is-dropping");
      sound.coin();
      setTimeout(() => {
        btn.classList.remove("is-dropping");
        openGame(key, btn);
      }, 350);
    });
  });

  function syncSoundLabel() {
    soundBtn.textContent = sound.isEnabled() ? "SOUND: ON" : "SOUND: OFF";
  }
  soundBtn.addEventListener("click", () => {
    sound.toggle();
    syncSoundLabel();
    focusCanvas();
  });
  syncSoundLabel();
}
