import { load, save, dateKey } from "./js/store.js";
import * as E from "./js/engine.js";
import { tFor } from "./js/i18n.js";

const ALLOW_CHOICES = [5, 15, 30];
const BLOCK_PAGE = chrome.runtime.getURL("blocked.html");

// ---------------------------------------------------------------- timer
async function finishIfDue() {
  const st = await load();
  const tm = st.timer;
  if (tm.status !== "running" || Date.now() < tm.endsAt - 1000) return;
  const r = E.complete(tm, st.stats, st.settings);
  await save({ timer: r.timer, stats: r.stats, lastEvent: r.event });
  const l = st.settings.lang;
  const focus = r.event.type === "focus-done";
  chrome.notifications.create("phase-" + r.event.at, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: tFor(l, focus ? "notifFocus" : "notifBreak"),
    message: tFor(l, focus ? "notifFocusBody" : "notifBreakBody", { m: r.event.minutes }),
  });
}

async function sync() {
  const st = await load();
  const tm = st.timer;
  await chrome.alarms.clear("phase-end");
  if (tm.status === "running") chrome.alarms.create("phase-end", { when: Math.max(Date.now() + 500, tm.endsAt) });
  await badge(st);
  await rebuildRules(st);
}

async function badge(st) {
  const tm = st.timer;
  if (tm.status === "idle") { await chrome.action.setBadgeText({ text: "" }); return; }
  const min = Math.ceil(E.remaining(tm) / 60000);
  await chrome.action.setBadgeText({ text: tm.status === "paused" ? "II" : String(min) });
  await chrome.action.setBadgeBackgroundColor({ color: tm.mode === "focus" ? "#FFB454" : "#5FD3C4" });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: "#241634" });
}

// ---------------------------------------------------------------- blocking rules
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasHostAccess = () => chrome.permissions.contains({ origins: ["<all_urls>"] });

// Domains blocked right now, with the reason.
function blockedNow(st, now = Date.now()) {
  const out = new Map();
  const s = st.settings;
  const day = dateKey();
  for (const l of s.limits || []) {
    if ((st.allow[l.domain] || 0) > now) continue;
    if ((st.usage?.[day]?.[l.domain] || 0) >= l.minutes * 60) out.set(l.domain, "limit");
  }
  const t = st.timer;
  if (s.blockDuringFocus && t.status === "running" && t.mode === "focus") {
    for (const d of s.blockList) if (!out.has(d) && (st.allow[d] || 0) <= now) out.set(d, "focus");
  }
  return out;
}

async function rebuildRules(st) {
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  const blocked = blockedNow(st);
  const canRedirect = await hasHostAccess();
  const addRules = [];
  let id = 1;
  for (const [d, reason] of blocked) {
    addRules.push({
      id: id++,
      priority: 1,
      condition: { regexFilter: `^https?://([a-z0-9-]+\\.)*${esc(d)}(/.*)?$`, resourceTypes: ["main_frame"] },
      action: canRedirect
        ? { type: "redirect", redirect: { regexSubstitution: `${BLOCK_PAGE}?r=${reason}&u=\\0` } }
        : { type: "block" },
    });
  }
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id), addRules });
  if (canRedirect && blocked.size) await sweepTabs(blocked);
  // wake up when the nearest "just 5 minutes" ends
  const next = Object.values(st.allow).filter((x) => x > Date.now()).sort((a, b) => a - b)[0];
  await chrome.alarms.clear("allow-end");
  if (next) chrome.alarms.create("allow-end", { when: next + 500 });
}

// Tabs already open on a site that just got blocked are sent to the reminder page.
async function sweepTabs(blocked) {
  const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  for (const tab of tabs) {
    let host;
    try { host = new URL(tab.url).hostname.replace(/^www\./, ""); } catch { continue; }
    for (const [d, reason] of blocked) {
      if (E.hostMatches(host, d)) {
        chrome.tabs.update(tab.id, { url: `${BLOCK_PAGE}?r=${reason}&u=${encodeURIComponent(tab.url)}` }).catch(() => {});
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- time tracking for daily limits
// One open "segment": which limited site is in front of the user, since when.
// Every event (tab switch, navigation, window focus, screen lock) closes it and opens a new one.
let queue = Promise.resolve();
const track = () => (queue = queue.then(flush).catch(() => {}));

async function frontHost() {
  const win = await chrome.windows.getLastFocused().catch(() => null);
  if (!win || !win.focused) return null;
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab?.url || !/^https?:/.test(tab.url)) return null;
  try { return new URL(tab.url).hostname.replace(/^www\./, ""); } catch { return null; }
}

async function flush() {
  const st = await load();
  const limits = st.settings.limits || [];
  const now = Date.now();
  const { seg } = await chrome.storage.session.get("seg");
  if (seg?.domain && seg.since) {
    const sec = Math.min(now - seg.since, 120000) / 1000; // never count a gap longer than 2 min
    const lim = limits.find((l) => l.domain === seg.domain);
    if (sec > 0.5 && lim) {
      const day = dateKey();
      const today = { ...(st.usage?.[day] || {}) };
      const before = today[seg.domain] || 0;
      today[seg.domain] = before + sec;
      const usage = { [day]: today };
      for (const k of Object.keys(st.usage || {}).sort().slice(-13)) if (k !== day) usage[k] = st.usage[k];
      await save({ usage });
      if (before < lim.minutes * 60 && today[seg.domain] >= lim.minutes * 60) await rebuildRules({ ...st, usage });
    }
  }
  let domain = null;
  const locked = chrome.idle ? (await chrome.idle.queryState(300)) === "locked" : false;
  if (!locked && limits.length) {
    const host = await frontHost();
    if (host) domain = limits.find((l) => E.hostMatches(host, l.domain))?.domain || null;
  }
  await chrome.storage.session.set({ seg: { domain, since: now } });
  // a new day clears yesterday's limit blocks
  const { ruleDay } = await chrome.storage.session.get("ruleDay");
  if (ruleDay !== dateKey()) { await chrome.storage.session.set({ ruleDay: dateKey() }); await rebuildRules(await load()); }
}

chrome.tabs.onActivated.addListener(track);
chrome.tabs.onUpdated.addListener((id, info, tab) => { if (info.url && tab.active) track(); });
chrome.windows.onFocusChanged.addListener(track);
chrome.idle?.onStateChanged.addListener(track);

// ---------------------------------------------------------------- lifecycle
function ensureAlarms() { chrome.alarms.create("tick", { periodInMinutes: 0.5 }); }

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  ensureAlarms();
  if (reason === "install") chrome.tabs.create({ url: "newtab.html" });
  await sync();
});
chrome.runtime.onStartup.addListener(async () => {
  ensureAlarms();
  await finishIfDue();
  await sync();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.timer || changes.settings || changes.allow) sync();
});

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name === "phase-end") await finishIfDue();
  if (a.name === "tick") { await finishIfDue(); await badge(await load()); track(); }
  if (a.name === "allow-end") {
    const st = await load();
    const now = Date.now();
    await save({ allow: Object.fromEntries(Object.entries(st.allow).filter(([, v]) => v > now)) });
  }
});

chrome.permissions.onAdded.addListener(() => sync());

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.type === "check") await finishIfDue();
    if (msg.type === "rebuild") await sync();
    if (msg.type === "allow" && typeof msg.domain === "string") {
      const st = await load();
      const known = st.settings.blockList.includes(msg.domain) || (st.settings.limits || []).some((l) => l.domain === msg.domain);
      const min = ALLOW_CHOICES.includes(msg.minutes) ? msg.minutes : 5;
      const from = Math.max(Date.now(), st.allow[msg.domain] || 0);
      if (known) await save({ allow: { ...st.allow, [msg.domain]: from + min * 60000 } });
    }
    if (msg.type === "resisted") {
      const st = await load();
      await save({ stats: { ...st.stats, resisted: (st.stats.resisted || 0) + 1 } });
    }
    reply({ ok: true });
  })();
  return true;
});

chrome.notifications.onClicked.addListener(() => chrome.tabs.create({ url: "newtab.html" }));
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: "newtab.html" }));
