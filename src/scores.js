// Local scoreboard. The hosted version keeps a shared board behind an API;
// this one has the same interface but stores scores in the browser.
const STORAGE_KEY = "arcade-scores";
const KEEP = 10;

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

export async function mintSession(game) {
  return game;
}

export async function fetchTopScores(game, limit = KEEP) {
  return (load()[game] || []).slice(0, limit);
}

export async function fetchAllTopScores() {
  return load();
}

export async function submitScore({ token: game, name, score, level }) {
  const all = load();
  const entry = { name, score, level };
  const board = [...(all[game] || []), entry].sort((a, b) => b.score - a.score);
  all[game] = board.slice(0, KEEP);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    return { ok: false };
  }
  return { ok: true, rank: board.indexOf(entry) + 1 };
}

export function renderScoreRows(container, scores, highlightRank) {
  container.textContent = "";
  if (!scores || scores.length === 0) {
    const p = document.createElement("p");
    p.className = "scores-empty";
    p.textContent = "No scores yet. Be the first.";
    container.appendChild(p);
    return;
  }
  scores.forEach((row, i) => {
    const line = document.createElement("div");
    line.className = "score-row";
    if (highlightRank && i + 1 === highlightRank) line.classList.add("is-you");

    const rank = document.createElement("span");
    rank.className = "score-rank";
    rank.textContent = String(i + 1).padStart(2, "0");

    const name = document.createElement("span");
    name.className = "score-name";
    name.textContent = row.name;

    const value = document.createElement("span");
    value.className = "score-value";
    value.textContent = String(row.score).padStart(5, "0");

    line.append(rank, name, value);
    container.appendChild(line);
  });
}
