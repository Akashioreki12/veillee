// Storage layer: chrome.storage.local in the extension, localStorage when the
// page is opened directly (handy for previewing the design without installing).

const ext = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

export const DEFAULT_BLOCKLIST = [
  "youtube.com", "instagram.com", "tiktok.com", "x.com", "twitter.com",
  "facebook.com", "reddit.com", "netflix.com", "twitch.tv",
];

export function defaults() {
  const nav = (globalThis.navigator?.language || "en").toLowerCase();
  const fr = nav.startsWith("fr");
  return {
    settings: {
      name: "",
      lang: nav.startsWith("ar") ? "ar" : fr ? "fr" : "en",
      focusMin: 25,
      shortMin: 5,
      longMin: 15,
      sessionsBeforeLong: 4,
      dailyGoalMin: 120,
      autoStartBreaks: true,
      autoStartFocus: false,
      sound: true,
      scene: "auto",
      reducedMotion: false,
      blockDuringFocus: true,
      blockList: DEFAULT_BLOCKLIST.slice(),
      ambient: "off",
      ambientVolume: 0.35,
      limits: [],
    },
    timer: {
      mode: "focus",
      status: "idle",
      endsAt: 0,
      startedAt: 0,
      durationMs: 25 * 60000,
      remainingMs: 25 * 60000,
      cycle: 0,
      task: "",
      taskId: null,
      phase: "focus-0",
    },
    todos: {},
    plans: {},
    stats: { days: {}, totalMin: 0, sessions: 0, resisted: 0, stoppedEarly: 0 },
    mascot: { name: "Pip", accessory: "headphones" },
    allow: {},
    usage: {},
    lastEvent: null,
  };
}

const KEYS = Object.keys(defaults());

function mergeDeep(base, value) {
  if (value === undefined || value === null) return base;
  if (typeof base !== "object" || Array.isArray(base) || base === null) return value;
  const out = { ...base };
  for (const k of Object.keys(value)) out[k] = mergeDeep(base[k], value[k]);
  return out;
}

export async function load() {
  const d = defaults();
  let raw = {};
  if (ext) {
    raw = await chrome.storage.local.get(KEYS);
  } else {
    for (const k of KEYS) {
      const v = localStorage.getItem("clairiere." + k);
      if (v) raw[k] = JSON.parse(v);
    }
  }
  const out = {};
  for (const k of KEYS) out[k] = mergeDeep(d[k], raw[k]);
  // user-owned maps must not keep default entries
  out.todos = raw.todos || {};
  out.plans = raw.plans || {};
  out.allow = raw.allow || {};
  out.usage = raw.usage || {};
  if (raw.settings?.limits) out.settings.limits = raw.settings.limits;
  if (raw.settings?.blockList) out.settings.blockList = raw.settings.blockList;
  return out;
}

export async function save(patch) {
  if (ext) return chrome.storage.local.set(patch);
  for (const [k, v] of Object.entries(patch)) localStorage.setItem("clairiere." + k, JSON.stringify(v));
  window.dispatchEvent(new CustomEvent("clairiere-change", { detail: patch }));
}

export function onChange(cb) {
  if (ext) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      const patch = {};
      for (const [k, v] of Object.entries(changes)) patch[k] = v.newValue;
      cb(patch);
    });
  } else {
    window.addEventListener("storage", (e) => {
      if (e.key?.startsWith("clairiere.")) cb({ [e.key.slice(10)]: JSON.parse(e.newValue) });
    });
  }
}

export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(key, n) {
  const [y, m, d] = key.split("-").map(Number);
  return dateKey(new Date(y, m - 1, d + n));
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const isExtension = !!ext;
