import { load, onChange, dateKey } from "./store.js";
import * as E from "./engine.js";
import { t, setLang } from "./i18n.js";
import { Scene } from "./scene.js";
import { Mascot } from "./mascot.js";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const target = params.get("u") || "";
let host = "";
try { host = new URL(target).hostname.replace(/^www\./, ""); } catch {}

(async () => {
  const st = await load();
  setLang(st.settings.lang);
  const scene = new Scene($("#scene"));
  scene.setMode(st.settings.scene);
  const pip = new Mascot($("#pip"), $("#bubble"));
  pip.setAccessory(st.mascot.accessory);
  pip.setStage(E.sproutStage(st.stats.days[dateKey()]?.focusMin || 0, st.settings.dailyGoalMin));
  pip.setBase("focus");
  setTimeout(() => pip.say(t("say_start"), 2600), 700);

  const domain = st.settings.blockList.find((d) => host === d || host.endsWith("." + d)) || host;
  $("#title").textContent = t("blockedTitle", { name: st.mascot.name });
  $("#back").textContent = t("back");
  $("#allow").textContent = t("allow5");

  const render = (tm) => {
    const ms = E.remaining(tm);
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    $("#sub").textContent = t("blockedSub", { site: domain, t: `${m}:${String(s).padStart(2, "0")}` });
    if (!(tm.status === "running" && tm.mode === "focus") && /^https?:/.test(target)) location.replace(target);
  };
  let timer = st.timer;
  render(timer);
  setInterval(() => render(timer), 1000);
  onChange((p) => { if (p.timer) { timer = p.timer; render(timer); } });

  if (!sessionStorage.getItem("counted")) {
    sessionStorage.setItem("counted", "1");
    chrome.runtime.sendMessage({ type: "resisted" }).catch(() => {});
  }
  $("#back").addEventListener("click", () => {
    if (history.length > 1) history.back(); else chrome.tabs?.getCurrent((tab) => tab && chrome.tabs.update(tab.id, { url: "newtab.html" }));
  });
  $("#allow").addEventListener("click", async () => {
    await chrome.runtime.sendMessage({ type: "allow", domain });
    setTimeout(() => { if (/^https?:/.test(target)) location.replace(target); }, 400);
  });
})();
