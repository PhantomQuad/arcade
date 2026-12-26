const STORAGE_KEY = "arcade-sound";
let ctx = null;
let enabled = typeof localStorage !== "undefined" && localStorage.getItem(STORAGE_KEY) === "on";

function ensureCtx() {
  if (!ctx) {
    const AudioContextClass = window.AudioContext || window["webkitAudioContext"];
    ctx = new AudioContextClass();
  }
  return ctx;
}

function beep(freq = 440, duration = 0.08, type = "square", gain = 0.06) {
  if (!enabled) return;
  const audio = ensureCtx();
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  osc.connect(g).connect(audio.destination);
  const now = audio.currentTime;
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.start(now);
  osc.stop(now + duration);
}

export const sound = {
  isEnabled: () => enabled,
  toggle() {
    enabled = !enabled;
    if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    if (enabled) ensureCtx();
    return enabled;
  },
  eat: () => beep(660, 0.06, "square", 0.05),
  score: () => beep(880, 0.08, "square", 0.05),
  hit: () => beep(140, 0.25, "sawtooth", 0.07),
  gameOver: () => beep(90, 0.4, "sawtooth", 0.08),
  clear: () => beep(1040, 0.18, "square", 0.06),
  step: (high) => beep(high ? 110 : 82, 0.045, "square", 0.03),
  coin: () => {
    beep(988, 0.07, "square", 0.06);
    setTimeout(() => beep(1319, 0.16, "square", 0.06), 70);
  },
  capsule: () => {
    beep(587, 0.05, "square", 0.05);
    setTimeout(() => beep(880, 0.09, "square", 0.05), 55);
  },
  laser: () => beep(1240, 0.035, "sawtooth", 0.03),
  split: () => {
    beep(523, 0.05, "square", 0.05);
    setTimeout(() => beep(784, 0.05, "square", 0.05), 55);
    setTimeout(() => beep(1047, 0.1, "square", 0.05), 110);
  },
  warp: () => {
    beep(1319, 0.06, "square", 0.06);
    setTimeout(() => beep(880, 0.06, "square", 0.06), 65);
    setTimeout(() => beep(587, 0.16, "square", 0.06), 130);
  },
};
