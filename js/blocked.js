import { load, onChange, dateKey } from "./store.js";
import * as E from "./engine.js";
import { t, setLang } from "./i18n.js";
import { Room } from "./room.js";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const target = params.get("u") || "";
let host = "";
try { host = new URL(target).hostname.replace(/^www\./, ""); } catch {}
const safeTarget = /^https?:\/\//.test(target) ? target : "";

(async () => {
  let st = await load();
  setLang(st.settings.lang);
  const room = new Room($("#scene"), $("#bubble"));
  room.setMode(st.settings.scene);
  room.setAccessory(st.mascot.accessory);
  room.setStage(E.sproutStage(st.stats.days[dateKey()]?.focusMin || 0, st.settings.dailyGoalMin));
  room.setRain(st.settings.ambient === "rain");
  $("#back").textContent = t("back");
  $("#moreLbl").textContent = t("allowMore");
  const more = [...document.querySelectorAll(".more button")];
  for (const b of more) b.textContent = t("allowFor", { m: b.dataset.m });

  let firstReason = null;
  const render = () => {
    const why = E.blockReason(st, host);
    if (!why) { if (safeTarget) location.replace(safeTarget); return; }
    if (!firstReason) {
      firstReason = why.reason;
      room.setBase(why.reason === "focus" ? "focus" : "idle");
      setTimeout(() => room.say(t(why.reason === "limit" ? "say_limit" : "say_start"), 3000), 700);
    }
    if (why.reason === "limit") {
      $("#title").textContent = t("blockedLimitTitle");
      $("#sub").textContent = t("blockedLimitSub", { m: why.minutes, site: why.domain });
    } else {
      const ms = E.remaining(st.timer);
      const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
      $("#title").textContent = t("blockedTitle", { name: st.mascot.name });
      $("#sub").textContent = t("blockedSub", { site: why.domain, t: `${m}:${String(s).padStart(2, "0")}` });
    }
    for (const b of more) b.dataset.domain = why.domain;
  };
  render();
  setInterval(render, 1000);
  onChange((p) => { st = { ...st, ...p }; render(); });

  if (!sessionStorage.getItem("counted")) {
    sessionStorage.setItem("counted", "1");
    chrome.runtime.sendMessage({ type: "resisted" }).catch(() => {});
  }
  $("#back").addEventListener("click", () => {
    if (history.length > 1) history.back();
    else location.replace(chrome.runtime.getURL("newtab.html"));
  });
  for (const b of more) b.addEventListener("click", async () => {
    for (const x of more) x.disabled = true;
    await chrome.runtime.sendMessage({ type: "allow", domain: b.dataset.domain, minutes: Number(b.dataset.m) });
  });
})();
