import { load, save, onChange, dateKey, addDays, uid, isExtension, defaults } from "./store.js";
import * as E from "./engine.js";
import { t, setLang, getLang } from "./i18n.js";
import { Room, partOfDay } from "./room.js";
import { QUOTES } from "./quotes.js";
import * as S from "./sound.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "html") n.innerHTML = v;
    else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
  return n;
};

let st = defaults();
const pageLoaded = Date.now();
let scene, pip;
let lastStage = -1;

// ------------------------------------------------------------------ boot
(async function boot() {
  st = await load();
  setLang(st.settings.lang);
  scene = new Room($("#scene"), $("#bubble"));
  pip = scene;
  pip.onPet = () => pip.say(t("say_pet"), 1800);
  pip.onPoke = () => { if (st.settings.sound) S.pop(); };
  applySettings();
  renderAll();
  buildXp();
  bindTimer();
  bindTodo();
  bindPlanner();
  bindQuotes();
  bindDock();
  bindKeys();
  setInterval(tick, 250);
  setInterval(minuteTick, 20000);
  tick(); minuteTick();
  setTimeout(() => { if (st.timer.status === "idle") pip.say(t("say_hello"), 2800); }, 900);

  onChange((patch) => {
    const prevEvent = st.lastEvent;
    Object.assign(st, patch);
    if (patch.settings) applySettings();
    if (patch.lastEvent && patch.lastEvent.at !== prevEvent?.at && patch.lastEvent.at > pageLoaded) react(patch.lastEvent);
    renderAll();
  });
})();

function applySettings() {
  const s = st.settings;
  setLang(s.lang);
  $$("[data-i18n]").forEach((n) => (n.textContent = t(n.dataset.i18n)));
  $$("[data-i18n-ph]").forEach((n) => (n.placeholder = t(n.dataset.i18nPh)));
  $$("[data-i18n-title]").forEach((n) => (n.title = t(n.dataset.i18nTitle)));
  const reduced = s.reducedMotion || matchMedia("(prefers-reduced-motion: reduce)").matches;
  scene?.setMode(s.scene); scene?.setReducedMotion(reduced); scene?.setRain(s.ambient === "rain");
  pip?.setReducedMotion(reduced);
  pip?.setAccessory(st.mascot.accessory);
  renderChips();
}

async function commit(patch) {
  Object.assign(st, patch);
  renderAll();
  await save(patch);
}

function renderAll() {
  renderHeader();
  renderTimer();
  renderTodos();
  renderPlanner();
  renderPip();
  if (openSheet) renderSheet(openSheet, true);
}

// ------------------------------------------------------------------ header
function renderHeader() {
  const now = new Date();
  const name = st.settings.name.trim();
  $("#greet").textContent = t(partOfDay(now.getHours())) + (name ? `, ${name}` : "");
  $("#date").textContent = new Intl.DateTimeFormat(getLang(), { weekday: "long", day: "numeric", month: "long" }).format(now);
  $("#clock").textContent = new Intl.DateTimeFormat(getLang(), { hour: "2-digit", minute: "2-digit" }).format(now);
}

function minuteTick() {
  renderHeader();
  renderPlannerNow();
  renderPip();
}

// ------------------------------------------------------------------ timer
const fmt = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function renderChips() {
  const box = $("#chips");
  box.innerHTML = "";
  const cur = st.timer.mode === "focus" ? st.settings.focusMin : st.timer.mode === "short" ? st.settings.shortMin : st.settings.longMin;
  const opts = st.timer.mode === "focus" ? [15, 25, 45, 60] : st.timer.mode === "short" ? [3, 5, 10] : [15, 20, 30];
  for (const m of opts) {
    box.append(h("button", { class: m === cur ? "on" : "", onclick: () => setDuration(m) }, String(m)));
  }
  box.style.visibility = st.timer.status === "idle" ? "visible" : "hidden";
}

async function setDuration(m) {
  const key = st.timer.mode === "focus" ? "focusMin" : st.timer.mode === "short" ? "shortMin" : "longMin";
  const settings = { ...st.settings, [key]: m };
  await commit({ settings, timer: E.setMode(st.timer, st.timer.mode, settings) });
  renderChips();
}

function renderTimer() {
  const tm = st.timer;
  $$("#modes button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === tm.mode)));
  const btn = $("#startBtn");
  btn.textContent = tm.status === "running" ? t("pause") : tm.status === "paused" ? t("resume") : t("start");
  btn.classList.toggle("running", tm.status === "running");
  if (document.activeElement !== $("#task")) $("#task").value = tm.task || "";
  const cyc = $("#cycle");
  const n = st.settings.sessionsBeforeLong;
  const done = (tm.cycle || 0) % n;
  cyc.innerHTML = "";
  for (let i = 0; i < n; i++) cyc.append(h("i", { class: i < done || (tm.mode === "long" && i < n) ? "on" : "" }));
  renderChips();
  tick();
}

function tick() {
  const tm = st.timer;
  const rem = E.remaining(tm);
  const txt = fmt(rem);
  if (txt !== tick.last) { tick.last = txt; $("#time").innerHTML = pixelText(txt); $("#time").setAttribute("aria-label", txt); }
  document.title = tm.status === "running" ? `${txt} · ${t(tm.mode)}` : "Clairière";
  const pct = tm.durationMs ? 1 - rem / tm.durationMs : 0;
  updateXp(tm.status === "idle" ? 0 : pct, tm.mode);
  scene?.setProgress(tm.status === "idle" ? 0 : pct, tm.status === "running");
  if (tm.status === "running" && rem <= 0) finishIfDue();
}

let finishing = false;
async function finishIfDue() {
  if (finishing) return;
  finishing = true;
  if (isExtension) {
    // the service worker owns completion; nudge it in case the alarm is late
    setTimeout(() => { chrome.runtime.sendMessage({ type: "check" }).catch(() => {}); finishing = false; }, 1200);
    return;
  }
  const r = E.complete(st.timer, st.stats, st.settings);
  await commit({ timer: r.timer, stats: r.stats, lastEvent: r.event });
  react(r.event);
  finishing = false;
}

function bindTimer() {
  $("#startBtn").addEventListener("click", async () => {
    const tm = st.timer;
    if (tm.status === "running") return commit({ timer: E.pause(tm) });
    const next = E.start({ ...tm, task: $("#task").value.trim() });
    await commit({ timer: next });
    if (tm.status === "idle" && tm.mode === "focus") pip.say(t("say_start"), 2400);
    pip.jump(0.6);
  });
  $("#stopBtn").addEventListener("click", async () => {
    const r = E.stop(st.timer, st.stats, st.settings);
    await commit({ timer: r.timer, stats: r.stats, lastEvent: r.event || st.lastEvent });
    if (r.event) react(r.event);
  });
  $("#skipBtn").addEventListener("click", async () => {
    const tm = st.timer;
    if (tm.mode === "focus") {
      const r = E.stop(tm, st.stats, st.settings);
      const next = (tm.cycle + 1) % st.settings.sessionsBeforeLong === 0 ? "long" : "short";
      await commit({ timer: { ...E.setMode(r.timer, next, st.settings), cycle: tm.cycle + 1 }, stats: r.stats });
    } else {
      await commit({ timer: E.setMode(tm, "focus", st.settings) });
    }
  });
  $$("#modes button").forEach((b) => b.addEventListener("click", () => {
    if (st.timer.mode === b.dataset.mode) return;
    commit({ timer: E.setMode(st.timer, b.dataset.mode, st.settings) });
  }));
  $("#task").addEventListener("change", (e) => commit({ timer: { ...st.timer, task: e.target.value.trim(), taskId: null } }));
}

function react(ev) {
  const visible = document.visibilityState === "visible";
  if (ev.type === "focus-done") {
    pip.celebrate();
    pip.say(t("say_focusDone", { m: ev.minutes }), 4200);
    if (visible && st.settings.sound) S.chime("focus");
  } else if (ev.type === "break-done") {
    pip.feel("idle"); pip.jump(0.5);
    pip.say(t("say_breakDone"), 3000);
    if (visible && st.settings.sound) S.chime("break");
  } else if (ev.type === "stopped") {
    pip.feel("sad", 2600);
    pip.say(t("say_stopped", { m: ev.minutes }), 3600);
  }
}

// pixel digits (5x7) for the big timer
const FONT = {
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ":": ["0", "1", "1", "0", "1", "1", "0"],
};
function pixelText(str) {
  let x = 0, d = "";
  for (const ch of str) {
    const g = FONT[ch];
    if (!g) continue;
    g.forEach((row, y) => [...row].forEach((v, i) => { if (v === "1") d += `M${x + i} ${y}h1v1h-1z`; }));
    x += g[0].length + 1;
  }
  return `<svg viewBox="0 0 ${x} 8" aria-hidden="true"><path d="${d}" fill="#241634" transform="translate(1 1)"/><path d="${d}" fill="#3D2F66" transform="translate(.5 .5)"/><path d="${d}" fill="#F6EBD9"/></svg>`;
}

// XP bar under the timer
const XP_N = 30;
let lastXp = "";
function buildXp() {
  const xp = $("#xp");
  for (let i = 0; i < XP_N; i++) xp.append(h("i"));
  lastXp = "";
  tick();
}
function updateXp(pct, mode) {
  const lit = Math.round(pct * XP_N);
  const key = lit + mode;
  if (key === lastXp) return;
  lastXp = key;
  const xp = $("#xp");
  xp.className = "xp " + mode;
  $$("i", xp).forEach((n, i) => n.classList.toggle("on", i < lit));
}

// ------------------------------------------------------------------ Pip state
function todayMinutes() { return st.stats.days[dateKey()]?.focusMin || 0; }

function renderPip() {
  if (!pip) return;
  const tm = st.timer;
  const hour = new Date().getHours();
  let base = "idle";
  if (tm.status === "running") base = tm.mode === "focus" ? "focus" : "rest";
  else if (hour >= 23 || hour < 5) base = "sleep";
  pip.setBase(base);
  const stage = E.sproutStage(todayMinutes(), st.settings.dailyGoalMin);
  if (lastStage !== -1 && stage === 4 && lastStage < 4) setTimeout(() => { pip.celebrate(); pip.say(t("say_bloom"), 4200); }, 1800);
  lastStage = stage;
  pip.setStage(stage);
}

// ------------------------------------------------------------------ todos
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#142010" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TARGET = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const todayList = () => st.todos[dateKey()] || [];
const setToday = (list) => commit({ todos: { ...st.todos, [dateKey()]: list } });

function renderTodos() {
  const list = todayList();
  const ul = $("#todoList");
  if (ul.contains(document.activeElement) && document.activeElement.isContentEditable) return;
  ul.innerHTML = "";
  const sorted = [...list.filter((x) => !x.done), ...list.filter((x) => x.done)];
  for (const item of sorted) {
    const li = h("li", { class: (item.done ? "done " : "") + (st.timer.taskId === item.id ? "active" : ""), draggable: !item.done, "data-id": item.id });
    const chk = h("button", { class: "check", html: CHECK, "aria-label": "done", onclick: () => toggleTodo(item.id) });
    const txt = h("span", { class: "txt", contenteditable: "true", spellcheck: "false" }, item.text);
    txt.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); txt.blur(); } });
    txt.addEventListener("blur", () => {
      const v = txt.textContent.trim();
      if (!v) return removeTodo(item.id);
      if (v !== item.text) setToday(todayList().map((x) => (x.id === item.id ? { ...x, text: v } : x)));
    });
    const act = h("span", { class: "row-act" },
      item.done ? null : h("button", { title: t("focusThis"), html: TARGET, onclick: () => focusTodo(item) }),
      h("button", { title: t("remove"), html: TRASH, onclick: () => removeTodo(item.id) }));
    li.append(chk, txt, act);
    ul.append(li);
  }
  const open = list.filter((x) => !x.done).length;
  $("#todoCount").textContent = list.length ? `${list.length - open}/${list.length}` : "0";
  $("#todoEmpty").hidden = list.length > 0;
  const prev = (st.todos[addDays(dateKey(), -1)] || []).filter((x) => !x.done && !x.carried);
  const carry = $("#carryBtn");
  carry.hidden = prev.length === 0;
  carry.textContent = t("carry", { n: prev.length });
}

function bindTodo() {
  $("#todoForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#todoInput").value.trim();
    if (!v) return;
    $("#todoInput").value = "";
    setToday([...todayList(), { id: uid(), text: v, done: false, at: Date.now() }]);
  });
  $("#carryBtn").addEventListener("click", () => {
    const yk = addDays(dateKey(), -1);
    const y = st.todos[yk] || [];
    const moving = y.filter((x) => !x.done && !x.carried);
    commit({ todos: { ...st.todos, [yk]: y.map((x) => (moving.includes(x) ? { ...x, carried: true } : x)), [dateKey()]: [...todayList(), ...moving.map((x) => ({ ...x, id: uid(), carried: false }))] } });
  });
  const ul = $("#todoList");
  let dragId = null;
  ul.addEventListener("dragstart", (e) => { dragId = e.target.closest("li")?.dataset.id; e.target.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; });
  ul.addEventListener("dragend", (e) => { e.target.classList.remove("dragging"); dragId = null; });
  ul.addEventListener("dragover", (e) => {
    if (!dragId) return;
    e.preventDefault();
    const over = e.target.closest("li");
    const dragging = ul.querySelector(".dragging");
    if (!over || over === dragging || over.classList.contains("done")) return;
    const r = over.getBoundingClientRect();
    ul.insertBefore(dragging, e.clientY < r.top + r.height / 2 ? over : over.nextSibling);
  });
  ul.addEventListener("drop", (e) => {
    e.preventDefault();
    const order = $$("li", ul).map((li) => li.dataset.id);
    const list = todayList();
    setToday(order.map((id) => list.find((x) => x.id === id)).filter(Boolean));
  });
}

function toggleTodo(id) {
  const list = todayList().map((x) => (x.id === id ? { ...x, done: !x.done } : x));
  const item = list.find((x) => x.id === id);
  setToday(list);
  if (item.done) {
    if (st.settings.sound) S.pop();
    if (list.every((x) => x.done)) { pip.celebrate(); pip.say(t("say_allDone"), 3500); }
    else { pip.feel("happy", 1200); pip.jump(0.5); pip.say(t("say_todoDone"), 1600); }
    if (st.timer.taskId === id) commit({ timer: { ...st.timer, taskId: null } });
  }
}
function removeTodo(id) { setToday(todayList().filter((x) => x.id !== id)); }
function focusTodo(item) {
  closeSheet();
  const tm = st.timer.mode === "focus" ? st.timer : E.setMode(st.timer, "focus", st.settings);
  commit({ timer: { ...tm, task: item.text, taskId: item.id } });
  $("#task").value = item.text;
  pip.jump(0.5);
}

// ------------------------------------------------------------------ planner
const H0 = 6, H1 = 24, HPX = 46;
const COLORS = ["#C6F36B", "#7C83F2", "#F26B5B", "#F2A33A", "#4DA3F2", "#B65CF2"];
let planOffset = 0;
let editing = null;
const toMin = (s) => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
const toHHMM = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const planKey = () => addDays(dateKey(), planOffset);
const planList = () => st.plans[planKey()] || [];
const setPlan = (list) => commit({ plans: { ...st.plans, [planKey()]: list } });
const y = (min) => ((min - H0 * 60) / 60) * HPX;

function renderPlanner() {
  $$("#planDay button").forEach((b) => b.classList.toggle("on", Number(b.dataset.day) === planOffset));
  const tl = $("#timeline");
  if (tl.querySelector(".moving")) return;
  let inner = tl.querySelector(".tl-inner");
  const scroll = tl.scrollTop;
  if (!inner) { inner = h("div", { class: "tl-inner" }); tl.append(inner); }
  inner.innerHTML = "";
  inner.style.height = (H1 - H0) * HPX + 12 + "px";
  for (let hr = H0; hr <= H1; hr++) inner.append(h("div", { class: "tl-hour", style: `top:${(hr - H0) * HPX + 6}px` }, h("span", {}, `${String(hr % 24).padStart(2, "0")}:00`)));
  const grid = h("div", { class: "tl-grid", style: "top:6px" });
  inner.append(grid);
  const list = planList();
  if (!list.length) inner.append(h("div", { class: "hint", style: `top:${y(9 * 60) + 14}px` }, t("plannerHint")));
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  for (const b of list) {
    const s = toMin(b.start), e = Math.max(toMin(b.end), s + 15);
    const cur = planOffset === 0 && nowMin >= s && nowMin < e;
    const el = h("div", { class: "block" + (cur ? " current" : ""), "data-id": b.id, style: `top:${y(s) + 6}px;height:${Math.max(18, y(e) - y(s) - 2)}px;color:${b.color};background:${b.color}22` },
      b.title, h("small", {}, `${b.start} – ${b.end}`), h("div", { class: "grip" }));
    inner.append(el);
  }
  inner.append(h("div", { class: "tl-now", id: "tlNow" }));
  renderPlannerNow();
  tl.scrollTop = scroll;
  if (!renderPlanner.scrolled) { renderPlanner.scrolled = true; tl.scrollTop = Math.max(0, y(nowMin) - 80); }
}

function renderPlannerNow() {
  const n = $("#tlNow");
  if (!n) return;
  const d = new Date();
  const m = d.getHours() * 60 + d.getMinutes();
  n.style.display = planOffset === 0 && m >= H0 * 60 ? "" : "none";
  n.style.top = y(m) + 6 + "px";
}

function bindPlanner() {
  $$("#planDay button").forEach((b) => b.addEventListener("click", () => { planOffset = Number(b.dataset.day); closeEditor(); renderPlanner(); }));
  const tl = $("#timeline");
  tl.addEventListener("pointerdown", (e) => {
    const blockEl = e.target.closest(".block");
    const inner = tl.querySelector(".tl-inner");
    const rect = inner.getBoundingClientRect();
    const minAt = (cy) => Math.round(((cy - rect.top - 6) / HPX * 60 + H0 * 60) / 15) * 15;
    if (!blockEl) {
      if (!e.target.closest(".tl-grid")) return;
      const start = Math.min(Math.max(H0 * 60, Math.floor(minAt(e.clientY) / 30) * 30), 23 * 60);
      const b = { id: uid(), title: t("newBlock"), start: toHHMM(start), end: toHHMM(Math.min(start + 60, 24 * 60 - 1)), color: COLORS[planList().length % COLORS.length] };
      setPlan([...planList(), b]);
      openEditor(b.id, true);
      return;
    }
    const id = blockEl.dataset.id;
    const b = planList().find((x) => x.id === id);
    const resize = e.target.classList.contains("grip");
    const s0 = toMin(b.start), e0 = toMin(b.end), y0 = e.clientY;
    let moved = false, ns = s0, ne = e0;
    blockEl.setPointerCapture(e.pointerId);
    blockEl.classList.add("moving");
    const move = (ev) => {
      const dm = Math.round(((ev.clientY - y0) / HPX) * 60 / 15) * 15;
      if (Math.abs(ev.clientY - y0) > 4) moved = true;
      if (resize) { ne = Math.max(s0 + 15, Math.min(24 * 60 - 1, e0 + dm)); ns = s0; }
      else { const len = e0 - s0; ns = Math.max(H0 * 60, Math.min(24 * 60 - len, s0 + dm)); ne = ns + len; }
      blockEl.style.top = y(ns) + 6 + "px";
      blockEl.style.height = Math.max(18, y(ne) - y(ns) - 2) + "px";
      blockEl.querySelector("small").textContent = `${toHHMM(ns)} – ${toHHMM(ne)}`;
    };
    const up = () => {
      blockEl.removeEventListener("pointermove", move);
      blockEl.classList.remove("moving");
      if (moved) setPlan(planList().map((x) => (x.id === id ? { ...x, start: toHHMM(ns), end: toHHMM(ne) } : x)));
      else openEditor(id);
    };
    blockEl.addEventListener("pointermove", move);
    blockEl.addEventListener("pointerup", up, { once: true });
  });

  const sw = $("#beColors");
  COLORS.forEach((c) => sw.append(h("button", { type: "button", style: `background:${c}`, "data-c": c, onclick: () => { $$("button", sw).forEach((x) => x.classList.toggle("on", x === event.currentTarget)); } })));
  $("#blockEditor").addEventListener("submit", (e) => {
    e.preventDefault();
    const s = $("#beStart").value, en = $("#beEnd").value;
    if (toMin(en) <= toMin(s)) { $("#beEnd").focus(); return; }
    const color = $("#beColors .on")?.dataset.c || COLORS[0];
    setPlan(planList().map((x) => (x.id === editing ? { ...x, title: $("#beTitle").value.trim() || t("newBlock"), start: s, end: en, color } : x)));
    closeEditor();
  });
  $("#beDelete").addEventListener("click", () => { setPlan(planList().filter((x) => x.id !== editing)); closeEditor(); });
  $("#beFocus").addEventListener("click", () => {
    const b = planList().find((x) => x.id === editing);
    closeEditor();
    if (!b) return;
    const minutes = Math.max(5, Math.min(90, toMin(b.end) - toMin(b.start)));
    const settings = { ...st.settings, focusMin: minutes };
    commit({ settings, timer: { ...E.setMode(st.timer, "focus", settings), task: b.title, taskId: null } });
    closeSheet();
  });
}

function openEditor(id, fresh) {
  const b = planList().find((x) => x.id === id);
  if (!b) return;
  editing = id;
  const f = $("#blockEditor");
  f.hidden = false;
  $("#beTitle").value = b.title;
  $("#beStart").value = b.start; $("#beEnd").value = b.end;
  $$("#beColors button").forEach((x) => x.classList.toggle("on", x.dataset.c === b.color));
  $("#beTitle").focus();
  if (fresh) $("#beTitle").select();
}
function closeEditor() { editing = null; $("#blockEditor").hidden = true; }

// ------------------------------------------------------------------ quotes
let qi = 0, qTimer = null, qStart = 0;
const Q_MS = 14000;
function bindQuotes() {
  const day = Math.floor(Date.now() / 86400000);
  qi = (day * 4) % QUOTES.length;
  showQuote(false);
  $("#qPrev").addEventListener("click", () => { qi = (qi - 1 + QUOTES.length) % QUOTES.length; showQuote(true); });
  $("#qNext").addEventListener("click", () => nextQuote());
  $("#qListen").addEventListener("click", () => {
    const q = QUOTES[qi];
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(q.text);
    u.lang = q.type === "twister_fr" ? "fr-FR" : q.type === "twister_en" ? "en-US" : /[éèàçùâêîôû]/i.test(q.text) ? "fr-FR" : "en-US";
    u.rate = q.type.startsWith("twister") ? 1.05 : 0.95;
    speechSynthesis.speak(u);
  });
  const card = $("#quote");
  let paused = false;
  card.addEventListener("pointerenter", () => (paused = true));
  card.addEventListener("pointerleave", () => { paused = false; qStart = performance.now() - pausedAt; });
  let pausedAt = 0;
  const step = (now) => {
    if (!paused) {
      const p = (now - qStart) / Q_MS;
      $("#qbar").style.width = Math.min(100, p * 100) + "%";
      if (p >= 1) nextQuote();
    } else pausedAt = now - qStart;
    requestAnimationFrame(step);
  };
  qStart = performance.now();
  requestAnimationFrame(step);
}
function nextQuote() { qi = (qi + 1) % QUOTES.length; showQuote(true); }
function showQuote(animate) {
  const q = QUOTES[qi];
  const card = $("#quote");
  const apply = () => {
    $("#qtag").className = "qtag " + q.type;
    $("#qtag").textContent = t("q_" + q.type);
    $("#qtext").textContent = q.type === "movie" || q.type === "quote" ? `« ${q.text} »` : q.text;
    $("#qsource").textContent = q.source;
    $("#qhint").textContent = q.type.startsWith("twister") ? t("sayIt") : "";
    card.classList.remove("swap");
  };
  qStart = performance.now();
  if (!animate) return apply();
  card.classList.add("swap");
  setTimeout(apply, 260);
}

// ------------------------------------------------------------------ dock, sheets, popover
let openSheet = null;
function bindDock() {
  $$("#dock button").forEach((b) => b.addEventListener("click", () => {
    const what = b.dataset.open;
    if (what === "sound") return toggleSound();
    renderSheet(what);
  }));
  $("#sheetClose").addEventListener("click", closeSheet);
  $("#sheetBg").addEventListener("pointerdown", (e) => { if (e.target.id === "sheetBg") closeSheet(); });
  $("#importFile").addEventListener("change", importData);
  document.addEventListener("pointerdown", (e) => {
    if (!$("#soundPop").hidden && !e.target.closest("#soundPop") && !e.target.closest("#soundBtn")) $("#soundPop").hidden = true;
  });
  $("#soundBtn").classList.toggle("lit", st.settings.ambient !== "off");
}

function toggleSound() {
  const pop = $("#soundPop");
  if (!pop.hidden) { pop.hidden = true; return; }
  pop.innerHTML = "";
  const opts = h("div", { class: "opts" });
  for (const k of ["off", "rain", "wind", "brown"]) {
    opts.append(h("button", { class: st.settings.ambient === k ? "on" : "", onclick: () => {
      commit({ settings: { ...st.settings, ambient: k } });
      S.setAmbient(k, st.settings.ambientVolume);
      scene.setRain(k === "rain");
      $("#soundBtn").classList.toggle("lit", k !== "off");
      $$("button", opts).forEach((x) => x.classList.toggle("on", x === event.currentTarget));
    } }, t("ambient_" + k)));
  }
  const vol = h("input", { type: "range", min: 0, max: 1, step: 0.01, value: st.settings.ambientVolume });
  vol.addEventListener("input", () => S.setAmbientVolume(Number(vol.value)));
  vol.addEventListener("change", () => commit({ settings: { ...st.settings, ambientVolume: Number(vol.value) } }));
  pop.append(opts, vol);
  pop.hidden = false;
}

function closeSheet() {
  if (!openSheet) return;
  // return borrowed side cards to the page
  const body = $("#sheetBody");
  const card = body.querySelector(".side");
  if (card) $(".stage").insertBefore(card, card.id === "todoCard" ? $(".center") : null);
  $("#sheetBg").hidden = true;
  openSheet = null;
  $$("#dock button").forEach((b) => b.classList.remove("on"));
}

function renderSheet(what, refresh) {
  if (refresh && (what === "todo" || what === "planner")) return;
  if (refresh && document.activeElement && $("#sheetBody").contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
  if (!refresh && openSheet === what) return closeSheet();
  if (!refresh && openSheet) closeSheet();
  openSheet = what;
  $$("#dock button").forEach((b) => b.classList.toggle("on", b.dataset.open === what));
  const body = $("#sheetBody");
  body.innerHTML = "";
  if (what === "todo") body.append($("#todoCard"));
  if (what === "planner") body.append($("#plannerCard"));
  if (what === "progress") body.append(progressView());
  if (what === "blocker") body.append(blockerView());
  if (what === "settings") body.append(settingsView());
  $("#sheetBg").hidden = false;
}

function progressView() {
  const s = st.stats;
  const lv = E.levelInfo(s.totalMin || 0);
  const wrap = h("div");
  wrap.append(h("h2", {}, t("progress")));
  const tiles = h("div", { class: "tiles" },
    tile(t("streak"), E.streak(s.days), t("days"), "#F2A33A"),
    tile(t("totalHours"), ((s.totalMin || 0) / 60).toFixed(1), "h", "#C6F36B"),
    tile(t("sessions"), s.sessions || 0, "", "#7C83F2"),
    tile(t("resisted"), s.resisted || 0, "", "#F26B5B"));
  wrap.append(tiles);

  wrap.append(h("h3", {}, t("year")));
  const heat = h("div", { class: "heat" });
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end); start.setDate(start.getDate() - 52 * 7 - ((end.getDay() + 6) % 7));
  const goal = st.settings.dailyGoalMin;
  for (let d = new Date(start); d <= addWeek(end); d.setDate(d.getDate() + 1)) {
    const k = dateKey(d);
    const m = s.days[k]?.focusMin || 0;
    const lvl = d > end ? "future" : m === 0 ? "" : m < goal * 0.25 ? "l1" : m < goal * 0.6 ? "l2" : m < goal ? "l3" : "l4";
    heat.append(h("i", { class: lvl, title: `${new Intl.DateTimeFormat(getLang(), { day: "numeric", month: "short" }).format(d)} · ${m} min` }));
  }
  wrap.append(heat, h("div", { class: "legend" }, t("less"), ...["", "l1", "l2", "l3", "l4"].map((c) => h("i", { class: c, style: c ? "" : "background:rgba(255,255,255,.06)" })), t("more")));
  $$(".legend i", wrap).forEach((i) => { const m = { l1: "#3E5A22", l2: "#6A9A33", l3: "#9DD95E", l4: "#C6F36B" }[i.className]; if (m) i.style.background = m; });

  wrap.append(h("h3", {}, t("week")));
  const bars = h("div", { class: "bars" });
  const vals = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); vals.push([d, s.days[dateKey(d)]?.focusMin || 0]); }
  const max = Math.max(60, ...vals.map((v) => v[1]));
  for (const [d, m] of vals) {
    bars.append(h("div", { class: "bar" }, h("b", { class: m ? "" : "zero", style: `height:${(m / max) * 100}%` }, m ? h("span", {}, `${m}m`) : null),
      new Intl.DateTimeFormat(getLang(), { weekday: "short" }).format(d)));
  }
  wrap.append(bars);

  wrap.append(h("h3", {}, `${st.mascot.name}`));
  wrap.append(h("div", { class: "level" }, h("div", { class: "num" }, String(lv.level)),
    h("div", { class: "meter" }, h("div", {}, `${t("level")} ${lv.level}`),
      h("div", { class: "track" }, h("i", { style: `width:${lv.pct * 100}%` })),
      h("p", { class: "sub", style: "margin-top:8px" }, lv.next ? t("nextLevel", { m: lv.next - (s.totalMin || 0), l: lv.level + 1 }) : t("maxLevel")))));
  wrap.append(h("h3", {}, t("wardrobe", { name: st.mascot.name })));
  const icons = { none: "⚔️", scarf: "🧣", headphones: "🎧", plume: "🪶", cape: "🦸", crown: "👑" };
  const wr = h("div", { class: "wardrobe" });
  for (const a of E.ACCESSORIES) {
    const locked = lv.level < a.level;
    wr.append(h("button", { class: st.mascot.accessory === a.id ? "on" : "", disabled: locked, title: locked ? t("locked", { l: a.level }) : "",
      onclick: () => { commit({ mascot: { ...st.mascot, accessory: a.id } }); pip.setAccessory(a.id); pip.jump(0.6); pip.burst(8, "dot"); } },
      h("span", { class: "ico" }, locked ? "🔒" : icons[a.id]), locked ? t("locked", { l: a.level }) : t("acc_" + a.id)));
  }
  wrap.append(wr);
  return wrap;
}
const addWeek = (d) => { const x = new Date(d); x.setDate(x.getDate() + (6 - ((x.getDay() + 6) % 7))); return x; };
const tile = (k, v, u, c) => h("div", { class: "tile" }, h("div", { class: "k", style: `color:${c}` }, h("i"), h("span", { style: "color:var(--ink-2)" }, k)), h("div", { class: "v" }, String(v)), h("div", { class: "u" }, u));

function blockerView() {
  const s = st.settings;
  const wrap = h("div");
  wrap.append(h("h2", {}, t("blocker")));

  // ---- daily limits
  wrap.append(h("h3", {}, t("limitsTitle")));
  wrap.append(h("p", { class: "sub" }, t("limitsDesc")));
  const limits = h("div", { class: "limits", style: "margin-top:10px" });
  if (!s.limits.length) limits.append(h("p", { class: "note", style: "margin:0" }, t("noLimits")));
  for (const l of s.limits) {
    const used = E.usedMin(st, l.domain);
    const pct = Math.min(1, used / l.minutes);
    const minInput = h("input", { type: "number", min: 1, max: 600, value: l.minutes, "aria-label": t("minPerDay") });
    minInput.addEventListener("change", () => {
      const v = Math.max(1, Math.min(600, Number(minInput.value) || l.minutes));
      commit({ settings: { ...st.settings, limits: st.settings.limits.map((x) => (x.domain === l.domain ? { ...x, minutes: v } : x)) } });
    });
    limits.append(h("div", { class: "limit" },
      h("b", {}, l.domain),
      h("div", { class: "meter" }, h("div", { class: "track" }, h("i", { class: pct >= 1 ? "over" : "", style: `width:${pct * 100}%` })), h("small", {}, t("usedOf", { u: used, m: l.minutes }))),
      h("label", {}, minInput, "min"),
      h("button", { "aria-label": t("remove"), title: t("remove"), onclick: () => commit({ settings: { ...st.settings, limits: st.settings.limits.filter((x) => x.domain !== l.domain) } }) }, "×")));
  }
  wrap.append(limits);
  const ld = h("input", { placeholder: t("addSite") });
  const lm = h("input", { class: "narrow", type: "number", min: 1, max: 600, value: 30, "aria-label": t("minPerDay") });
  wrap.append(h("form", { class: "inline-form", onsubmit: (e) => {
    e.preventDefault();
    const d = E.normalizeDomain(ld.value);
    if (!d || st.settings.limits.some((x) => x.domain === d)) { ld.focus(); return; }
    const m = Math.max(1, Math.min(600, Number(lm.value) || 30));
    commit({ settings: { ...st.settings, limits: [...st.settings.limits, { domain: d, minutes: m }] } });
    ensurePermission();
  } }, ld, lm, h("button", { class: "solid", type: "submit" }, t("add"))));
  wrap.append(h("p", { class: "note" }, t("appsNote")));

  // ---- focus blocking
  wrap.append(h("h3", {}, t("focusBlockTitle")));
  wrap.append(toggleRow(t("blockTitle"), s.blockDuringFocus, (v) => commit({ settings: { ...st.settings, blockDuringFocus: v } })));
  wrap.append(h("p", { class: "sub", style: "margin-top:10px" }, t("blockDesc")));
  const list = h("div", { class: "list", style: "margin-top:12px" });
  const now = Date.now();
  for (const d of s.blockList) {
    const until = st.allow[d];
    list.append(h("span", {}, d, until > now ? h("em", {}, t("allowedFor", { m: Math.ceil((until - now) / 60000) })) : null,
      h("button", { "aria-label": t("remove"), onclick: () => commit({ settings: { ...st.settings, blockList: st.settings.blockList.filter((x) => x !== d) } }) }, "×")));
  }
  wrap.append(list);
  const input = h("input", { placeholder: t("addSite") });
  wrap.append(h("form", { class: "inline-form", onsubmit: (e) => {
    e.preventDefault();
    const d = E.normalizeDomain(input.value);
    if (!d || st.settings.blockList.includes(d)) return;
    commit({ settings: { ...st.settings, blockList: [...st.settings.blockList, d] } });
  } }, input, h("button", { class: "solid", type: "submit" }, t("add"))));

  // ---- permission
  if (isExtension) {
    wrap.append(h("h3", {}, t("permTitle")));
    wrap.append(h("p", { class: "sub" }, t("permDesc", { name: st.mascot.name })));
    const btn = h("button", { class: "ghost" }, t("permGrant"));
    chrome.permissions.contains({ origins: ["<all_urls>"] }).then((ok) => { if (ok) { btn.textContent = t("permOk"); btn.disabled = true; } });
    btn.addEventListener("click", async () => { if (await ensurePermission()) { btn.textContent = t("permOk"); btn.disabled = true; } });
    wrap.append(h("div", { class: "row-btns" }, btn));
  }
  return wrap;
}

async function ensurePermission() {
  if (!isExtension) return false;
  const has = await chrome.permissions.contains({ origins: ["<all_urls>"] });
  if (has) return true;
  const ok = await chrome.permissions.request({ origins: ["<all_urls>"] }).catch(() => false);
  if (ok) chrome.runtime.sendMessage({ type: "rebuild" }).catch(() => {});
  return ok;
}

function toggleRow(label, on, cb) {
  const sw = h("button", { class: "switch" + (on ? " on" : ""), role: "switch", "aria-checked": String(on) });
  sw.addEventListener("click", () => { const v = !sw.classList.contains("on"); sw.classList.toggle("on", v); sw.setAttribute("aria-checked", String(v)); cb(v); });
  return h("div", { class: "toggle" }, h("span", {}, label), sw);
}

function settingsView() {
  const s = st.settings;
  const set = (k) => (v) => commit({ settings: { ...st.settings, [k]: v } });
  const num = (label, k, min, max) => {
    const i = h("input", { type: "number", min, max, value: s[k] });
    i.addEventListener("change", () => {
      const v = Math.max(min, Math.min(max, Number(i.value) || s[k]));
      i.value = v;
      const settings = { ...st.settings, [k]: v };
      const patch = { settings };
      if (st.timer.status === "idle" && ["focusMin", "shortMin", "longMin"].includes(k)) patch.timer = E.setMode(st.timer, st.timer.mode, settings);
      commit(patch);
    });
    return h("label", { class: "field" }, label, i);
  };
  const text = (label, val, cb) => { const i = h("input", { value: val, maxlength: 24 }); i.addEventListener("change", () => cb(i.value.trim())); return h("label", { class: "field" }, label, i); };
  const select = (label, k, opts) => {
    const sel = h("select", {}, ...opts.map(([v, l]) => h("option", { value: v, selected: s[k] === v }, l)));
    sel.addEventListener("change", () => set(k)(sel.value));
    return h("label", { class: "field" }, label, sel);
  };
  const wrap = h("div");
  wrap.append(h("h2", {}, t("settings")));
  wrap.append(h("div", { class: "grid2", style: "margin-top:16px" },
    text(t("s_name"), s.name, set("name")),
    text(t("s_mascot"), st.mascot.name, (v) => commit({ mascot: { ...st.mascot, name: v || "Pip" } })),
    select(t("s_lang"), "lang", [["fr", "Français"], ["en", "English"]]),
    select(t("s_scene"), "scene", ["auto", "dawn", "day", "dusk", "night"].map((x) => [x, t("scene_" + x)])),
    num(t("s_focus"), "focusMin", 1, 180), num(t("s_short"), "shortMin", 1, 60),
    num(t("s_long"), "longMin", 1, 90), num(t("s_cycles"), "sessionsBeforeLong", 2, 8),
    num(t("s_goal"), "dailyGoalMin", 15, 720)));
  wrap.append(h("div", { style: "margin-top:12px" },
    toggleRow(t("s_autoBreak"), s.autoStartBreaks, set("autoStartBreaks")),
    toggleRow(t("s_autoFocus"), s.autoStartFocus, set("autoStartFocus")),
    toggleRow(t("s_sound"), s.sound, set("sound")),
    toggleRow(t("s_motion"), s.reducedMotion, set("reducedMotion"))));
  wrap.append(h("h3", {}, t("data")));
  wrap.append(h("p", { class: "sub" }, t("dataDesc")));
  wrap.append(h("div", { class: "row-btns" },
    h("button", { class: "ghost", onclick: exportData }, t("export")),
    h("button", { class: "ghost", onclick: () => $("#importFile").click() }, t("import"))));
  return wrap;
}

function exportData() {
  const data = { app: "clairiere", version: 1, exportedAt: new Date().toISOString(), settings: st.settings, todos: st.todos, plans: st.plans, stats: st.stats, mascot: st.mascot };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = h("a", { href: url, download: `clairiere-${dateKey()}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function importData(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== "clairiere") throw new Error("bad file");
    const patch = {};
    for (const k of ["settings", "todos", "plans", "stats", "mascot"]) if (data[k] && typeof data[k] === "object") patch[k] = data[k];
    patch.settings = { ...defaults().settings, ...patch.settings };
    await commit(patch);
    applySettings();
    toast(t("imported"));
  } catch { toast("✗"); }
}

function toast(msg) {
  const n = $("#toast");
  n.textContent = msg; n.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => n.classList.remove("show"), 2200);
}

// ------------------------------------------------------------------ keys
function bindKeys() {
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "Escape") { closeSheet(); $("#soundPop").hidden = true; closeEditor(); }
    if (openSheet) return;
    if (e.code === "Space") { e.preventDefault(); $("#startBtn").click(); }
    if (e.key === "r" || e.key === "R") $("#stopBtn").click();
    if (e.key === "ArrowRight") nextQuote();
  });
}

// resume ambient sound after first interaction (autoplay policy)
document.addEventListener("pointerdown", function once() {
  if (st.settings.ambient && st.settings.ambient !== "off") S.setAmbient(st.settings.ambient, st.settings.ambientVolume);
  document.removeEventListener("pointerdown", once);
});
