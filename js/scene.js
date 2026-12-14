// Procedural nature scene that follows the real time of day. No image assets.
const PALETTES = {
  night: { sky: ["#070B1A", "#16233F", "#2A3A5A"], far: "#1A2A40", mid: "#132B33", near: "#0F2620", grass: "#1F4A33", tree: "#0C1F1A", glow: "#9FB8FF", mist: "rgba(120,150,200,0.10)", star: 1, sunColor: "#F4F1E6" },
  dawn:  { sky: ["#2C3570", "#B97AA0", "#F8B98A"], far: "#5B5E86", mid: "#4D6A5C", near: "#3E5E3F", grass: "#6E9A4E", tree: "#2E4A36", glow: "#FFD2A6", mist: "rgba(255,210,190,0.16)", star: 0.25, sunColor: "#FFE0B0" },
  day:   { sky: ["#3E8FCB", "#7DBCE3", "#D6EEF5"], far: "#8DB5B8", mid: "#6EA65A", near: "#4E8F42", grass: "#86C35A", tree: "#2F6B3A", glow: "#FFF6D8", mist: "rgba(255,255,255,0.18)", star: 0, sunColor: "#FFF4C9" },
  dusk:  { sky: ["#241E4E", "#8A4C7A", "#F38C5A"], far: "#5C4466", mid: "#4A4B4E", near: "#2F4231", grass: "#5B7A3E", tree: "#1F2E24", glow: "#FFB27A", mist: "rgba(255,170,140,0.14)", star: 0.35, sunColor: "#FFC08A" },
};

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixHex = (a, b, k) => {
  if (a.startsWith("rgba")) return k < 0.5 ? a : b;
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(",")})`;
};
function mixPal(p, q, k) {
  const out = {};
  for (const key of Object.keys(p)) {
    if (Array.isArray(p[key])) out[key] = p[key].map((c, i) => mixHex(c, q[key][i], k));
    else if (typeof p[key] === "number") out[key] = p[key] + (q[key] - p[key]) * k;
    else out[key] = mixHex(p[key], q[key], k);
  }
  return out;
}

// keyframes in hours
const KEYS = [[0, "night"], [5.5, "night"], [7, "dawn"], [9, "day"], [17, "day"], [19, "dusk"], [20.5, "night"], [24, "night"]];
function paletteAt(hour) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [h1, a] = KEYS[i], [h2, b] = KEYS[i + 1];
    if (hour >= h1 && hour <= h2) {
      const k = h2 === h1 ? 0 : (hour - h1) / (h2 - h1);
      const e = k * k * (3 - 2 * k);
      return mixPal(PALETTES[a], PALETTES[b], e);
    }
  }
  return PALETTES.night;
}

const withAlpha = (c, a) => {
  const v = c.startsWith("#") ? hex(c) : c.match(/\d+/g).slice(0, 3).map(Number);
  return `rgba(${v.join(",")},${a})`;
};

function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export class Scene {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext("2d");
    this.mode = "auto";
    this.reduced = false;
    this.px = 0; this.py = 0; this.tpx = 0; this.tpy = 0;
    this.t = 0; this.last = performance.now();
    this.layers = null; this.layersHour = -1;
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("pointermove", (e) => {
      this.tpx = e.clientX / innerWidth - 0.5;
      this.tpy = e.clientY / innerHeight - 0.5;
    }, { passive: true });
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setMode(m) { this.mode = m; this.layersHour = -1; }
  setReducedMotion(b) { this.reduced = !!b; }

  hour() {
    const fixed = { dawn: 7.4, day: 13, dusk: 19.4, night: 23 }[this.mode];
    if (fixed !== undefined) return fixed;
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.dpr = dpr;
    this.w = innerWidth; this.h = innerHeight;
    this.c.width = Math.round(this.w * dpr); this.c.height = Math.round(this.h * dpr);
    this.c.style.width = this.w + "px"; this.c.style.height = this.h + "px";
    const r = rand(7);
    this.stars = Array.from({ length: 140 }, () => ({ x: r(), y: r() * 0.6, s: r() * 1.4 + 0.3, tw: r() * 6 }));
    this.clouds = Array.from({ length: 6 }, (_, i) => ({ x: r() * 1.4 - 0.2, y: 0.08 + r() * 0.28, s: 0.6 + r() * 0.9, v: 0.004 + r() * 0.006, seed: i * 31 + 5 }));
    const gr = rand(11);
    const n = Math.round(this.w / 5);
    this.blades = Array.from({ length: n }, (_, i) => ({ x: (i / n) * this.w + gr() * 6, h: 14 + gr() * 26, ph: gr() * 6.28, lean: (gr() - 0.5) * 0.3, shade: gr() }));
    this.flies = Array.from({ length: 26 }, () => ({ x: r(), y: 0.62 + r() * 0.3, ph: r() * 6.28, sp: 0.3 + r() * 0.6 }));
    this.petals = Array.from({ length: 14 }, () => ({ x: r(), y: r(), sp: 0.02 + r() * 0.03, ph: r() * 6.28, rot: r() * 6.28 }));
    this.layersHour = -1;
  }

  ridge(ctx, w, h, baseY, amp, seed, smooth) {
    const r = rand(seed);
    const pts = [];
    const step = w / 8;
    for (let x = -step; x <= w + step * 2; x += step) pts.push([x, baseY - r() * amp]);
    ctx.beginPath();
    ctx.moveTo(-step, h);
    ctx.lineTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      if (smooth) ctx.quadraticCurveTo(x1, y1, mx, my); else ctx.lineTo(x2, y2);
    }
    ctx.lineTo(w + step * 2, h);
    ctx.closePath();
    return pts;
  }

  buildLayers(pal) {
    const W = Math.round(this.w * 1.08), H = this.h;
    const make = () => { const c = document.createElement("canvas"); c.width = W * this.dpr; c.height = H * this.dpr; const x = c.getContext("2d"); x.scale(this.dpr, this.dpr); return [c, x]; };
    const [far, fx] = make();
    fx.fillStyle = pal.far;
    this.ridge(fx, W, H, H * 0.58, H * 0.16, 3, true); fx.fill();
    const g = fx.createLinearGradient(0, H * 0.45, 0, H * 0.75);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, pal.mist);
    fx.fillStyle = g; fx.fillRect(0, 0, W, H);

    const [mid, mx] = make();
    mx.fillStyle = pal.mid;
    const ridge = this.ridge(mx, W, H, H * 0.7, H * 0.09, 19, true); mx.fill();
    const r = rand(42);
    mx.fillStyle = pal.tree;
    for (let i = 0; i < 34; i++) {
      const x = r() * W;
      const seg = ridge.findIndex((p) => p[0] > x);
      const a = ridge[Math.max(0, seg - 1)], b = ridge[Math.max(0, seg)];
      const y = a && b ? a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0] || 1)) + 8 : H * 0.7;
      const s = 0.6 + r() * 0.9;
      if (r() > 0.45) { // pine
        mx.beginPath(); mx.moveTo(x, y - 46 * s); mx.lineTo(x + 13 * s, y); mx.lineTo(x - 13 * s, y); mx.closePath(); mx.fill();
      } else { // round tree
        mx.beginPath(); mx.arc(x, y - 18 * s, 14 * s, 0, Math.PI * 2); mx.arc(x + 9 * s, y - 12 * s, 10 * s, 0, Math.PI * 2); mx.arc(x - 9 * s, y - 11 * s, 10 * s, 0, Math.PI * 2); mx.fill();
        mx.fillRect(x - 1.5 * s, y - 8 * s, 3 * s, 10 * s);
      }
    }
    const [near, nx] = make();
    nx.fillStyle = pal.near;
    this.ridge(nx, W, H, H * 0.84, H * 0.05, 77, true); nx.fill();
    const ng = nx.createLinearGradient(0, H * 0.8, 0, H);
    ng.addColorStop(0, "rgba(0,0,0,0)"); ng.addColorStop(1, "rgba(0,0,0,0.35)");
    nx.fillStyle = ng; nx.fillRect(0, H * 0.75, W, H * 0.25);
    this.layers = { far, mid, near, W };
  }

  cloud(ctx, x, y, s, seed, color) {
    const r = rand(seed);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const cx = x + (i - 2.5) * 26 * s + r() * 10 * s;
      const cy = y + (r() - 0.5) * 10 * s - (i > 1 && i < 4 ? 10 * s : 0);
      ctx.moveTo(cx + 26 * s, cy);
      ctx.arc(cx, cy, (18 + r() * 14) * s, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden) { requestAnimationFrame(this.loop); return; }
    const motion = this.reduced ? 0.15 : 1;
    this.t += dt * motion;
    const { ctx, w, h } = this;
    const hour = this.hour();
    const pal = paletteAt(hour);
    const hourBucket = Math.floor(hour * 6);
    if (hourBucket !== this.layersHour) { this.layersHour = hourBucket; this.buildLayers(pal); }
    this.px += (this.tpx - this.px) * Math.min(1, dt * 2);
    this.py += (this.tpy - this.py) * Math.min(1, dt * 2);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.8);
    sky.addColorStop(0, pal.sky[0]); sky.addColorStop(0.55, pal.sky[1]); sky.addColorStop(1, pal.sky[2]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

    // stars
    if (pal.star > 0.02) {
      for (const s of this.stars) {
        const a = pal.star * (0.55 + 0.45 * Math.sin(this.t * 1.5 + s.tw));
        ctx.fillStyle = `rgba(255,255,240,${a.toFixed(3)})`;
        ctx.fillRect(s.x * w, s.y * h, s.s, s.s);
      }
    }

    // sun or moon on an arc
    const isDay = hour >= 6 && hour < 19.5;
    const span = isDay ? (hour - 6) / 13.5 : ((hour < 6 ? hour + 24 : hour) - 19.5) / 10.5;
    const bx = w * (0.12 + 0.76 * span), by = h * (0.62 - Math.sin(Math.PI * span) * 0.48);
    const halo = ctx.createRadialGradient(bx, by, 0, bx, by, 160);
    halo.addColorStop(0, withAlpha(pal.glow, 0.66)); halo.addColorStop(1, withAlpha(pal.glow, 0));
    ctx.fillStyle = halo; ctx.fillRect(bx - 160, by - 160, 320, 320);
    ctx.fillStyle = pal.sunColor;
    ctx.beginPath(); ctx.arc(bx, by, isDay ? 30 : 22, 0, Math.PI * 2); ctx.fill();
    if (!isDay) { ctx.fillStyle = pal.sky[0]; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(bx + 9, by - 6, 19, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }

    // clouds
    for (const cl of this.clouds) {
      cl.x += cl.v * dt * motion * 0.4;
      if (cl.x > 1.25) cl.x = -0.25;
      const a = isDay ? 0.75 : 0.18;
      this.cloud(ctx, cl.x * w - this.px * 10, cl.y * h, cl.s, cl.seed, `rgba(255,255,255,${a})`);
    }

    // layered hills with parallax
    const L = this.layers, ox = (L.W - w) / 2;
    ctx.drawImage(L.far, -ox - this.px * 12, -this.py * 4, L.W, h);
    ctx.drawImage(L.mid, -ox - this.px * 24, -this.py * 7, L.W, h);

    // petals by day, fireflies at dusk/night
    if (isDay) {
      ctx.fillStyle = "rgba(255,214,228,0.8)";
      for (const p of this.petals) {
        p.y += p.sp * dt * motion; p.x += Math.sin(this.t + p.ph) * 0.0006 * motion + 0.0004 * motion;
        if (p.y > 1) { p.y = -0.05; p.x = Math.random(); }
        if (p.x > 1.05) p.x = -0.05;
        ctx.save(); ctx.translate(p.x * w, p.y * h); ctx.rotate(p.rot + this.t);
        ctx.beginPath(); ctx.ellipse(0, 0, 3.2, 1.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    } else {
      for (const f of this.flies) {
        const x = (f.x + Math.sin(this.t * f.sp + f.ph) * 0.02) * w;
        const y = (f.y + Math.cos(this.t * f.sp * 0.8 + f.ph) * 0.02) * h;
        const a = 0.35 + 0.65 * Math.max(0, Math.sin(this.t * 2 * f.sp + f.ph));
        const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
        g.addColorStop(0, `rgba(230,255,150,${a})`); g.addColorStop(1, "rgba(230,255,150,0)");
        ctx.fillStyle = g; ctx.fillRect(x - 9, y - 9, 18, 18);
      }
    }

    ctx.drawImage(L.near, -ox - this.px * 40, -this.py * 10, L.W, h);

    // swaying grass on the front hill
    const wind = (x) => Math.sin(this.t * 1.6 + x * 0.012) * 0.22 + Math.sin(this.t * 0.7 + x * 0.004) * 0.12;
    ctx.lineCap = "round";
    const baseY = h * 0.99;
    for (const b of this.blades) {
      const x = b.x - this.px * 40;
      const lean = b.lean + wind(b.x) * motion;
      ctx.strokeStyle = b.shade > 0.5 ? pal.grass : pal.near;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.quadraticCurveTo(x + lean * b.h * 0.4, baseY - b.h * 0.6, x + lean * b.h, baseY - b.h);
      ctx.stroke();
    }

    // soft vignette so the UI stays readable
    const v = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.25, w / 2, h * 0.5, Math.max(w, h) * 0.75);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);

    requestAnimationFrame(this.loop);
  }
}

export function partOfDay(hour) {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 23) return "evening";
  return "night";
}
