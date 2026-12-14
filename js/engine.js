// Pure timer + progress logic, shared by the new tab page and the service worker.
import { dateKey } from "./store.js";

export function durationFor(mode, s) {
  const min = mode === "focus" ? s.focusMin : mode === "short" ? s.shortMin : s.longMin;
  return Math.max(1, Math.round(min)) * 60000;
}

export function remaining(t, now = Date.now()) {
  return t.status === "running" ? Math.max(0, t.endsAt - now) : t.remainingMs;
}

export function start(t, now = Date.now()) {
  if (t.status === "running") return t;
  return { ...t, status: "running", endsAt: now + t.remainingMs, startedAt: t.startedAt || now };
}

export function pause(t, now = Date.now()) {
  if (t.status !== "running") return t;
  return { ...t, status: "paused", remainingMs: Math.max(0, t.endsAt - now), endsAt: 0 };
}

export function setMode(t, mode, settings) {
  const d = durationFor(mode, settings);
  return { ...t, mode, status: "idle", endsAt: 0, startedAt: 0, durationMs: d, remainingMs: d, phase: `${mode}-${Date.now()}` };
}

function addFocusMinutes(stats, minutes, now, countSession) {
  const key = dateKey(new Date(now));
  const days = { ...stats.days };
  const day = { focusMin: 0, sessions: 0, ...(days[key] || {}) };
  day.focusMin += minutes;
  if (countSession) day.sessions += 1;
  days[key] = day;
  return {
    ...stats,
    days,
    totalMin: (stats.totalMin || 0) + minutes,
    sessions: (stats.sessions || 0) + (countSession ? 1 : 0),
  };
}

// Phase reached zero. Returns the next timer, updated stats and an event.
export function complete(t, stats, s, now = Date.now()) {
  if (t.mode === "focus") {
    const minutes = Math.round(t.durationMs / 60000);
    const cycle = (t.cycle || 0) + 1;
    const next = cycle % s.sessionsBeforeLong === 0 ? "long" : "short";
    const d = durationFor(next, s);
    const run = s.autoStartBreaks;
    return {
      timer: { ...t, mode: next, cycle, status: run ? "running" : "idle", durationMs: d, remainingMs: d, endsAt: run ? now + d : 0, startedAt: run ? now : 0, phase: `${next}-${now}` },
      stats: addFocusMinutes(stats, minutes, now, true),
      event: { type: "focus-done", minutes, at: now, task: t.task },
    };
  }
  const d = durationFor("focus", s);
  const run = s.autoStartFocus;
  return {
    timer: { ...t, mode: "focus", status: run ? "running" : "idle", durationMs: d, remainingMs: d, endsAt: run ? now + d : 0, startedAt: run ? now : 0, phase: `focus-${now}` },
    stats,
    event: { type: "break-done", at: now },
  };
}

// Stopping early never punishes: whole minutes already spent still count.
export function stop(t, stats, s, now = Date.now()) {
  let nextStats = stats;
  let event = null;
  if (t.mode === "focus" && t.status !== "idle") {
    const spent = Math.floor((t.durationMs - remaining(t, now)) / 60000);
    if (spent >= 1) nextStats = addFocusMinutes(stats, spent, now, false);
    nextStats = { ...nextStats, stoppedEarly: (nextStats.stoppedEarly || 0) + 1 };
    event = { type: "stopped", minutes: spent, at: now };
  }
  return { timer: setMode(t, t.mode, s), stats: nextStats, event };
}

// ----- Progress model for Pip -----
export const LEVELS = [0, 60, 180, 360, 600, 960, 1440, 2100, 3000, 4200, 6000];

export function levelInfo(totalMin) {
  let lvl = 1;
  for (let i = 0; i < LEVELS.length; i++) if (totalMin >= LEVELS[i]) lvl = i + 1;
  const cur = LEVELS[lvl - 1] ?? LEVELS[LEVELS.length - 1];
  const next = LEVELS[lvl] ?? null;
  const pct = next ? (totalMin - cur) / (next - cur) : 1;
  return { level: lvl, cur, next, pct: Math.max(0, Math.min(1, pct)) };
}

export const ACCESSORIES = [
  { id: "none", level: 1 },
  { id: "scarf", level: 2 },
  { id: "headphones", level: 1 },
  { id: "plume", level: 4 },
  { id: "cape", level: 5 },
  { id: "crown", level: 7 },
];

// Sprout stage for today: 0 seed, 1 sprout, 2 two leaves, 3 bud, 4 bloom
export function sproutStage(todayMin, goalMin) {
  if (todayMin <= 0) return 0;
  const r = todayMin / Math.max(1, goalMin);
  if (r >= 1) return 4;
  if (r >= 0.6) return 3;
  if (r >= 0.25) return 2;
  return 1;
}

export function streak(days, today = dateKey()) {
  const has = (k) => (days[k]?.focusMin || 0) > 0;
  const d = new Date();
  let n = 0;
  if (!has(today)) d.setDate(d.getDate() - 1); // today not started yet: streak still alive
  while (has(dateKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------------------------------------------------------------- site rules
export const hostMatches = (host, d) => host === d || host.endsWith("." + d);

export function normalizeDomain(input) {
  const d = String(input || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d) ? d : null;
}

export function usedMin(st, domain, day = dateKey()) {
  return Math.floor((st.usage?.[day]?.[domain] || 0) / 60);
}

// Why a host is blocked right now: "focus", "limit" or null.
export function blockReason(st, host, now = Date.now()) {
  const s = st.settings;
  const allowed = (d) => (st.allow?.[d] || 0) > now;
  const lim = (s.limits || []).find((l) => hostMatches(host, l.domain));
  if (lim && !allowed(lim.domain) && (st.usage?.[dateKey()]?.[lim.domain] || 0) >= lim.minutes * 60) return { reason: "limit", domain: lim.domain, minutes: lim.minutes };
  const t = st.timer;
  const d = s.blockList.find((x) => hostMatches(host, x));
  if (d && s.blockDuringFocus && t.status === "running" && t.mode === "focus" && !allowed(d)) return { reason: "focus", domain: d };
  return null;
}
