import { load, save } from "./js/store.js";
import * as E from "./js/engine.js";
import { tFor } from "./js/i18n.js";

const ALLOW_MIN = 5;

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
    silent: false,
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
  await chrome.action.setBadgeBackgroundColor({ color: tm.mode === "focus" ? "#C6F36B" : "#7FD3F2" });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: "#142010" });
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function rebuildRules(st) {
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = old.map((r) => r.id);
  const s = st.settings;
  const active = s.blockDuringFocus && st.timer.status === "running" && st.timer.mode === "focus";
  const addRules = [];
  if (active) {
    const canRedirect = await chrome.permissions.contains({ origins: ["<all_urls>"] });
    const now = Date.now();
    let id = 1;
    for (const d of s.blockList) {
      if ((st.allow[d] || 0) > now) continue;
      const regexFilter = `^https?://([a-z0-9-]+\\.)*${esc(d)}(/.*)?$`;
      addRules.push({
        id: id++,
        priority: 1,
        condition: { regexFilter, resourceTypes: ["main_frame"] },
        action: canRedirect
          ? { type: "redirect", redirect: { regexSubstitution: chrome.runtime.getURL("blocked.html") + "?u=\\0" } }
          : { type: "block" },
      });
    }
  }
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  // schedule the end of the nearest temporary allowance
  const next = Object.values(st.allow).filter((x) => x > Date.now()).sort()[0];
  await chrome.alarms.clear("allow-end");
  if (next) chrome.alarms.create("allow-end", { when: next + 500 });
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  chrome.alarms.create("badge", { periodInMinutes: 0.5 });
  if (reason === "install") chrome.tabs.create({ url: "newtab.html" });
  await sync();
});
chrome.runtime.onStartup.addListener(async () => {
  chrome.alarms.create("badge", { periodInMinutes: 0.5 });
  await finishIfDue();
  await sync();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.timer || changes.settings || changes.allow) sync();
});

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name === "phase-end") await finishIfDue();
  if (a.name === "badge") { await finishIfDue(); await badge(await load()); }
  if (a.name === "allow-end") {
    const st = await load();
    const now = Date.now();
    const allow = Object.fromEntries(Object.entries(st.allow).filter(([, v]) => v > now));
    await save({ allow });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.type === "check") await finishIfDue();
    if (msg.type === "rebuild") await sync();
    if (msg.type === "allow" && typeof msg.domain === "string") {
      const st = await load();
      if (st.settings.blockList.includes(msg.domain)) {
        await save({ allow: { ...st.allow, [msg.domain]: Date.now() + ALLOW_MIN * 60000 } });
      }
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
