// Pixel-art study room with a little knight at his desk. Everything is drawn in
// code at 384x216 and scaled up with crisp pixels. The sky follows the real hour.

const W = 384, H = 216;
const KX = 192, DY = 196;           // knight centre x, desk top y
const KO = 8;                       // knight drawn 8px lower than his base coords
const WIN = { x: 140, y: 12, w: 104, h: 100 }; // window frame
const GL = { x: 144, y: 16, w: 96, h: 92 };     // glass

export function partOfDay(hour) {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 23) return "evening";
  return "night";
}

// ---------------------------------------------------------------- colours
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const rgb = (a) => `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const P = {
  night: { top: "#0A0B26", bot: "#27245A", hill: "#141436", far: "#1D1C48", dark: 0.58, lamp: 1, stars: 1, cloud: 0.18 },
  dawn:  { top: "#3C3A7E", bot: "#F2A28C", hill: "#4A3B6A", far: "#7A5C86", dark: 0.32, lamp: 0.6, stars: 0.25, cloud: 0.8 },
  day:   { top: "#4FA3E8", bot: "#C5E7FF", hill: "#4E8B5A", far: "#7FB28A", dark: 0.04, lamp: 0, stars: 0, cloud: 1 },
  dusk:  { top: "#2E2463", bot: "#F28A5B", hill: "#3A2A55", far: "#6B4470", dark: 0.36, lamp: 0.85, stars: 0.35, cloud: 0.7 },
};
const KEYS = [[0, "night"], [5, "night"], [6.5, "dawn"], [8.5, "day"], [16.5, "day"], [18.5, "dusk"], [20.5, "night"], [24, "night"]];

function paletteAt(h) {
  let i = 0;
  while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
  const [h0, a] = KEYS[i], [h1, b] = KEYS[i + 1];
  const t = h1 === h0 ? 0 : Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  const A = P[a], B = P[b], out = {};
  for (const k of Object.keys(A)) out[k] = typeof A[k] === "string" ? mix(hex(A[k]), hex(B[k]), t) : A[k] + (B[k] - A[k]) * t;
  return out;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);
const C = {
  ol: "#1B1530", wall: "#4E4A80", wall2: "#47437A", wainscot: "#5B3F37", wain2: "#4A322C", trim: "#7A5646",
  frame: "#8A5A3C", frame2: "#6A432C", sill: "#A0704C", curtain: "#B0577A", curtain2: "#8E4363", rod: "#3A2A2A",
  deskTop: "#B07A4E", deskEdge: "#D19866", deskFront: "#7E5034", plank: "#633C27", shelf: "#6E4A33",
  steelHi: "#E4E9F2", steel: "#A9B3C8", steelDk: "#6B7592", visor: "#140F22", eye: "#FFE7A0",
  tabard: "#3E5BBE", tabardDk: "#2C418E", gold: "#F2C14E", mail: "#7D86A0", chair: "#4A2F24", chair2: "#5E3C2E",
  page: "#F6EBD0", page2: "#E2D2AE", ink: "#2A2140", mug: "#E46F6F", mug2: "#B94F5A",
  lampMetal: "#2F3D4A", shade: "#2F8F7A", shade2: "#24705F", bulb: "#FFE4A0",
  pot: "#C46A45", pot2: "#9C4F34", leaf: "#7CCB5A", leaf2: "#4F9A3E", flower: "#FF86B0",
  cat: "#E8944A", cat2: "#B86A2E", catBelly: "#F6C58E",
  scarf: "#D9474A", scarf2: "#A8323A", phones: "#FF7AA2", phones2: "#C9557C", plume: "#E8434F", plume2: "#B32F3E", cape: "#8E2B3E", crown: "#F2C14E",
};

// tiny glyphs for particles
const GLYPH = {
  heart: ["01010", "11111", "11111", "01110", "00100"],
  z: ["111", "001", "010", "100", "111"],
  spark: ["010", "111", "010"],
  note: ["0011", "0010", "0010", "1110", "1100"],
};

export class Room {
  constructor(canvas, bubble) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.bubble = bubble;
    canvas.width = W; canvas.height = H;
    this.mode = "auto"; this.reduced = false; this.rain = false;
    this.base = "idle"; this.mood = null; this.moodUntil = 0;
    this.stage = 0; this.acc = "none";
    this.progress = 0; this.running = false;
    this.parts = [];
    this.hop = 0; this.hopV = 0;
    this.blinkAt = 0; this.look = [0, 0]; this.pointer = null;
    this.celebrateUntil = 0; this.sipUntil = 0; this.nextSip = 0; this.flipAt = 0;
    this.catAwakeUntil = 0;
    this.onPoke = null; this.onPet = null;
    this.petAcc = 0; this.lastPet = 0;
    this.stars = Array.from({ length: 34 }, (_, i) => ({ x: (i * 37) % GL.w, y: (i * 53) % 60, p: i * 1.7, b: (i % 3) + 1 }));
    this.clouds = Array.from({ length: 3 }, (_, i) => ({ x: i * 45, y: 10 + i * 9, w: 18 + i * 6, v: 0.6 + i * 0.25 }));
    this.drops = Array.from({ length: 40 }, () => ({ x: Math.random() * GL.w, y: Math.random() * GL.h, v: 70 + Math.random() * 60 }));
    this.skyKey = ""; this.sky = document.createElement("canvas"); this.sky.width = GL.w; this.sky.height = GL.h;
    this.resize();
    addEventListener("resize", () => this.resize());
    addEventListener("pointermove", (e) => this.onMove(e));
    canvas.addEventListener("pointerdown", (e) => this.onDown(e));
    this.last = performance.now(); this.acc_t = 0;
    const loop = (now) => { this.frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------ public API (same as the old mascot)
  setMode(m) { this.mode = m || "auto"; this.skyKey = ""; }
  setReducedMotion(v) { this.reduced = !!v; }
  setRain(v) { this.rain = !!v; }
  setBase(b) { this.base = b; }
  feel(m, ms = 1500) { this.mood = m; this.moodUntil = performance.now() + ms; }
  setStage(s) { this.stage = s; }
  setAccessory(a) { this.acc = a || "none"; }
  setProgress(p, running) { this.progress = Math.max(0, Math.min(1, p || 0)); this.running = running; }
  jump(power = 1) { if (this.reduced) return; if (this.hop === 0) this.hopV = -40 * power - 20; }
  celebrate() { this.celebrateUntil = performance.now() + 2600; this.feel("happy", 2600); this.jump(0.8); this.burst(22, "confetti"); }
  burst(n = 10, kind = "spark") {
    if (this.reduced) return;
    const cols = ["#FFB454", "#FF7AA2", "#5FD3C4", "#C6F36B", "#B9A6FF"];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 40;
      this.parts.push({ x: KX + (Math.random() - 0.5) * 16, y: 140 + KO + Math.random() * 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 1.4 + Math.random(), age: 0,
        kind: kind === "confetti" || kind === "dot" ? "dot" : kind, c: cols[i % cols.length], g: 60 });
    }
  }
  say(text, ms = 2500) {
    const b = this.bubble;
    if (!b) return;
    b.textContent = text;
    b.classList.add("show");
    clearTimeout(this._sayT);
    this._sayT = setTimeout(() => b.classList.remove("show"), ms);
  }

  // ------------------------------------------------------------ geometry
  resize() {
    const s = Math.max(1, Math.ceil(Math.max(innerWidth / W, innerHeight / H)));
    this.s = s;
    this.left = Math.round((innerWidth - W * s) / 2);
    this.top = innerHeight - H * s;
    Object.assign(this.cv.style, { width: W * s + "px", height: H * s + "px", left: this.left + "px", top: this.top + "px" });
  }
  toLocal(e) { return [(e.clientX - this.left) / this.s, (e.clientY - this.top) / this.s]; }
  hitKnight(x, y) { return x > KX - 15 && x < KX + 15 && y > 132 + KO + this.hopY() && y < DY; }
  hitCat(x, y) { return x > 84 && x < 114 && y > 172 && y < DY + 1; }
  hopY() { return Math.round(-this.hop); }

  onMove(e) {
    const [x, y] = this.toLocal(e);
    this.pointer = [x, y];
    const over = this.hitKnight(x, y) || this.hitCat(x, y);
    this.cv.style.cursor = over ? "pointer" : "";
    if (this.hitKnight(x, y) && y < 160 + KO) {
      const now = performance.now();
      const sp = Math.hypot(e.movementX || 0, e.movementY || 0);
      this.petAcc += sp;
      if (this.petAcc > 260 && now - this.lastPet > 1500) {
        this.petAcc = 0; this.lastPet = now;
        this.feel("happy", 1600);
        for (let i = 0; i < 3; i++) this.parts.push({ x: KX - 6 + i * 6, y: 132 + KO, vx: (i - 1) * 8, vy: -22, life: 1.4, age: 0, kind: "heart", c: "#FF7AA2", g: -4 });
        this.onPet?.();
      }
    }
  }
  onDown(e) {
    const [x, y] = this.toLocal(e);
    if (this.hitKnight(x, y)) {
      this.jump(0.7); this.feel("happy", 1200); this.burst(6, "spark");
      this.onPoke?.();
    } else if (this.hitCat(x, y)) {
      this.catAwakeUntil = performance.now() + 2500;
      this.parts.push({ x: 100, y: 168, vx: 0, vy: -16, life: 1.5, age: 0, kind: "heart", c: "#FF7AA2", g: -3 });
      this.onPoke?.();
    }
  }

  // ------------------------------------------------------------ main loop
  frame(now) {
    if (document.hidden) { this.last = now; return; }
    const fps = this.reduced ? 4 : 24;
    if (now - this.last < 1000 / fps) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.t = now / 1000;
    const d = new Date();
    const hour = this.mode === "auto" ? d.getHours() + d.getMinutes() / 60 : { dawn: 7, day: 13, dusk: 19, night: 23 }[this.mode] ?? 13;
    this.hour = hour;
    this.pal = paletteAt(hour);
    this.update(dt, now);
    this.draw(now);
    this.placeBubble();
  }

  update(dt, now) {
    if (this.hopV || this.hop) {
      this.hopV += 220 * dt;
      this.hop -= this.hopV * dt;
      if (this.hop <= 0) { this.hop = 0; this.hopV = 0; }
    }
    if (this.mood && now > this.moodUntil) this.mood = null;
    // eyes follow the pointer
    if (this.pointer) {
      const [px, py] = this.pointer;
      this.look = [Math.max(-1, Math.min(1, Math.round((px - KX) / 50))), py > 183 ? 1 : 0];
    }
    if (now > this.blinkAt + 140 && Math.random() < dt / 3.5) this.blinkAt = now;
    // rest: sip tea now and then
    if (this.state() === "rest" && now > this.nextSip) { this.sipUntil = now + 1800; this.nextSip = now + 7000 + Math.random() * 4000; }
    // ambient particles
    if (!this.reduced) {
      if (Math.random() < dt * 1.6 && !this.sipping(now)) this.parts.push({ x: 163 + Math.random() * 2, y: DY - 12, vx: (Math.random() - 0.5) * 3, vy: -7, life: 2.2, age: 0, kind: "steam", c: "#FFFFFF", g: 0 });
      if (this.state() === "sleep" && Math.random() < dt * 0.7) this.parts.push({ x: KX + 8, y: 160 + KO, vx: 6, vy: -9, life: 2.6, age: 0, kind: "z", c: "#CFC8FF", g: 0 });
      if (this.state() === "focus" && Math.random() < dt * 0.12) this.parts.push({ x: KX + 14, y: 140 + KO, vx: 5, vy: -8, life: 2.4, age: 0, kind: "note", c: "#FF9CC0", g: 0 });
    }
    for (const p of this.parts) { p.age += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.parts = this.parts.filter((p) => p.age < p.life);
    for (const c of this.clouds) { c.x += c.v * dt; if (c.x > GL.w + 10) c.x = -c.w - 10; }
    for (const r of this.drops) { r.y += r.v * dt; r.x -= r.v * dt * 0.12; if (r.y > GL.h) { r.y = -4; r.x = Math.random() * (GL.w + 10); } }
  }

  state() {
    if (performance.now() < this.celebrateUntil) return "celebrate";
    if (this.mood === "happy") return "happy";
    if (this.mood === "sad") return "sad";
    return this.base;
  }
  sipping(now) { return this.state() === "rest" && now < this.sipUntil; }

  // ------------------------------------------------------------ drawing helpers
  px(x, y, w, h, c) { this.ctx.fillStyle = c; this.ctx.fillRect(Math.round(x), Math.round(y), w, h); }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = -ry; y <= ry; y++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
      this.px(cx - hw, cy + y, hw * 2 + 1, 1, c);
    }
  }
  shaded(cx, cy, rx, ry, hi, mid, dk) {
    this.ellipse(cx, cy, rx + 1, ry + 1, C.ol);
    const ctx = this.ctx;
    for (let y = -ry; y <= ry; y++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
      for (let x = -hw; x <= hw; x++) {
        const l = -((x / rx) * 0.6 + (y / ry) * 0.7);
        ctx.fillStyle = l > 0.45 ? hi : l > -0.35 ? mid : dk;
        ctx.fillRect(cx + x, cy + y, 1, 1);
      }
    }
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(x0 + ((x1 - x0) * i) / n - (t >> 1), y0 + ((y1 - y0) * i) / n - (t >> 1), t, t, c);
  }
  glyph(g, x, y, c) { GLYPH[g].forEach((row, j) => [...row].forEach((v, i) => v === "1" && this.px(x + i, y + j, 1, 1, c))); }

  // ------------------------------------------------------------ scene
  draw(now) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    this.drawWall();
    this.drawWindowFrame();
    this.drawShelf();
    this.drawWallDecor();
    ctx.save(); ctx.translate(0, KO);
    this.drawChair();
    this.drawKnight(now);
    ctx.restore();
    this.drawDesk(now);
    // night falls on the room, but not on the sky behind the glass
    const pal = this.pal;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(GL.x + GL.w, GL.y, -GL.w, GL.h); ctx.clip("evenodd");
    ctx.fillStyle = `rgba(12,8,34,${pal.dark})`; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    this.drawSky(now);
    this.drawLights(now);
    this.drawParticles();
  }

  drawWall() {
    const ctx = this.ctx;
    this.px(0, 0, W, 150, C.wall);
    for (let x = 4; x < W; x += 10) this.px(x, 0, 3, 150, C.wall2);
    this.px(0, 148, W, 3, C.trim);
    this.px(0, 151, W, H - 151, C.wainscot);
    for (let x = 0; x < W; x += 24) { this.px(x, 151, 1, H, C.wain2); this.px(x + 4, 158, 16, 1, C.wain2); }
    void ctx;
  }

  drawWindowFrame() {
    const { x, y, w, h } = WIN;
    // curtains + rod
    this.px(x - 18, y - 6, w + 36, 3, C.rod);
    const sway = this.reduced ? 0 : Math.round(Math.sin(this.t * 0.6));
    for (const side of [-1, 1]) {
      const cx = side < 0 ? x - 14 : x + w + 2;
      for (let i = 0; i < 12; i++) {
        const yy = y - 3 + i * 10;
        const off = side * Math.round(Math.sin(i * 0.5) * 1) + (i > 6 ? sway * side : 0);
        this.px(cx + off, yy, 12, 10, i % 2 ? C.curtain : C.curtain2);
        this.px(cx + off + (side < 0 ? 8 : 1), yy, 3, 10, C.curtain2);
      }
      this.px(cx + 1, y + 50, 10, 3, C.gold);
    }
    this.px(x - 2, y - 2, w + 4, h + 4, C.ol);
    this.px(x, y, w, h, C.frame);
    this.px(x + w - 3, y, 3, h, C.frame2);
    // sill with a candle-cactus
    this.px(x - 6, y + h, w + 12, 4, C.sill);
    this.px(x - 6, y + h + 4, w + 12, 2, C.frame2);
    this.px(x + 8, y + h - 6, 6, 6, C.pot); this.px(x + 9, y + h - 12, 4, 6, C.leaf2); this.px(x + 10, y + h - 14, 2, 2, C.leaf);
  }

  drawSky(now) {
    const pal = this.pal;
    const key = pal.top.map((v) => v | 0).join() + pal.bot.map((v) => v | 0).join();
    if (key !== this.skyKey) {
      this.skyKey = key;
      const s = this.sky.getContext("2d");
      for (let y = 0; y < GL.h; y++) for (let x = 0; x < GL.w; x++) {
        const t = y / (GL.h - 1);
        const lv = Math.min(5, Math.floor(t * 5 + BAYER[(y % 4) * 4 + (x % 4)]));
        s.fillStyle = rgb(mix(pal.top, pal.bot, lv / 5)); s.fillRect(x, y, 1, 1);
      }
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath(); ctx.rect(GL.x, GL.y, GL.w, GL.h); ctx.clip();
    ctx.drawImage(this.sky, GL.x, GL.y);
    // stars
    if (pal.stars > 0.05) for (const s of this.stars) {
      const tw = this.reduced ? 1 : 0.5 + 0.5 * Math.sin(this.t * 1.3 + s.p);
      ctx.globalAlpha = pal.stars * tw;
      this.px(GL.x + s.x, GL.y + s.y, 1, 1, "#FFF6D8");
      if (s.b === 3 && tw > 0.8) { this.px(GL.x + s.x - 1, GL.y + s.y, 3, 1, "#FFF6D8"); this.px(GL.x + s.x, GL.y + s.y - 1, 1, 3, "#FFF6D8"); }
    }
    ctx.globalAlpha = 1;
    // sun or moon on an arc
    const h = this.hour;
    const isDay = h >= 6 && h < 19.5;
    const f = isDay ? (h - 6) / 13.5 : ((h + 24 - 19.5) % 24) / 10.5;
    const bx = GL.x + 8 + f * (GL.w - 16), by = GL.y + 56 - Math.sin(f * Math.PI) * 44;
    if (isDay) {
      ctx.globalAlpha = 0.35; this.ellipse(bx, by, 9, 9, "#FFF3C4"); ctx.globalAlpha = 1;
      this.ellipse(bx, by, 6, 6, h < 8 || h > 17 ? "#FFB86B" : "#FFF1A8");
    } else {
      ctx.globalAlpha = 0.25; this.ellipse(bx, by, 8, 8, "#E8E6FF"); ctx.globalAlpha = 1;
      this.ellipse(bx, by, 5, 5, "#F4F1E0");
      this.ellipse(bx + 3, by - 2, 4, 4, rgb(mix(pal.top, pal.bot, 0.3)));
    }
    // clouds
    ctx.globalAlpha = pal.cloud * 0.9;
    for (const c of this.clouds) {
      const cx = GL.x + Math.round(c.x), cy = GL.y + c.y;
      const col = rgb(mix([255, 255, 255], pal.bot, 0.25));
      this.px(cx, cy + 3, c.w, 4, col); this.px(cx + 3, cy, c.w - 8, 4, col); this.px(cx + c.w / 2, cy - 2, 6, 3, col);
    }
    ctx.globalAlpha = 1;
    // far hills, castle, near hill
    const far = rgb(pal.far), hill = rgb(pal.hill);
    for (let x = 0; x < GL.w; x++) {
      const y1 = Math.round(70 + Math.sin(x * 0.07) * 4 + Math.sin(x * 0.19) * 2);
      this.px(GL.x + x, GL.y + y1, 1, GL.h - y1, far);
    }
    const cx0 = GL.x + 58, cy0 = GL.y + 58;
    this.px(cx0, cy0 + 4, 22, 12, far); this.px(cx0 - 2, cy0 - 2, 6, 18, far); this.px(cx0 + 18, cy0 - 2, 6, 18, far); this.px(cx0 + 8, cy0 - 8, 6, 14, far);
    for (const tx of [cx0 - 2, cx0 + 18]) for (let i = 0; i < 3; i++) this.px(tx + i * 2, cy0 - 4, 1, 2, far);
    this.px(cx0 + 10, cy0 - 14, 1, 6, far); this.px(cx0 + 11, cy0 - 14, 4, 2, "#E8434F");
    if (pal.lamp > 0.3) {
      ctx.globalAlpha = Math.min(1, pal.lamp);
      for (const [wx, wy] of [[cx0, cy0 + 2], [cx0 + 20, cy0 + 2], [cx0 + 10, cy0 - 4], [cx0 + 6, cy0 + 8], [cx0 + 14, cy0 + 8]]) {
        const fl = this.reduced ? 1 : 0.7 + 0.3 * Math.sin(this.t * 2 + wx);
        ctx.globalAlpha = Math.min(1, pal.lamp) * fl; this.px(wx, wy, 1, 2, "#FFD27A");
      }
      ctx.globalAlpha = 1;
    }
    for (let x = 0; x < GL.w; x++) {
      const y1 = Math.round(80 + Math.sin(x * 0.045 + 1) * 5);
      this.px(GL.x + x, GL.y + y1, 1, GL.h - y1, hill);
      if (x % 9 === 3) { this.px(GL.x + x, GL.y + y1 - 5, 3, 5, hill); this.px(GL.x + x + 1, GL.y + y1 - 7, 1, 2, hill); }
    }
    // rain on the glass
    if (this.rain) {
      ctx.globalAlpha = 0.55;
      for (const r of this.drops) { this.px(GL.x + r.x, GL.y + r.y, 1, 3, "#BFD8FF"); }
      ctx.globalAlpha = 0.18; this.px(GL.x, GL.y, GL.w, GL.h, "#5A6A9A");
      ctx.globalAlpha = 1;
    }
    // glass sheen
    ctx.globalAlpha = 0.08; this.line(GL.x + 10, GL.y + 30, GL.x + 30, GL.y + 10, "#FFFFFF", 3); this.line(GL.x + 58, GL.y + 80, GL.x + 88, GL.y + 50, "#FFFFFF", 2);
    ctx.globalAlpha = 1;
    ctx.restore();
    // mullions on top of the glass, dimmed like the room
    const fr = rgb(mix(hex(C.frame), [12, 8, 34], this.pal.dark * 0.8));
    this.px(GL.x + GL.w / 2 - 1, GL.y, 3, GL.h, fr);
    this.px(GL.x, GL.y + GL.h / 2 - 1, GL.w, 3, fr);
  }

  drawShelf() {
    // bookshelf on the left
    const x = 22, y = 36;
    this.px(x - 1, y - 1, 92, 104, C.ol);
    this.px(x, y, 90, 102, C.shelf);
    this.px(x + 3, y + 3, 84, 96, "#3D2A22");
    const books = ["#D9474A", "#3E5BBE", "#F2C14E", "#5FD3C4", "#B65CF2", "#E8944A", "#7CCB5A", "#FF86B0"];
    for (let r = 0; r < 3; r++) {
      const sy = y + 3 + r * 32;
      this.px(x, sy + 29, 90, 3, C.shelf);
      let bx = x + 5;
      let i = r * 3;
      while (bx < x + 84) {
        const bw = 4 + ((i * 7) % 4), bh = 18 + ((i * 5) % 9);
        if (r === 1 && bx > x + 50 && bx < x + 70) { // potions
          this.px(bx, sy + 18, 6, 11, "#5FD3C4"); this.px(bx + 2, sy + 14, 2, 4, "#9FE8DD"); this.px(bx + 1, sy + 20, 2, 3, "#C8FFF5");
          this.px(bx + 8, sy + 20, 6, 9, "#FF7AA2"); this.px(bx + 10, sy + 17, 2, 3, "#FFC0D4");
          bx += 18; i++; continue;
        }
        if (r === 2 && bx > x + 60 && bx < x + 68) { this.px(bx, sy + 15, 12, 14, C.gold); this.px(bx + 2, sy + 9, 8, 6, C.gold); this.px(bx + 4, sy + 17, 4, 4, "#C8962E"); bx += 16; i++; continue; }
        this.px(bx, sy + 29 - bh, bw, bh, books[i % books.length]);
        this.px(bx, sy + 29 - bh + 3, bw, 1, "rgba(255,255,255,.35)");
        bx += bw + 1; i++;
      }
    }
    // right side: framed map + clock
    this.px(288, 40, 64, 46, C.ol); this.px(289, 41, 62, 44, C.frame); this.px(292, 44, 56, 38, "#E8D7AE");
    this.line(296, 72, 310, 58, "#9C7B54"); this.line(310, 58, 324, 66, "#9C7B54"); this.line(324, 66, 340, 52, "#9C7B54");
    this.px(338, 50, 4, 4, "#D9474A"); this.px(300, 50, 8, 6, "#7FB28A"); this.px(322, 74, 10, 4, "#8FC1E8");
    this.px(300, 96, 36, 36, C.ol); this.ellipse(318, 114, 16, 16, C.frame); this.ellipse(318, 114, 13, 13, "#F6EBD0");
    const d = new Date(), hh = ((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2, mm = d.getMinutes() / 60 * Math.PI * 2;
    this.line(318, 114, 318 + Math.sin(hh) * 7, 114 - Math.cos(hh) * 7, C.ink, 2);
    this.line(318, 114, 318 + Math.sin(mm) * 10, 114 - Math.cos(mm) * 10, C.ink, 1);
  }

  drawWallDecor() {
    // knight's banner between shelf and window
    const bx = 116, by = 26;
    this.px(bx - 2, by - 2, 20, 2, C.rod);
    this.px(bx, by, 16, 46, "#3E5BBE"); this.px(bx + 12, by, 4, 46, "#2C418E");
    for (let i = 0; i < 8; i++) this.px(bx + i, by + 46 + Math.min(i, 7 - i), 1, 1, "#3E5BBE");
    for (let i = 8; i < 16; i++) this.px(bx + i, by + 46 + Math.min(i - 8, 15 - i), 1, 1, "#2C418E");
    this.px(bx + 7, by + 12, 2, 16, C.gold); this.px(bx + 3, by + 14, 4, 3, "#7CCB5A"); this.px(bx + 9, by + 18, 4, 3, "#7CCB5A");
    // sword + shield on the right of the window
    const sx = 258, sy = 30;
    this.shaded(sx + 9, sy + 24, 10, 13, "#E8E1C8", "#C9B98E", "#9C8A5E");
    this.px(sx + 7, sy + 14, 4, 22, "#D9474A"); this.px(sx + 1, sy + 22, 16, 4, "#D9474A");
    this.line(sx - 2, sy + 2, sx + 22, sy + 46, "#D8DEE9", 2);
    this.line(sx + 2, sy + 10, sx + 8, sy + 4, C.gold, 2);
  }

  drawChair() {
    this.px(KX - 19, 144, 38, 3, C.ol);
    this.px(KX - 18, 146, 36, 44, C.chair);
    this.px(KX - 15, 149, 30, 38, C.chair2);
    this.px(KX - 20, 142, 4, 48, C.chair); this.px(KX + 16, 142, 4, 48, C.chair);
    this.px(KX - 21, 140, 6, 4, C.gold); this.px(KX + 15, 140, 6, 4, C.gold);
  }

  drawKnight(now) {
    const st = this.state();
    const bob = this.reduced ? 0 : Math.round(Math.sin(this.t * (st === "sleep" ? 0.9 : 1.8)) * 0.6 + 0.4) * (st === "focus" ? 0 : 1);
    const hy = this.hopY();
    let headY = 148 + hy - bob, bodyY = hy;
    if (st === "focus") headY += 2;
    if (st === "sad") headY += 2;
    if (st === "sleep") headY = 170 + hy;
    if (st === "happy" && !this.reduced) bodyY += Math.round(Math.abs(Math.sin(this.t * 10)) * -2);

    // cape behind
    if (this.acc === "cape") {
      this.px(KX - 15, 160 + bodyY, 30, 30, C.cape);
      this.px(KX - 15, 160 + bodyY, 3, 30, "#6E2030");
    }
    // torso
    for (let y = 0; y < 26; y++) {
      const hw = 10 + Math.round(y / 8);
      this.px(KX - hw - 1, 163 + y + bodyY, hw * 2 + 3, 1, C.ol);
      this.px(KX - hw, 163 + y + bodyY, 2, 1, C.mail);
      this.px(KX + hw - 1, 163 + y + bodyY, 2, 1, C.mail);
      this.px(KX - hw + 2, 163 + y + bodyY, hw - 2, 1, C.tabard);
      this.px(KX, 163 + y + bodyY, hw - 2, 1, C.tabardDk);
    }
    this.px(KX - 1, 168 + bodyY, 2, 8, C.gold); this.px(KX - 4, 170 + bodyY, 3, 2, C.leaf); this.px(KX + 1, 172 + bodyY, 3, 2, C.leaf);
    // gorget
    this.px(KX - 7, 159 + bodyY, 14, 5, C.ol); this.px(KX - 6, 160 + bodyY, 12, 3, C.steelDk);
    if (this.acc === "scarf") {
      this.px(KX - 9, 158 + bodyY, 18, 5, C.scarf); this.px(KX - 9, 161 + bodyY, 18, 2, C.scarf2);
      this.px(KX + 3, 163 + bodyY, 4, 9 + (this.reduced ? 0 : Math.round(Math.sin(this.t * 3))), C.scarf);
    }
    // arms
    const writing = st === "focus";
    const wob = writing && !this.reduced ? Math.round(Math.sin(this.t * 7)) : 0;
    const sip = this.sipping(now);
    const cheer = st === "celebrate";
    const sleep = st === "sleep";
    const L = [KX - 12, 166 + bodyY], R = [KX + 12, 166 + bodyY];
    const armDraw = (sx, sy, ex, ey, hx, hy2) => {
      this.line(sx, sy, ex, ey, C.ol, 5); this.line(hx, hy2, ex, ey, C.ol, 5);
      this.line(sx, sy, ex, ey, C.steel, 3); this.line(hx, hy2, ex, ey, C.steel, 3);
      this.px(hx - 2, hy2 - 2, 4, 4, C.steelDk);
    };
    if (sleep) {
      armDraw(L[0], L[1], KX - 16, 182, KX - 2, 180);
      armDraw(R[0], R[1], KX + 16, 182, KX + 2, 180);
    } else {
      if (sip) armDraw(L[0], L[1], KX - 16, 176, KX - 8, 158 + bodyY);
      else armDraw(L[0], L[1], KX - 17, 180, KX - 8, 185);
      if (cheer) armDraw(R[0], R[1], KX + 18, 158 + bodyY, KX + 18, 144 + bodyY);
      else armDraw(R[0], R[1], KX + 17, 180, KX + 7 + wob, 184);
    }
    if (sip) { this.px(KX - 12, 152 + bodyY, 7, 8, C.mug); this.px(KX - 12, 158 + bodyY, 7, 2, C.mug2); }
    if (cheer) { // raised sword
      this.px(KX + 16, 140 + bodyY, 5, 3, C.gold);
      this.px(KX + 17, 116 + bodyY, 3, 24, "#E4E9F2"); this.px(KX + 19, 116 + bodyY, 1, 24, "#A9B3C8");
      this.px(KX + 18, 114 + bodyY, 1, 2, "#FFFFFF");
      if (!this.reduced && Math.sin(this.t * 12) > 0.3) this.glyph("spark", KX + 22, 118 + bodyY, "#FFF6D8");
    }
    // helmet
    const cx = KX, cy = headY;
    if (this.acc === "plume") {
      const sw = this.reduced ? 0 : Math.round(Math.sin(this.t * 2.2));
      for (let i = 0; i < 9; i++) this.px(cx - 2 - i + sw * (i > 4 ? 1 : 0), cy - 12 - Math.round(Math.sin(i / 3) * 5), 4, 4, i % 2 ? C.plume : C.plume2);
    }
    this.shaded(cx, cy, 11, 12, C.steelHi, C.steel, C.steelDk);
    this.px(cx - 1, cy - 12, 2, 9, C.steelHi);
    this.px(cx - 9, cy - 1, 18, 4, C.visor);
    this.px(cx - 1, cy + 3, 2, 6, C.visor);
    for (let i = 0; i < 3; i++) this.px(cx + 4 + i * 2, cy + 6, 1, 1, C.visor);
    // eyes
    const blink = performance.now() - this.blinkAt < 140;
    const [lx, ly] = st === "focus" ? [0, 1] : this.look;
    if (sleep || blink) {
      this.px(cx - 6, cy + 1, 3, 1, C.eye); this.px(cx + 3, cy + 1, 3, 1, C.eye);
    } else if (st === "happy" || st === "celebrate") {
      for (const ex of [cx - 6 + lx, cx + 3 + lx]) { this.px(ex, cy + 1, 1, 1, C.eye); this.px(ex + 1, cy, 1, 1, C.eye); this.px(ex + 2, cy + 1, 1, 1, C.eye); }
    } else if (st === "sad") {
      this.px(cx - 5 + lx, cy + 1, 2, 1, C.eye); this.px(cx + 3 + lx, cy + 1, 2, 1, C.eye);
      this.px(cx + 10, cy - 6, 2, 3, "#8FC1E8");
    } else {
      this.px(cx - 6 + lx + 1, cy - 1 + ly + 1, 2, 2, C.eye); this.px(cx + 3 + lx, cy - 1 + ly + 1, 2, 2, C.eye);
    }
    if (this.acc === "headphones") {
      this.line(cx - 12, cy - 2, cx - 9, cy - 10, C.phones2, 2); this.line(cx - 9, cy - 10, cx, cy - 14, C.phones2, 2); this.line(cx, cy - 14, cx + 9, cy - 10, C.phones2, 2); this.line(cx + 9, cy - 10, cx + 12, cy - 2, C.phones2, 2);
      this.px(cx - 15, cy - 4, 5, 9, C.ol); this.px(cx - 14, cy - 3, 3, 7, C.phones);
      this.px(cx + 10, cy - 4, 5, 9, C.ol); this.px(cx + 11, cy - 3, 3, 7, C.phones);
    }
    if (this.acc === "crown") {
      this.px(cx - 7, cy - 13, 14, 4, C.crown);
      for (const dx of [-7, -2, 3]) this.px(cx + dx, cy - 16, 4, 3, C.crown);
      this.px(cx - 1, cy - 12, 2, 2, "#D9474A");
    }
  }

  drawDesk(now) {
    const ctx = this.ctx;
    // desk
    this.px(64, DY - 1, 256, 1, C.ol);
    this.px(64, DY, 256, 4, C.deskTop);
    this.px(64, DY, 256, 1, C.deskEdge);
    this.px(64, DY + 4, 256, H - DY - 4, C.deskFront);
    for (let x = 64; x < 320; x += 32) this.px(x, DY + 4, 1, H - DY, C.plank);
    this.px(170, DY + 10, 44, 10, C.plank); this.px(188, DY + 14, 8, 2, C.gold);
    // open book
    const flip = this.state() === "focus" && !this.reduced && (this.t % 20) < 0.6;
    this.px(KX - 15, DY - 4, 30, 4, C.ol);
    this.px(KX - 14, DY - 5, 13, 4, C.page); this.px(KX + 1, DY - 5, 13, 4, C.page2);
    this.px(KX - 1, DY - 5, 2, 5, C.ink);
    for (let i = 0; i < 3; i++) { this.px(KX - 12, DY - 4 + i, 9 - i * 2, 1, "rgba(42,33,64,.35)"); this.px(KX + 3, DY - 4 + i, 9 - i, 1, "rgba(42,33,64,.35)"); }
    if (flip) this.px(KX - 1, DY - 10, 8, 6, C.page);
    // quill in the right hand when writing
    if (this.state() === "focus") {
      const wob = this.reduced ? 0 : Math.round(Math.sin(this.t * 7));
      this.line(KX + 7 + wob, DY - 4, KX + 13 + wob, DY - 14, "#FFFFFF", 1);
      this.px(KX + 12 + wob, DY - 16, 3, 3, "#F6F6F6");
    }
    // mug
    if (!this.sipping(now)) {
      this.px(159, DY - 9, 9, 9, C.ol); this.px(160, DY - 8, 7, 8, C.mug); this.px(160, DY - 3, 7, 2, C.mug2);
      this.px(167, DY - 6, 3, 4, C.ol); this.px(167, DY - 5, 2, 2, C.mug);
    }
    // hourglass = timer progress
    const hx = 144, hy = DY - 16;
    this.px(hx, hy, 10, 2, C.frame); this.px(hx, hy + 14, 10, 2, C.frame);
    this.px(hx + 1, hy + 2, 1, 12, C.frame2); this.px(hx + 8, hy + 2, 1, 12, C.frame2);
    ctx.globalAlpha = 0.35; this.px(hx + 2, hy + 2, 6, 12, "#CFE8FF"); ctx.globalAlpha = 1;
    const top = Math.round((1 - this.progress) * 5), bot = Math.round(this.progress * 5);
    for (let i = 0; i < top; i++) this.px(hx + 3 + (i < 2 ? 0 : 0), hy + 7 - i, 4 - (i > 3 ? 2 : 0), 1, "#FFB454");
    for (let i = 0; i < bot; i++) this.px(hx + 2 + Math.floor(i / 3), hy + 13 - i, 6 - Math.floor(i / 3) * 2, 1, "#FFB454");
    if (this.running && !this.reduced && Math.sin(this.t * 10) > -0.5) this.px(hx + 4, hy + 8, 1, 4, "#FFD089");
    // lamp
    const lx = 236;
    this.px(lx, DY - 3, 14, 3, C.lampMetal);
    this.line(lx + 7, DY - 3, lx + 3, DY - 20, C.lampMetal, 2);
    this.line(lx + 3, DY - 20, lx + 12, DY - 30, C.lampMetal, 2);
    this.px(lx + 6, DY - 34, 14, 2, C.shade2); this.px(lx + 4, DY - 32, 18, 6, C.shade); this.px(lx + 4, DY - 27, 18, 1, C.shade2);
    this.px(lx + 10, DY - 26, 6, 2, this.pal.lamp > 0.2 ? C.bulb : "#C9C2A8");
    // plant grows with today's focus
    const px0 = 272;
    this.px(px0, DY - 8, 12, 8, C.pot); this.px(px0 - 1, DY - 9, 14, 2, C.pot2); this.px(px0 + 8, DY - 7, 3, 7, C.pot2);
    const sway = this.reduced ? 0 : Math.round(Math.sin(this.t * 1.2) * 0.6);
    const stem = [0, 3, 7, 11, 14][this.stage] || 0;
    if (this.stage === 0) this.px(px0 + 5, DY - 10, 2, 1, C.leaf2);
    if (stem) this.px(px0 + 5 + sway, DY - 9 - stem, 2, stem, C.leaf2);
    const leaves = [[], [[3, 3]], [[3, 4], [5, 6]], [[3, 4], [6, 7], [10, 5]], [[3, 4], [6, 7], [10, 5], [12, 8]]][this.stage] || [];
    leaves.forEach(([h, w], i) => {
      const side = i % 2 ? 1 : -1, yy = DY - 9 - h;
      this.px(side < 0 ? px0 + 5 - w + sway : px0 + 7 + sway, yy, w, 2, C.leaf);
      this.px(side < 0 ? px0 + 5 - w + sway : px0 + 7 + sway, yy + 1, w, 1, C.leaf2);
    });
    if (this.stage >= 4) {
      const fy = DY - 9 - stem - 3, fx = px0 + 6 + sway;
      this.px(fx - 2, fy, 5, 3, C.flower); this.px(fx - 1, fy - 1, 3, 5, C.flower); this.px(fx, fy + 1, 1, 1, C.gold);
    }
    // books + cat on the left
    this.px(116, DY - 12, 22, 4, "#3E5BBE"); this.px(118, DY - 8, 20, 4, "#D9474A"); this.px(115, DY - 4, 24, 4, "#F2C14E");
    const awake = performance.now() < this.catAwakeUntil;
    const cx = 98, cy = DY - 5;
    this.ellipse(cx, cy, 12, 6, C.ol);
    this.ellipse(cx, cy, 11, 5, C.cat);
    this.px(cx - 6, cy - 4, 2, 6, C.cat2); this.px(cx - 1, cy - 5, 2, 6, C.cat2); this.px(cx + 4, cy - 4, 2, 5, C.cat2);
    this.px(cx - 8, cy + 2, 14, 2, C.catBelly);
    // head
    this.ellipse(cx + 10, cy - 2, 5, 4, C.ol); this.ellipse(cx + 10, cy - 2, 4, 3, C.cat);
    this.px(cx + 6, cy - 7, 2, 3, C.cat); this.px(cx + 12, cy - 7, 2, 3, C.cat);
    this.px(cx + 6, cy - 6, 1, 1, "#FF9CC0"); this.px(cx + 13, cy - 6, 1, 1, "#FF9CC0");
    if (awake) { this.px(cx + 8, cy - 3, 1, 2, C.ink); this.px(cx + 12, cy - 3, 1, 2, C.ink); }
    else { this.px(cx + 7, cy - 2, 2, 1, C.ink); this.px(cx + 11, cy - 2, 2, 1, C.ink); }
    this.px(cx + 10, cy, 1, 1, "#FF9CC0");
    // tail
    const tw = this.reduced ? 0 : Math.sin(this.t * (awake ? 6 : 1.4));
    for (let i = 0; i < 7; i++) this.px(cx - 11 - i, cy + 1 - Math.round(Math.sin(i / 2 + tw) * 2 + i * 0.4), 2, 2, i % 3 === 2 ? C.cat2 : C.cat);
  }

  drawLights(now) {
    const ctx = this.ctx, pal = this.pal;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    // daylight from the window
    if (pal.dark < 0.3) {
      ctx.globalAlpha = (0.3 - pal.dark) * 0.12;
      ctx.fillStyle = "#FFF3D0";
      ctx.beginPath(); ctx.moveTo(GL.x, GL.y + GL.h); ctx.lineTo(GL.x + GL.w, GL.y + GL.h); ctx.lineTo(GL.x + GL.w + 40, DY); ctx.lineTo(GL.x + 10, DY); ctx.closePath(); ctx.fill();
    }
    // desk lamp
    if (pal.lamp > 0.05) {
      const fl = this.reduced ? 1 : 0.94 + Math.sin(this.t * 13) * 0.03 + Math.sin(this.t * 3.1) * 0.03;
      const g = ctx.createRadialGradient(249, DY - 22, 2, 249, DY - 10, 80);
      g.addColorStop(0, `rgba(255,190,110,${0.55 * pal.lamp * fl})`);
      g.addColorStop(0.5, `rgba(255,150,80,${0.18 * pal.lamp * fl})`);
      g.addColorStop(1, "rgba(255,140,80,0)");
      ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(160, 100, 224, 116);
    }
    // fairy lights across the top
    const cols = ["#FFB454", "#FF7AA2", "#5FD3C4", "#FFF1A8"];
    let k = 0;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    for (let x = 0; x <= W; x++) { const y = 4 + Math.round(Math.sin(Math.PI * ((x % 96) / 96)) * 7); this.px(x, y, 1, 1, "#2A2140"); }
    for (let x = 6; x < W; x += 12, k++) {
      const y = 5 + Math.round(Math.sin(Math.PI * ((x % 96) / 96)) * 7);
      const on = this.reduced ? 1 : 0.6 + 0.4 * Math.sin(this.t * 1.7 + k * 1.3);
      const c = cols[k % cols.length];
      this.px(x, y, 2, 3, c);
      if (pal.lamp > 0.2) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.22 * pal.lamp * on;
        this.ellipse(x + 1, y + 1, 4, 4, c);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      }
    }
    ctx.restore();
  }

  drawParticles() {
    const ctx = this.ctx;
    for (const p of this.parts) {
      const a = Math.max(0, 1 - p.age / p.life);
      ctx.globalAlpha = p.kind === "steam" ? a * 0.35 : a;
      if (p.kind === "steam") this.px(p.x + Math.sin(p.age * 3) * 1.5, p.y, 1, 2, p.c);
      else if (GLYPH[p.kind]) this.glyph(p.kind, p.x, p.y, p.c);
      else this.px(p.x, p.y, 2, 2, p.c);
    }
    ctx.globalAlpha = 1;
  }

  placeBubble() {
    const b = this.bubble;
    if (!b || !b.classList.contains("show")) return;
    const x = this.left + (KX + 16) * this.s, y = this.top + (136 + KO + this.hopY()) * this.s;
    b.style.left = x + "px"; b.style.top = y + "px";
  }
}
