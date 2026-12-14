// Pixel-art campfire scene: a knight resting by a fire with his wolf, in front of
// castle ruins. Drawn in code at 384x216 and scaled up with crisp pixels.
// The sky, light and fire follow the real hour.

const W = 384, H = 216;
const VW = 320, VH = 180, OX = 32, OY = 26; // visible window into the world (zoomed in)
const GY = 197;                       // ground line where characters sit
const KX = 224;                       // knight centre x
const FX = 186, FY = 199;             // campfire base
const WX = 146;                       // wolf body centre x

// Optional hand-made art. Drop PNGs in /art with these names; anything missing falls
// back to the drawings in code. A flat background colour is removed automatically.
// Knight faces LEFT (toward the fire), wolf faces RIGHT.
const ART = {
  knight: "knight.png", knightRead: "knight-read.png", knightWarm: "knight-warm.png",
  knightSleep: "knight-sleep.png", knightCheer: "knight-cheer.png",
  wolf: "wolf.png", wolfAwake: "wolf-awake.png",
};
const KNIGHT_H = 50;   // knight sprite height in world units
const WOLF_W = 70;     // wolf sprite width in world units
const KNIGHT_CX = 231, WOLF_CX = 134; // sprite centres: clear of the fire ring

function loadArt(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(cleanSprite(img));
    img.onerror = () => resolve(null);
    img.src = "art/" + file;
  });
}

// Remove a flat background (flood fill from the corners) and trim to content.
function cleanSprite(img) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const { width: w, height: h } = c;
  const id = g.getImageData(0, 0, w, h), d = id.data;
  const at = (x, y) => (y * w + x) * 4;
  const corner = d[at(0, 0) + 3] > 200 ? [d[0], d[1], d[2]] : null;
  if (corner) {
    const near = (o) => Math.abs(d[o] - corner[0]) + Math.abs(d[o + 1] - corner[1]) + Math.abs(d[o + 2] - corner[2]) < 60;
    const seen = new Uint8Array(w * h);
    const stack = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x;
      if (seen[i]) continue;
      seen[i] = 1;
      const o = i * 4;
      if (d[o + 3] === 0 || near(o)) { d[o + 3] = 0; stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    }
    // soften the fringe left by the key colour
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const o = at(x, y);
      if (d[o + 3] && (!d[at(x + 1, y) + 3] || !d[at(x - 1, y) + 3] || !d[at(x, y + 1) + 3] || !d[at(x, y - 1) + 3]) && near(o)) d[o + 3] = 0;
    }
    g.putImageData(id, 0, 0);
  }
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[at(x, y) + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return null;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(c, -x0, -y0);
  return out;
}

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
  night: { top: "#060920", bot: "#1A2152", dark: 0.56, fire: 1, stars: 1, cloud: 0.15, fly: 1 },
  dawn:  { top: "#2E3470", bot: "#E99A86", dark: 0.3, fire: 0.75, stars: 0.25, cloud: 0.8, fly: 0.2 },
  day:   { top: "#5AA6E8", bot: "#CDEBFA", dark: 0, fire: 0.45, stars: 0, cloud: 1, fly: 0 },
  dusk:  { top: "#271F58", bot: "#EE875A", dark: 0.32, fire: 0.9, stars: 0.3, cloud: 0.7, fly: 0.5 },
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
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const C = {
  ol: "#141020",
  grass: "#4C8A3A", grass2: "#3D7230", grass3: "#69A84A", grass4: "#2F5C27",
  stone: ["#8C8C96", "#7A7A86", "#9C9CA6", "#6E6E7A"], mortar: "#4A4A56", stoneHi: "#B4B4BE",
  trunk: "#5A3A28", trunk2: "#3E281C", trunk3: "#74503A",
  leaf: ["#2E5C30", "#3D7A3A", "#22472A", "#4E8E44"],
  pine: "#1F4034", pine2: "#183329",
  steelHi: "#E2E7F0", steel: "#A6B0C4", steelDk: "#687290", visor: "#120E1C", eye: "#FFE7A0",
  cape: "#A3303C", cape2: "#7A2230", capeOl: "#4A1520", royal: "#2F4596", royal2: "#22336E",
  belt: "#5A3A28", gold: "#F2C14E",
  wolf: "#9C9CA6", wolf2: "#77778A", wolf3: "#5C5C6E", wolfHi: "#CDCDD4", nose: "#1A1620",
  log: "#6A4430", log2: "#4A2E20", logEnd: "#B08055",
  page: "#F6EBD0", page2: "#E2D2AE", ink: "#2A2140",
  scarf: "#D9474A", scarf2: "#A8323A", phones: "#FF7AA2", phones2: "#C9557C", plume: "#E8434F", plume2: "#B32F3E", crown: "#F2C14E",
  leafG: "#7CCB5A", leafG2: "#4F9A3E", flower: "#FF86B0",
};

const GLYPH = {
  heart: ["01010", "11111", "11111", "01110", "00100"],
  z: ["111", "001", "010", "100", "111"],
  spark: ["010", "111", "010"],
  note: ["0011", "0010", "0010", "1110", "1100"],
};

export class Room {
  constructor(canvas, bubble) {
    this.cv = canvas;
    this.main = canvas.getContext("2d");
    this.bubble = bubble;
    canvas.width = VW; canvas.height = VH;
    const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
    this.world = mk(); this.wctx = this.world.getContext("2d");
    this.staticLayer = mk();
    this.skyLayer = mk(); this.skyKey = "";
    this.mode = "auto"; this.reduced = false; this.rain = false;
    this.base = "idle"; this.mood = null; this.moodUntil = 0;
    this.stage = 0; this.acc = "none";
    this.progress = 0; this.running = false;
    this.parts = [];
    this.hop = 0; this.hopV = 0;
    this.blinkAt = 0; this.look = 0; this.pointer = null;
    this.celebrateUntil = 0; this.wolfAwakeUntil = 0; this.earAt = 0;
    this.onPoke = null; this.onPet = null; this.petAcc = 0; this.lastPet = 0;
    const r = rng(7);
    this.stars = Array.from({ length: 110 }, () => ({ x: r() * W, y: r() * 125, p: r() * 6, b: r() < 0.12, z: 0.5 + r() * 0.5 }));
    this.clouds = Array.from({ length: 4 }, (_, i) => ({ x: i * 110 + r() * 40, y: 18 + i * 11, w: 22 + i * 7, v: 1.2 + r() }));
    this.flies = Array.from({ length: 16 }, () => ({ x: 20 + r() * 344, y: 150 + r() * 50, p: r() * 6, s: 0.4 + r() * 0.6 }));
    this.drops = Array.from({ length: 120 }, () => ({ x: r() * W, y: r() * H, v: 160 + r() * 80 }));
    this.R = 0;
    this.art = {};
    for (const [k, f] of Object.entries(ART)) loadArt(f).then((im) => { if (im) this.art[k] = im; });
    this.ox = 0; this.oy = 0;
    this.resize();
    addEventListener("resize", () => { clearTimeout(this._rz); this._rz = setTimeout(() => this.resize(), 120); });
    addEventListener("pointermove", (e) => this.onMove(e));
    canvas.addEventListener("pointerdown", (e) => this.onDown(e));
    this.last = 0;
    const loop = (now) => { this.frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------ public API
  setMode(m) { this.mode = m || "auto"; this.skyKey = ""; }
  setReducedMotion(v) { this.reduced = !!v; }
  setRain(v) { this.rain = !!v; }
  setBase(b) { this.base = b; }
  feel(m, ms = 1500) { this.mood = m; this.moodUntil = performance.now() + ms; }
  setStage(s) { this.stage = s; }
  setAccessory(a) { this.acc = a || "none"; }
  setProgress(p, running) { this.progress = Math.max(0, Math.min(1, p || 0)); this.running = running; }
  jump(power = 1) { if (!this.reduced && this.hop === 0) this.hopV = -26 * power - 12; }
  celebrate() {
    this.celebrateUntil = performance.now() + 2800; this.feel("happy", 2800);
    this.wolfAwakeUntil = performance.now() + 3000; this.burst(24, "dot");
  }
  burst(n = 10, kind = "spark") {
    if (this.reduced) return;
    const cols = ["#FFB454", "#FF7AA2", "#5FD3C4", "#C6F36B", "#FFF1A8"];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 18 + Math.random() * 36;
      this.parts.push({ x: KX + (Math.random() - 0.5) * 14, y: 158 + Math.random() * 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 28, life: 1.3 + Math.random(), age: 0,
        kind: kind === "dot" || kind === "confetti" ? "dot" : kind, c: cols[i % cols.length], g: 55 });
    }
  }
  say(text, ms = 2500) {
    const b = this.bubble;
    if (!b) return;
    b.textContent = text;
    b.classList.add("show");
    this.placeBubble(true);
    clearTimeout(this._sayT);
    this._sayT = setTimeout(() => b.classList.remove("show"), ms);
  }

  // ------------------------------------------------------------ geometry + input
  resize() {
    const need = Math.max(innerWidth / VW, innerHeight / VH); // css px per world unit
    const R = Math.min(3, Math.max(1, need / 2));
    this.s = need;
    const cw = Math.ceil(VW * R), ch = Math.ceil(VH * R);
    const scale = need / R;
    this.left = Math.round((innerWidth - cw * scale) / 2);
    this.top = Math.round(innerHeight - ch * scale);
    Object.assign(this.cv.style, { width: cw * scale + "px", height: ch * scale + "px", left: this.left + "px", top: this.top + "px" });
    if (Math.abs(R - this.R) < 0.01 && this.cv.width === cw) return;
    this.R = R;
    this.cv.width = cw; this.cv.height = ch;
    for (const c of [this.world, this.staticLayer, this.skyLayer]) { c.width = Math.ceil(W * R); c.height = Math.ceil(H * R); }
    this.skyKey = "";
    this.buildStatic();
  }
  toLocal(e) { return [(e.clientX - this.left) / this.s + OX, (e.clientY - this.top) / this.s + OY]; }
  hitKnight(x, y) { const c = this.art.knight ? KNIGHT_CX : KX; return x > c - 22 && x < c + 26 && y > (this.art.knight ? GY - KNIGHT_H : 146) && y < GY + 1; }
  hitWolf(x, y) { return this.art.wolf ? x > WOLF_CX - 34 && x < WOLF_CX + 36 && y > 150 && y < GY + 1 : x > 118 && x < 180 && y > 158 && y < GY + 1; }

  onMove(e) {
    const [x, y] = this.toLocal(e);
    this.pointer = [x, y];
    this.cv.style.cursor = this.hitKnight(x, y) || this.hitWolf(x, y) ? "pointer" : "";
    const now = performance.now();
    const sp = Math.hypot(e.movementX || 0, e.movementY || 0);
    if (this.hitWolf(x, y)) {
      this.petAcc += sp;
      if (this.petAcc > 240 && now - this.lastPet > 1400) {
        this.petAcc = 0; this.lastPet = now; this.wolfAwakeUntil = now + 3000;
        this.heart(this.art.wolf ? WOLF_CX + 24 : 166, 150); this.onPet?.();
      }
    } else if (this.hitKnight(x, y) && y < 168) {
      this.petAcc += sp;
      if (this.petAcc > 240 && now - this.lastPet > 1400) {
        this.petAcc = 0; this.lastPet = now; this.feel("happy", 1500);
        this.heart(KX - 2, 148); this.onPet?.();
      }
    }
  }
  onDown(e) {
    const [x, y] = this.toLocal(e);
    if (this.hitKnight(x, y)) { this.jump(0.7); this.feel("happy", 1200); this.burst(6, "spark"); this.onPoke?.(); }
    else if (this.hitWolf(x, y)) { this.wolfAwakeUntil = performance.now() + 3000; this.earAt = performance.now(); this.heart(this.art.wolf ? WOLF_CX + 24 : 166, 150); this.onPoke?.(); }
  }
  heart(x, y) { for (let i = 0; i < 3; i++) this.parts.push({ x: x - 5 + i * 5, y, vx: (i - 1) * 7, vy: -20, life: 1.4, age: 0, kind: "heart", c: "#FF7AA2", g: -4 }); }

  // ------------------------------------------------------------ loop
  frame(now) {
    if (document.hidden) { this.last = now; return; }
    const fps = this.reduced ? 4 : 24;
    if (now - this.last < 1000 / fps) return;
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0.04);
    this.last = now;
    this.t = now / 1000;
    const d = new Date();
    this.hour = this.mode === "auto" ? d.getHours() + d.getMinutes() / 60 : { dawn: 7, day: 13, dusk: 19, night: 23 }[this.mode] ?? 13;
    this.pal = paletteAt(this.hour);
    this.update(dt, now);
    this.draw(now);
    this.placeBubble();
  }

  state() {
    if (performance.now() < this.celebrateUntil) return "celebrate";
    if (this.mood === "happy") return "happy";
    if (this.mood === "sad") return "sad";
    return this.base;
  }

  update(dt, now) {
    if (this.hopV || this.hop) {
      this.hopV += 160 * dt; this.hop -= this.hopV * dt;
      if (this.hop <= 0) { this.hop = 0; this.hopV = 0; }
    }
    if (this.mood && now > this.moodUntil) this.mood = null;
    if (this.pointer) this.look = this.pointer[0] < KX - 30 ? -1 : this.pointer[0] > KX + 30 ? 1 : 0;
    if (now > this.blinkAt + 150 && Math.random() < dt / 3.5) this.blinkAt = now;
    if (Math.random() < dt / 7) this.earAt = now;
    if (!this.reduced) {
      const f = this.pal.fire;
      if (Math.random() < dt * 10 * f) this.parts.push({ x: FX + (Math.random() - 0.5) * 8, y: FY - 8, vx: (Math.random() - 0.5) * 6, vy: -18 - Math.random() * 16, life: 1 + Math.random() * 1.2, age: 0, kind: "ember", c: Math.random() < 0.5 ? "#FFB454" : "#FF7A2A", g: 0 });
      if (this.pal.dark < 0.15 && Math.random() < dt * 3) this.parts.push({ x: FX + (Math.random() - 0.5) * 4, y: FY - 16, vx: 2 + Math.random() * 3, vy: -10, life: 3, age: 0, kind: "smoke", c: "#C8C8D0", g: 0 });
      const st = this.state();
      if (st === "sleep" && Math.random() < dt * 0.7) this.parts.push({ x: KX + 4, y: 150, vx: 5, vy: -8, life: 2.6, age: 0, kind: "z", c: "#CFC8FF", g: 0 });
      if (now > this.wolfAwakeUntil && Math.random() < dt * 0.2 && this.pal.dark > 0.3) this.parts.push({ x: this.art.wolf ? WOLF_CX + 26 : 168, y: 150, vx: 4, vy: -6, life: 2.6, age: 0, kind: "z", c: "#B9B9D0", g: 0 });
    }
    for (const p of this.parts) { p.age += dt; p.vy += p.g * dt; p.x += p.vx * dt + (p.kind === "ember" ? Math.sin(p.age * 6 + p.x) * 0.15 : 0); p.y += p.vy * dt; }
    this.parts = this.parts.filter((p) => p.age < p.life);
    for (const c of this.clouds) { c.x += c.v * dt; if (c.x > W + 10) c.x = -c.w - 20; }
    for (const r of this.drops) { r.y += r.v * dt; r.x -= r.v * dt * 0.2; if (r.y > H) { r.y = -6; r.x = Math.random() * (W + 40); } }
  }

  // ------------------------------------------------------------ helpers
  // Coordinates are world units (384x216). Each layer is R times finer; (ox, oy) is the
  // layer's offset in world units. Shapes are rasterised at full layer resolution.
  layer(ctx, ox = 0, oy = 0) { this.ctx = ctx; this.ox = ox; this.oy = oy; }
  dx(x) { return Math.round((x - this.ox) * this.R); }
  dy(y) { return Math.round((y - this.oy) * this.R); }
  px(x, y, w, h, c) {
    const X = this.dx(x), Y = this.dy(y);
    this.ctx.fillStyle = c;
    this.ctx.fillRect(X, Y, Math.max(1, this.dx(x + w) - X), Math.max(1, this.dy(y + h) - Y));
  }
  ellipse(cx, cy, rx, ry, c) {
    const R = this.R, ccx = cx + 0.5, ccy = cy + 0.5, ex = rx + 0.5, ey = ry + 0.5;
    this.ctx.fillStyle = c;
    for (let Y = this.dy(ccy - ey); Y < this.dy(ccy + ey); Y++) {
      const wy = (Y + 0.5) / R + this.oy - ccy, t = 1 - (wy / ey) ** 2;
      if (t <= 0) continue;
      const hw = ex * Math.sqrt(t), X0 = this.dx(ccx - hw);
      this.ctx.fillRect(X0, Y, this.dx(ccx + hw) - X0, 1);
    }
  }
  shade(cx, cy, rx, ry, cols, lx = 0.6, ly = 0.75) {
    const R = this.R, ctx = this.ctx, ccx = cx + 0.5, ccy = cy + 0.5, ex = rx + 0.5, ey = ry + 0.5;
    for (let Y = this.dy(ccy - ey); Y < this.dy(ccy + ey); Y++) {
      const wy = (Y + 0.5) / R + this.oy - ccy, t = 1 - (wy / ey) ** 2;
      if (t <= 0) continue;
      const hw = ex * Math.sqrt(t), X0 = this.dx(ccx - hw), X1 = this.dx(ccx + hw);
      let run = X0, last = null;
      for (let X = X0; X < X1; X++) {
        const wx = (X + 0.5) / R + this.ox - ccx;
        const l = -((wx / ex) * lx + (wy / ey) * ly) + (bayer(X, Y) - 0.5) * 0.22;
        const c = l > 0.5 ? cols[0] : l > -0.3 ? cols[1] : cols[2];
        if (c !== last) { if (last) { ctx.fillStyle = last; ctx.fillRect(run, Y, X - run, 1); } last = c; run = X; }
      }
      if (last) { ctx.fillStyle = last; ctx.fillRect(run, Y, X1 - run, 1); }
    }
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * this.R));
    this.ctx.fillStyle = c;
    const w = Math.max(1, Math.round(t * this.R));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n + 0.5, y = y0 + ((y1 - y0) * i) / n + 0.5;
      this.ctx.fillRect(Math.round((x - this.ox) * this.R - w / 2), Math.round((y - this.oy) * this.R - w / 2), w, w);
    }
  }
  glyph(g, x, y, c) { GLYPH[g].forEach((row, j) => [...row].forEach((v, i) => v === "1" && this.px(x + i * 0.75, y + j * 0.75, 0.75, 0.75, c))); }

  // ------------------------------------------------------------ static scenery (built once)
  buildStatic() {
    this.layer(this.staticLayer.getContext("2d"), 0, 0);
    this.ctx.clearRect(0, 0, this.staticLayer.width, this.staticLayer.height);
    const r = rng(42);
    // far pine forest, two rows
    this.px(0, 146, W, 30, C.pine2);
    for (const [row, col, base, hMin, hMax, step] of [[0, C.pine, 150, 26, 52, 8], [1, C.pine2, 160, 18, 38, 11]]) {
      for (let x = -6 + row * 4; x < W + 10; x += step + Math.floor(r() * 5)) {
        const h = hMin + Math.floor(r() * (hMax - hMin));
        const top = base - h;
        this.ctx.fillStyle = col;
        for (let Y = this.dy(top); Y < this.dy(base); Y++) {
          const y = Y / this.R - top;
          const hw = (y + 2) / 2.6 + ((y % 6) > 4.6 ? 1.2 : 0);
          const X0 = this.dx(x + 0.5 - hw);
          this.ctx.fillRect(X0, Y, this.dx(x + 0.5 + hw) - X0, 1);
        }
        this.px(x - 1, base, 3, 8, col);
      }
    }
    // left rocks
    for (const [x, y, rx, ry] of [[16, 168, 14, 9], [40, 166, 12, 11], [62, 170, 10, 7], [88, 172, 8, 5]]) {
      this.ellipse(x, y, rx + 1, ry + 1, C.ol); this.shade(x, y, rx, ry, [C.stoneHi, C.stone[0], C.stone[3]]);
    }
    // castle wall (stepped, broken) and tower
    const prof = [146, 146, 140, 140, 134, 134, 128, 128, 124, 124, 120, 120, 118, 118];
    this.bricks(140, 236, (x) => prof[Math.floor((x - 140) / 7)] ?? 118, 176, r);
    this.bricks(236, 304, (x) => 22 + ((Math.floor((x - 236) / 6) % 2) ? 0 : -5) + (x > 290 ? 10 : 0), 176, r);
    // tower windows + door
    this.px(259, 48, 12, 22, C.ol); this.px(260, 46, 10, 2, C.ol); this.px(261, 44, 8, 2, C.ol);
    this.px(260, 49, 10, 20, "#1A120E"); this.px(261, 47, 8, 2, "#1A120E");
    this.px(248, 138, 18, 38, C.ol); this.px(249, 136, 16, 2, C.ol); this.px(251, 134, 12, 2, C.ol);
    this.px(250, 139, 14, 37, "#17110E"); this.px(251, 137, 12, 2, "#17110E");
    // ivy on the wall
    for (const [vx, vy, len] of [[156, 150, 24], [204, 132, 40], [226, 124, 48]]) {
      let x = vx, y = vy;
      for (let i = 0; i < len; i++) {
        x += Math.sin(i * 0.5 + vx) * 0.6; y += 0.9;
        this.px(x, y, 0.5, 0.9, "#2A4A22");
        if (i % 3 === 0) for (const side of [-1, 1]) this.ellipse(x + side * 1.6, y + r(), 0.9, 0.7, r() < 0.5 ? C.leaf[1] : C.leaf[3]);
      }
    }
    // trees framing the sky
    this.tree(30, 14, -1, r); this.tree(326, 18, 1, r);
    // ground
    {
      const ctx = this.ctx, R = this.R, CW = this.staticLayer.width, CH = this.staticLayer.height;
      for (let X = 0; X < CW; X++) {
        const x = X / R, gy = 172 + Math.sin(x * 0.025) * 2;
        const Y = Math.round(gy * R);
        ctx.fillStyle = C.grass; ctx.fillRect(X, Y, 1, CH - Y);
        if (r() < 0.55) { const bh = Math.round((1 + r() * 3) * R); ctx.fillStyle = r() < 0.5 ? C.grass3 : C.grass; ctx.fillRect(X, Y - bh + Math.round(R), 1, bh); }
      }
      const n = Math.round(2600 * R * R);
      const Y0 = Math.round(174 * R);
      for (let i = 0; i < n; i++) {
        const X = Math.floor(r() * CW), Y = Y0 + Math.floor(r() * (CH - Y0));
        const k = r();
        ctx.fillStyle = k < 0.45 ? C.grass2 : k < 0.75 ? C.grass3 : C.grass4;
        ctx.fillRect(X, Y, 1, k < 0.3 ? Math.round(R * 1.5) : 1);
      }
    }
    // flowers
    const fc = ["#F2A33A", "#E8E2D0", "#F26B5B", "#FFD36B"];
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(r() * W), y = 178 + Math.floor(r() * 36);
      if (Math.abs(x - FX) < 18 && y < 206) continue;
      const c = fc[i % fc.length];
      this.px(x, y + 1.6, 0.4, 1.4, C.grass4);
      this.px(x - 0.6, y + 0.6, 0.6, 0.6, c); this.px(x + 0.6, y + 0.6, 0.6, 0.6, c); this.px(x, y, 0.6, 0.6, c); this.px(x, y + 1.2, 0.6, 0.6, c); this.px(x, y + 0.6, 0.6, 0.6, "#FFE9A0");
    }
    // trodden earth around the fire
    for (let y = -6; y <= 6; y++) for (let x = -24; x <= 24; x++) {
      if ((x / 24) ** 2 + (y / 6) ** 2 < 1 - Math.random() * 0.35) this.px(FX + x, FY + y, 1, 1, Math.random() < 0.5 ? "#5E4A32" : "#6B5438");
    }
    // stones around the fire
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const x = FX + Math.cos(a) * 12, y = FY - 1 + Math.sin(a) * 3.5;
      const rr = Math.sin(a) > 0 ? 3 : 2;
      this.ellipse(x, y, rr + 1, rr, C.ol); this.shade(Math.round(x), Math.round(y), rr, rr - 1 || 1, [C.stoneHi, C.stone[1], C.stone[3]]);
    }
    // logs
    this.line(FX - 9, FY - 1, FX + 8, FY - 5, C.ol, 4); this.line(FX - 8, FY - 5, FX + 9, FY - 1, C.ol, 4);
    this.line(FX - 9, FY - 1, FX + 8, FY - 5, C.log, 2); this.line(FX - 8, FY - 5, FX + 9, FY - 1, C.log2, 2);
    this.px(FX - 10, FY - 2, 2, 2, C.logEnd); this.px(FX + 9, FY - 2, 2, 2, C.logEnd);
    // flat stone for the hourglass
    this.ellipse(269, 197, 8, 3, C.ol); this.shade(269, 196, 7, 2, [C.stoneHi, C.stone[0], C.stone[3]]);
    // foreground bushes
    for (const [x, y, rr] of [[8, 214, 22], [40, 220, 16], [372, 212, 24], [344, 222, 14]]) this.ellipse(x, y, rr, Math.round(rr * 0.7), "#16261C");
  }

  bricks(x0, x1, topAt, bottom, r) {
    const m = 0.45; // mortar thickness in world units
    for (let y = 0; y < bottom; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = x0 - off; x < x1; x += 12) {
        const c = C.stone[Math.floor(r() * 4)];
        for (let bx = Math.max(x, x0); bx < Math.min(x + 12, x1); bx++) {
          const top = Math.max(y, topAt(bx)), end = Math.min(y + 6, bottom);
          if (top >= end) continue;
          this.px(bx, top, 1, end - top, C.mortar);
          const left = bx === x ? m : 0, up = top === y ? m : 0;
          this.px(bx + left, top + up, 1 - left, end - top - up, c);
          if (bx === x + 11 || bx === x1 - 1) this.px(bx + 0.5, top + up, 0.5, end - top - up, "#5E5E6A");
          this.px(bx + left, end - 0.6, 1 - left, 0.6, "#62626E");
          if (top === topAt(bx)) { this.px(bx, top, 1, 0.6, C.stoneHi); this.px(bx, top - 0.6, 1, 0.6, C.ol); }
          else if (up) this.px(bx + left, top + up, 1 - left, 0.5, "#A8A8B2");
          if (r() < 0.06) this.px(bx + 0.3, top + 2 + r() * 2, 0.5, 0.5, "#5A5A66");
        }
      }
    }
    for (let y = 0; y < bottom; y++) { if (topAt(x0) <= y) this.px(x0 - 0.6, y, 0.6, 1, C.ol); if (topAt(x1 - 1) <= y) this.px(x1, y, 0.6, 1, C.ol); }
  }

  tree(x, w, side, r) {
    // trunk with bark
    for (let y = 0; y < 178; y++) {
      const flare = y > 160 ? Math.floor((y - 160) / 3) : 0;
      this.px(x - w / 2 - 1 - flare, y, w + 2 + flare * 2, 1, C.ol);
      this.px(x - w / 2 - flare, y, w + flare * 2, 1, C.trunk);
      this.px(x - w / 2 - flare, y, 3, 1, C.trunk3);
      this.px(x + w / 2 - 3 + flare, y, 3, 1, C.trunk2);
      if (y % 9 < 4) this.px(x - 2 + ((y * 7) % 5), y, 1, 1, C.trunk2);
    }
    // branch reaching over the scene
    const bx = x + side * -1 * 0, dir = -side;
    this.line(bx, 40, bx + dir * 70, 14, C.ol, 6); this.line(bx, 40, bx + dir * 70, 14, C.trunk, 4);
    this.line(bx + dir * 40, 26, bx + dir * 58, 40, C.trunk2, 2);
    // canopy blobs
    const blobs = [[x, 6, 30], [x + dir * 36, 4, 24], [x + dir * 70, 10, 18], [x + dir * 56, 40, 11], [x - dir * 26, 26, 22], [x + dir * 10, 34, 16]];
    const R = this.R, ctx = this.ctx;
    const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (const [cx, cy, rr] of blobs) {
      for (let Y = this.dy(cy - rr); Y < this.dy(cy + rr); Y++) for (let X = this.dx(cx - rr); X < this.dx(cx + rr); X++) {
        const xx = X / R - cx, y = Y / R - cy;
        const d = (xx * xx + y * y) / (rr * rr);
        const clump = hash(Math.floor(X / (R * 2.2)), Math.floor(Y / (R * 2.2)));
        if (d > 1 - clump * 0.22) continue;
        const l = -(xx / rr) * 0.4 * dir - (y / rr) * 0.8 + (clump - 0.5) * 0.7 + (bayer(X, Y) - 0.5) * 0.2;
        ctx.fillStyle = l > 0.5 ? C.leaf[3] : l > 0 ? C.leaf[1] : l > -0.5 ? C.leaf[0] : C.leaf[2];
        ctx.fillRect(X, Y, 1, 1);
      }
    }
    void r;
  }

  // ------------------------------------------------------------ per frame
  draw(now) {
    const pal = this.pal, R = this.R;
    // 1. sky (rebuilt only when its colours change)
    const key = pal.top.map((v) => v | 0).join() + pal.bot.map((v) => v | 0).join();
    if (key !== this.skyKey) {
      this.skyKey = key;
      const sc = this.skyLayer.getContext("2d");
      const w = this.skyLayer.width, h = Math.ceil(180 * R);
      const img = sc.createImageData(w, h), d = img.data;
      const steps = 14, cols = Array.from({ length: steps + 1 }, (_, i) => mix(pal.top, pal.bot, i / steps));
      for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) {
        const c = cols[Math.min(steps, Math.floor((Y / R / 170) * steps + bayer(X, Y)))];
        const o = (Y * w + X) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
      sc.putImageData(img, 0, 0);
    }
    const ctx = this.main;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    ctx.drawImage(this.skyLayer, -Math.round(OX * R), -Math.round(OY * R));
    this.layer(ctx, OX, OY);
    this.drawSkyBits();
    // 2. world (scenery + characters), then darken it for the hour
    const w = this.wctx;
    this.layer(w, 0, 0);
    w.globalCompositeOperation = "source-over"; w.globalAlpha = 1;
    w.clearRect(0, 0, this.world.width, this.world.height);
    w.drawImage(this.staticLayer, 0, 0);
    this.drawSapling();
    this.drawHourglass();
    if (!this.drawWolfArt(now)) this.drawWolf(now);
    if (!this.drawKnightArt(now)) this.drawKnight(now);
    if (pal.dark > 0.01) {
      w.globalCompositeOperation = "source-atop";
      w.fillStyle = `rgba(6,9,34,${pal.dark})`;
      w.fillRect(0, 0, this.world.width, this.world.height);
      w.globalCompositeOperation = "source-over";
    }
    ctx.drawImage(this.world, -Math.round(OX * R), -Math.round(OY * R));
    // 3. lights on top
    this.layer(ctx, OX, OY);
    this.drawFire();
    this.drawLights();
    this.drawParticles();
    if (this.rain) this.drawRain();
  }

  drawSkyBits() {
    const ctx = this.ctx, pal = this.pal;
    if (pal.stars > 0.05) for (const s of this.stars) {
      const tw = this.reduced ? 1 : 0.45 + 0.55 * Math.sin(this.t * 1.4 + s.p);
      ctx.globalAlpha = pal.stars * tw;
      this.px(s.x, s.y, s.z, s.z, "#FFF6D8");
      if (s.b && tw > 0.8) { this.px(s.x - 1, s.y + 0.25, 2.5, 0.5, "#FFF6D8"); this.px(s.x + 0.25, s.y - 1, 0.5, 2.5, "#FFF6D8"); }
    }
    ctx.globalAlpha = 1;
    const h = this.hour;
    const isDay = h >= 6 && h < 19.5;
    const f = isDay ? (h - 6) / 13.5 : ((h + 24 - 19.5) % 24) / 10.5;
    const bx = 70 + f * 244, by = 110 - Math.sin(f * Math.PI) * 86;
    if (isDay) {
      ctx.globalAlpha = 0.3; this.ellipse(bx, by, 12, 12, "#FFF3C4"); ctx.globalAlpha = 1;
      this.ellipse(bx, by, 8, 8, h < 8 || h > 17 ? "#FFB86B" : "#FFF1A8");
    } else {
      ctx.globalAlpha = 0.22; this.ellipse(bx, by, 11, 11, "#E8E6FF"); ctx.globalAlpha = 1;
      this.ellipse(bx, by, 7, 7, "#F4F1E0");
      this.ellipse(bx - 2, by - 2, 1.5, 1.5, "#DDD8C4"); this.ellipse(bx + 2, by + 2, 2, 1.5, "#DDD8C4"); this.ellipse(bx + 3, by - 3, 0.8, 0.8, "#DDD8C4");
    }
    ctx.globalAlpha = pal.cloud * 0.85;
    const col = rgb(mix([255, 255, 255], pal.bot, 0.3));
    for (const c of this.clouds) {
      const cx = Math.round(c.x), cy = c.y;
      this.ellipse(cx + c.w * 0.3, cy + 3, c.w * 0.3, 3, col); this.ellipse(cx + c.w * 0.6, cy + 2, c.w * 0.28, 4, col); this.ellipse(cx + c.w * 0.45, cy, c.w * 0.18, 4, col); this.px(cx + 2, cy + 3, c.w - 4, 3.5, col);
    }
    ctx.globalAlpha = 1;
  }

  drawFire() {
    if (this.pal.fire <= 0.02) return;
    const ctx = this.ctx, f = this.pal.fire, R = this.R;
    this.ellipse(FX, FY - 2.5, 8, 1.5, "#C2410C"); this.ellipse(FX, FY - 3, 6, 1, "#F97316");
    const H0 = 18 * (0.55 + 0.45 * f);
    const t = this.reduced ? 0 : this.t;
    const base = this.dy(FY - 3);
    for (let X = this.dx(FX - 7.5); X < this.dx(FX + 8.5); X++) {
      const x = (X + 0.5) / R + this.ox - (FX + 0.5);
      const n = Math.sin(t * 9 + x * 1.7) * 0.5 + Math.sin(t * 13.3 + x * 0.9) * 0.5;
      const tongue = Math.max(0, Math.sin(x * 2.1 + t * 6)) * 0.25;
      const hh = Math.max(0.5, H0 * (1 - (x / 8) ** 2) * (0.7 + 0.25 * n + tongue)) * R;
      let run = 0, last = null;
      const k1 = Math.round(hh);
      for (let k = 0; k <= k1; k++) {
        const d = k === k1 ? 2 : Math.max(Math.abs(x) / 8, k / hh);
        const c = d < 0.3 ? "#FFF8D6" : d < 0.55 ? "#FFD04A" : d < 0.8 ? "#FF8F22" : d <= 1 ? "#E2481A" : null;
        if (c !== last) { if (last) { ctx.fillStyle = last; ctx.fillRect(X, base - k, 1, k - run); } last = c; run = k; }
      }
    }
  }

  drawLights() {
    const ctx = this.ctx, pal = this.pal;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const fl = this.reduced ? 1 : 0.9 + Math.sin(this.t * 11) * 0.05 + Math.sin(this.t * 4.3) * 0.05;
    const f = pal.fire * (0.35 + pal.dark * 1.15);
    ctx.setTransform(this.R, 0, 0, this.R, -OX * this.R, -OY * this.R);
    let g = ctx.createRadialGradient(FX, FY - 10, 2, FX, FY - 6, 120);
    g.addColorStop(0, `rgba(255,170,70,${0.55 * f * fl})`);
    g.addColorStop(0.35, `rgba(255,120,40,${0.2 * f * fl})`);
    g.addColorStop(1, "rgba(255,100,40,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 60, W, H - 60);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // tower window
    if (pal.dark > 0.2) {
      const a = Math.min(1, (pal.dark - 0.2) * 3);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = a;
      this.px(260, 49, 10, 20, "#FF9A3C"); this.px(261, 47, 8, 2, "#FF9A3C");
      this.px(264, 47, 2, 22, "#7A3A14"); this.px(260, 57, 10, 2, "#7A3A14");
      this.px(261, 50, 2, 6, "#FFD08A");
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
      ctx.setTransform(this.R, 0, 0, this.R, -OX * this.R, -OY * this.R);
      g = ctx.createRadialGradient(265, 58, 2, 265, 58, 30);
      g.addColorStop(0, `rgba(255,160,70,${0.35 * a})`); g.addColorStop(1, "rgba(255,160,70,0)");
      ctx.fillStyle = g; ctx.fillRect(230, 25, 70, 70);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // fireflies
    if (pal.fly > 0.05 && !this.reduced) {
      for (const fz of this.flies) {
        const x = fz.x + Math.sin(this.t * fz.s + fz.p) * 14, y = fz.y + Math.sin(this.t * fz.s * 1.7 + fz.p * 2) * 6;
        const on = Math.max(0, Math.sin(this.t * 1.3 + fz.p * 3));
        ctx.globalAlpha = on * pal.fly;
        ctx.globalAlpha = on * pal.fly * 0.3;
        this.ellipse(x - 0.5, y - 0.5, 1.6, 1.6, "#B8F060");
        ctx.globalAlpha = on * pal.fly;
        this.px(x, y, 0.7, 0.7, "#F2FFC0");
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  drawRain() {
    const ctx = this.ctx;
    ctx.globalAlpha = 0.4;
    for (const r of this.drops) this.line(r.x, r.y, r.x - 1, r.y + 4, "#AFC6F0", 0.4);
    ctx.globalAlpha = 0.12; this.px(0, 0, W, H, "#3A4A7A");
    ctx.globalAlpha = 1;
  }

  drawParticles() {
    const ctx = this.ctx;
    for (const p of this.parts) {
      const a = Math.max(0, 1 - p.age / p.life);
      if (p.kind === "ember") { ctx.globalAlpha = a; this.px(p.x, p.y, 0.6, 0.6, Math.random() < 0.15 ? "#FFF1A8" : p.c); continue; }
      if (p.kind === "smoke") { ctx.globalAlpha = a * 0.25; this.px(p.x, p.y, 2 + Math.floor(p.age), 2, p.c); continue; }
      ctx.globalAlpha = a;
      if (GLYPH[p.kind]) this.glyph(p.kind, p.x, p.y, p.c);
      else this.px(p.x, p.y, 2, 2, p.c);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ props
  drawHourglass() {
    const hx = 265, hy = 180;
    this.px(hx - 1, hy - 1, 10, 3, C.ol); this.px(hx - 1, hy + 14, 10, 3, C.ol);
    this.px(hx, hy, 8, 2, C.log); this.px(hx, hy + 14, 8, 2, C.log);
    this.px(hx + 1, hy + 2, 1, 12, C.log2); this.px(hx + 6, hy + 2, 1, 12, C.log2);
    this.ctx.globalAlpha = 0.35; this.px(hx + 2, hy + 2, 4, 12, "#CFE8FF"); this.ctx.globalAlpha = 1;
    const top = Math.round((1 - this.progress) * 5), bot = Math.round(this.progress * 5);
    for (let i = 0; i < top; i++) this.px(hx + 2 + (i > 2 ? 1 : 0), hy + 7 - i, i > 2 ? 2 : 4, 1, "#FFB454");
    for (let i = 0; i < bot; i++) this.px(hx + 2 + (i > 2 ? 1 : 0), hy + 13 - i, i > 2 ? 2 : 4, 1, "#FFB454");
    if (this.running && !this.reduced && Math.sin(this.t * 10) > -0.4) this.px(hx + 3, hy + 8, 1, 4, "#FFD089");
  }

  drawSapling() {
    const x0 = 284, base = GY;
    const sway = this.reduced ? 0 : Math.round(Math.sin(this.t * 1.1) * 0.6);
    this.px(x0 - 3, base - 1, 8, 2, "#4A3524");
    const stem = [1, 4, 8, 12, 16][this.stage] || 1;
    this.px(x0 + sway, base - stem, 2, stem, C.leafG2);
    const leaves = [[], [[3, 3]], [[3, 4], [6, 5]], [[3, 4], [7, 5], [10, 4]], [[3, 4], [7, 6], [11, 5], [14, 4]]][this.stage] || [];
    leaves.forEach(([h, w], i) => {
      const side = i % 2 ? 1 : -1, yy = base - h;
      const lx = side < 0 ? x0 - w + sway : x0 + 2 + sway;
      this.px(lx, yy, w, 2, C.leafG); this.px(lx, yy + 1, w, 1, C.leafG2);
    });
    if (this.stage >= 4) {
      const fy = base - stem - 3, fx = x0 + 1 + sway;
      this.px(fx - 2, fy, 5, 3, C.flower); this.px(fx - 1, fy - 1, 3, 5, C.flower); this.px(fx, fy + 1, 1, 1, C.gold);
    }
  }

  // ------------------------------------------------------------ wolf
  // ------------------------------------------------------------ hand-made art (if provided)
  blit(img, cx, bottom, w, h, flip = false, filter = "none") {
    const ctx = this.ctx, X = this.dx(cx - w / 2), Y = this.dy(bottom - h);
    const DW = Math.round(w * this.R), DH = Math.round(h * this.R);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.filter = filter;
    if (flip) { ctx.translate(X + DW, Y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, DW, DH); }
    else ctx.drawImage(img, X, Y, DW, DH);
    ctx.restore();
  }
  drawKnightArt(now) {
    const st = this.state();
    const pick = { focus: "knightRead", rest: "knightWarm", sleep: "knightSleep", celebrate: "knightCheer" }[st];
    const img = (pick && this.art[pick]) || this.art.knight;
    if (!img) return false;
    const breathe = this.reduced ? 0 : Math.sin(this.t * 1.5) * 0.35;
    const h = KNIGHT_H + breathe, w = (img.width / img.height) * KNIGHT_H;
    const day = 1 - Math.min(1, this.pal.dark / 0.56);
    this.blit(img, KNIGHT_CX, GY + 2 - Math.round(this.hop), w, h, false, `brightness(${(1.12 + 0.3 * day).toFixed(2)}) saturate(0.92)`);
    if (st === "celebrate" && !this.reduced) for (let i = 0; i < 2; i++) if (Math.sin(this.t * 12 + i * 2) > 0.5) this.glyph("spark", KX - 10 + i * 22, GY - KNIGHT_H - 2 + i * 6, "#FFF6D8");
    return true;
  }
  drawWolfArt(now) {
    const awake = now < this.wolfAwakeUntil || this.state() === "celebrate";
    const img = (awake && this.art.wolfAwake) || this.art.wolf;
    if (!img) return false;
    const breathe = this.reduced ? 0 : (Math.sin(this.t * 1.6) + 1) * 0.25;
    const w = WOLF_W, h = (img.height / img.width) * WOLF_W + breathe;
    this.blit(img, WOLF_CX, GY + 1, w, h, false, "brightness(0.9) contrast(1.05) saturate(0.9)");
    return true;
  }

  drawWolf(now) {
    const awake = now < this.wolfAwakeUntil || this.state() === "celebrate";
    const breathe = this.reduced ? 0 : Math.round((Math.sin(this.t * 1.6) + 1) / 2);
    const wag = this.reduced ? 0 : awake ? Math.sin(this.t * 14) * 2 : Math.sin(this.t * 0.7) * 0.6;
    const ear = !this.reduced && now - this.earAt < 250 ? 1 : 0;
    const nod = awake ? -1 : 0;
    const X = WX, hx = X + 17, hy = 168 + nod;
    // fire is on the right: light comes from the right
    const fur = ["#D6D3DA", "#A3A0AE", "#6E6B80"], furDk = ["#A3A0AE", "#7C798C", "#58556A"];
    const S = (cx, cy, rx, ry, cols) => this.shade(cx, cy, rx, ry, cols, -0.55, 0.75);
    // tail curling around the hips (outline + fill)
    const tail = [];
    for (let i = 0; i < 12; i++) tail.push([X - 22 + i * 1.6, 194 - Math.sin(i / 3.5) * 3 + (i < 4 ? wag * (1 - i / 4) : 0), i < 8 ? 3 : 2]);
    // outlines
    for (const [x, y, rr] of tail) this.ellipse(Math.round(x), Math.round(y), rr + 1, rr + 1, C.ol);
    this.ellipse(X - 2, 187 - breathe, 20, 9, C.ol);
    this.ellipse(X - 14, 187, 10, 9, C.ol);
    this.ellipse(X + 12, 181, 8, 10, C.ol);
    this.ellipse(hx, hy, 8, 7, C.ol);
    this.px(hx + 4, hy - 1, 10, 7, C.ol);
    this.px(X + 8, 192, 20, 6, C.ol);
    // body + haunch
    S(X - 2, 187 - breathe, 19, 8, fur);
    for (let x = -12; x <= 10; x += 3) this.px(X + x, 180 - breathe + Math.round(Math.abs(x) / 6), 2, 1, "#5E5B70");
    S(X - 14, 187, 9, 8, furDk);
    this.px(X - 20, 194, 10, 2, "#D6D3DA");
    // tail
    for (const [x, y, rr] of tail) S(Math.round(x), Math.round(y), rr, rr, fur);
    this.px(Math.round(tail[11][0]) + 1, Math.round(tail[11][1]) - 1, 2, 2, "#ECEAEF");
    // front legs and paws reaching to the fire
    this.px(X + 9, 186, 4, 10, "#A3A0AE"); this.px(X + 14, 187, 4, 9, "#D6D3DA");
    this.px(X + 9, 194, 18, 3, "#D6D3DA"); this.px(X + 9, 196, 18, 1, "#8A8798");
    this.px(X + 19, 194, 1, 3, "#8A8798"); this.px(X + 26, 194, 1, 2, "#8A8798");
    // chest fluff
    S(X + 12, 181, 7, 9, fur);
    for (let i = 0; i < 4; i++) this.px(X + 15 + (i % 2), 178 + i * 3, 2, 1, "#ECEAEF");
    // ears (behind the head top)
    for (const [ex, tip] of [[hx - 5, 0], [hx, 1]]) {
      for (let i = 0; i < 8; i++) {
        const w = Math.max(1, 5 - Math.floor(i / 1.6));
        const lean = i > 4 ? ear * (tip ? 1 : 0) : 0;
        this.px(ex - 1 + lean, hy - 4 - i, w + 2, 1, C.ol);
        this.px(ex + lean, hy - 4 - i, w, 1, i < 3 ? "#A3A0AE" : "#C4C1CA");
        if (i > 1 && i < 6 && w > 2) this.px(ex + 1 + lean, hy - 4 - i, 1, 1, "#D9A0A8");
      }
    }
    // head
    S(hx, hy, 7, 6, fur);
    // snout (tapered, lighter underside)
    for (let i = 0; i < 9; i++) {
      const top = Math.round(i * 0.35);
      this.px(hx + 5 + i, hy - 1 + top, 1, 6 - top, i < 5 ? "#B8B5C2" : "#C9C6D0");
      this.px(hx + 5 + i, hy + 3, 1, 2, "#E6E3EA");
    }
    this.px(hx + 13, hy + 1, 2, 2, C.nose);
    this.px(hx + 8, hy + 4, 5, 1, "#6E6B80");
    // cheek ruff
    this.px(hx - 6, hy + 2, 4, 3, "#ECEAEF"); this.px(hx - 5, hy + 5, 3, 2, "#D6D3DA");
    // eye
    if (awake) { this.px(hx + 2, hy - 2, 3, 2, "#1A1620"); this.px(hx + 3, hy - 2, 1, 1, "#FFE7A0"); }
    else { this.px(hx + 2, hy - 1, 3, 1, "#3A374A"); this.px(hx + 4, hy - 2, 1, 1, "#3A374A"); }
    this.px(hx + 1, hy - 4, 4, 1, "#7C798C");
  }

  // ------------------------------------------------------------ knight (sitting cross-legged, facing the fire)
  drawKnight(now) {
    const st = this.state();
    const breathe = this.reduced ? 0 : Math.round((Math.sin(this.t * 1.5) + 1) / 2);
    const hop = Math.round(-this.hop);
    const by = hop;               // whole body offset
    let headDY = -breathe;
    if (st === "focus") headDY += 2;
    if (st === "sad") headDY += 2;
    if (st === "sleep") headDY = 4;
    if (st === "happy" && !this.reduced) headDY -= Math.round(Math.abs(Math.sin(this.t * 9)) * 1);
    const hx = KX - 1, hy = 158 + headDY + by;
    const cape = this.acc === "cape" ? [C.royal, C.royal2] : [C.cape, C.cape2];

    // cape behind (spreads backwards, away from the fire)
    for (let y = 165; y <= GY; y++) {
      const l = KX - 10 + Math.floor((y - 165) * 0.12), r = KX + 9 + Math.floor((y - 165) * 0.42);
      this.px(l - 1, y + by, r - l + 2, 1, C.capeOl);
      this.px(l, y + by, r - l, 1, cape[0]);
      for (let fx = l + 4; fx < r; fx += 5) this.px(fx + ((y >> 3) & 1), y + by, 1, 1, cape[1]);
      this.px(r - 3, y + by, 3, 1, cape[1]);
    }
    if (this.acc === "cape") this.px(KX - 6, GY - 1 + by, 28, 2, C.gold);
    // crossed legs
    this.ellipse(KX - 2, 192 + by, 15, 6, C.ol);
    this.shade(KX - 2, 192 + by, 14, 5, [C.steelHi, C.steel, C.steelDk]);
    this.ellipse(KX - 14, 191 + by, 3, 3, C.ol); this.shade(KX - 14, 191 + by, 2, 2, [C.steelHi, C.steelHi, C.steel]);
    this.ellipse(KX + 10, 191 + by, 3, 3, C.ol); this.shade(KX + 10, 191 + by, 2, 2, [C.steelHi, C.steel, C.steelDk]);
    this.px(KX - 7, 194 + by, 9, 3, C.steelDk); this.px(KX - 6, 196 + by, 7, 1, C.ol);
    // torso (rounded breastplate)
    this.ellipse(KX, 176 + by, 9, 10, C.ol);
    this.shade(KX, 176 + by, 8, 9, [C.steelHi, C.steel, C.steelDk], 0.55, 0.6);
    this.px(KX - 4, 171 + by, 2, 6, C.steelHi);
    this.line(KX - 6, 174 + by, KX + 6, 174 + by, C.steelDk, 1);
    this.px(KX - 8, 182 + by, 17, 2, C.belt); this.px(KX - 1, 182 + by, 3, 2, C.gold);
    // gorget
    this.px(KX - 5, 165 + by, 10, 4, C.ol); this.px(KX - 4, 166 + by, 8, 2, C.steelDk);
    if (this.acc === "scarf") {
      this.px(KX - 6, 164 + by, 13, 4, C.scarf); this.px(KX - 6, 166 + by, 13, 2, C.scarf2);
      this.px(KX + 3, 168 + by, 3, 7 + (this.reduced ? 0 : Math.round(Math.sin(this.t * 3))), C.scarf);
    }
    // arms
    const arm = (sx, sy, ex, ey, hx2, hy2) => {
      this.line(sx, sy, ex, ey, C.ol, 4); this.line(ex, ey, hx2, hy2, C.ol, 4);
      this.line(sx, sy, ex, ey, C.steel, 2); this.line(ex, ey, hx2, hy2, C.steel, 2);
      this.px(hx2 - 1, hy2 - 1, 3, 3, C.steelDk);
    };
    const L = [KX - 9, 171 + by], R = [KX + 8, 171 + by];
    if (st === "rest") {                       // warming hands at the fire
      arm(L[0], L[1], KX - 15, 177 + by, KX - 23, 179 + by);
      arm(R[0], R[1], KX - 5, 178 + by, KX - 19, 177 + by);
    } else if (st === "celebrate") {           // sword raised
      arm(L[0], L[1], KX - 13, 179 + by, KX - 4, 185 + by);
      arm(R[0], R[1], KX + 13, 162 + by, KX + 12, 152 + by);
      this.px(KX + 9, 150 + by, 7, 2, C.gold);
      this.px(KX + 11, 124 + by, 3, 26, "#E4E9F2"); this.px(KX + 13, 124 + by, 1, 26, "#A9B3C8"); this.px(KX + 12, 122 + by, 1, 2, "#FFFFFF");
      if (!this.reduced && Math.sin(this.t * 12) > 0.3) this.glyph("spark", KX + 15, 125 + by, "#FFF6D8");
    } else {                                   // hands in the lap (holding a book when focusing)
      arm(L[0], L[1], KX - 13, 179 + by, KX - 5, 185 + by);
      arm(R[0], R[1], KX + 12, 179 + by, KX + 3, 185 + by);
      if (st === "focus") {
        this.px(KX - 9, 182 + by, 15, 5, C.ol);
        this.px(KX - 8, 182 + by, 6, 4, C.page); this.px(KX - 1, 182 + by, 6, 4, C.page2); this.px(KX - 2, 182 + by, 1, 5, C.ink);
        for (let i = 0; i < 2; i++) { this.px(KX - 7, 183 + i * 2 + by, 4, 1, "rgba(42,33,64,.35)"); this.px(KX, 183 + i * 2 + by, 4, 1, "rgba(42,33,64,.35)"); }
        if (!this.reduced && (this.t % 18) < 0.5) this.px(KX - 2, 179 + by, 6, 4, C.page);
      }
    }
    // helmet
    if (this.acc === "plume") {
      const sw = this.reduced ? 0 : Math.round(Math.sin(this.t * 2.2));
      for (let i = 0; i < 9; i++) this.px(hx + 1 + i + (i > 4 ? sw : 0), hy - 9 - Math.round(Math.sin(i / 3) * 4), 3, 3, i % 2 ? C.plume : C.plume2);
    }
    this.ellipse(hx, hy, 8, 9, C.ol);
    this.shade(hx, hy, 7, 8, [C.steelHi, C.steel, C.steelDk], 0.3, 0.8);
    this.px(hx - 1, hy - 8, 2, 6, C.steelHi);
    // visor turned toward the fire (left)
    this.px(hx - 7, hy - 1, 10, 3, C.visor);
    this.px(hx - 4, hy + 2, 2, 4, C.visor);
    for (let i = 0; i < 2; i++) this.px(hx + 2 + i * 2, hy + 4, 1, 1, C.visor);
    // eyes
    const blink = now - this.blinkAt < 150;
    const lx = st === "rest" || st === "focus" ? -1 : this.look;
    if (st === "sleep" || blink) { this.px(hx - 6, hy + 1, 2, 1, C.eye); this.px(hx - 2, hy + 1, 2, 1, C.eye); }
    else if (st === "happy" || st === "celebrate") {
      for (const ex of [hx - 6, hx - 2]) { this.px(ex, hy + 1, 1, 1, C.eye); this.px(ex + 1, hy, 1, 1, C.eye); }
    } else {
      const ly = st === "focus" ? 1 : 0;
      this.px(hx - 6 + lx + 1, hy + ly, 2, 2 - ly, C.eye); this.px(hx - 2 + lx + 1, hy + ly, 2, 2 - ly, C.eye);
    }
    if (st === "sad") this.px(hx + 6, hy - 5, 2, 3, "#8FC1E8");
    if (this.acc === "headphones") {
      this.line(hx - 8, hy - 1, hx - 6, hy - 7, C.phones2, 2); this.line(hx - 6, hy - 7, hx, hy - 10, C.phones2, 2);
      this.line(hx, hy - 10, hx + 6, hy - 7, C.phones2, 2); this.line(hx + 6, hy - 7, hx + 8, hy - 1, C.phones2, 2);
      this.px(hx + 5, hy - 3, 5, 7, C.ol); this.px(hx + 6, hy - 2, 3, 5, C.phones);
    }
    if (this.acc === "crown") {
      this.px(hx - 5, hy - 10, 10, 3, C.crown);
      for (const dx of [-5, -1, 3]) this.px(hx + dx, hy - 12, 2, 2, C.crown);
      this.px(hx - 1, hy - 9, 2, 1, "#D9474A");
    }
  }

  placeBubble(force) {
    const b = this.bubble;
    if (!b || (!force && !b.classList.contains("show"))) return;
    b.style.left = this.left + ((this.art.knight ? KNIGHT_CX + 6 : KX + 10) - OX) * this.s + "px";
    b.style.top = this.top + (148 - OY + Math.round(-this.hop)) * this.s + "px";
  }
}
