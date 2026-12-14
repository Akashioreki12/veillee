// Pip: a soft, living blob. Hand-rolled SVG + spring physics, no libraries.
const NS = "http://www.w3.org/2000/svg";
const R = 62;
const GROUND = 60;

const MOODS = {
  idle:      { open: 1,   arc: 0, mw: 14, mc: 5,   mo: 0, brow: 0,  blush: 0.35, wobble: 1,   bob: 1 },
  focus:     { open: 0.8, arc: 0, mw: 10, mc: 1.5, mo: 0, brow: 1,  blush: 0.2,  wobble: 0.7, bob: 0.55 },
  rest:      { open: 0.5, arc: 0, mw: 16, mc: 6,   mo: 0, brow: 0,  blush: 0.5,  wobble: 0.8, bob: 0.8 },
  happy:     { open: 1,   arc: 1, mw: 18, mc: 9,   mo: 1, brow: 0,  blush: 0.85, wobble: 2.2, bob: 1.2 },
  sad:       { open: 0.9, arc: 0, mw: 12, mc: -5,  mo: 0, brow: -1, blush: 0.1,  wobble: 0.5, bob: 0.3 },
  sleep:     { open: 0,   arc: 0, mw: 6,  mc: 0,   mo: 0.7, brow: 0, blush: 0.4, wobble: 0.5, bob: 0.5 },
};

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
};

function smoothClosed(pts) {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d + "Z";
}

const LEAF = "M0 0 C 6 -4 15 -4 20 0 C 15 5 6 5 0 0 Z";

export class Mascot {
  constructor(host, bubble) {
    this.host = host;
    this.bubble = bubble;
    this.base = "idle";
    this.temp = null; this.tempUntil = 0;
    this.p = { ...MOODS.idle };
    this.stage = 0; this.accessory = "none";
    this.reduced = false;
    this.t = 0; this.last = performance.now();
    this.y = 0; this.vy = 0; this.s = 0; this.sv = 0;
    this.look = { x: 0, y: 0 }; this.lookT = { x: 0, y: 0 };
    this.pointer = null; this.pointerSeen = 0;
    this.blinkAt = performance.now() + 2500; this.blinkUntil = 0;
    this.petEnergy = 0; this.lastPetSay = 0;
    this.sway = 0; this.swayV = 0;
    this.particles = [];
    this.nextHop = performance.now() + 15000;
    this.build();
    this.bind();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  build() {
    const svg = el("svg", { viewBox: "-115 -160 230 250", class: "pip-svg", role: "img", "aria-label": "Pip" });
    const defs = el("defs", {}, svg);
    const g1 = el("radialGradient", { id: "pipBody", cx: "38%", cy: "30%", r: "80%" }, defs);
    [["0", "#F4FFC2"], ["0.35", "#D4F77E"], ["0.75", "#9DD95E"], ["1", "#6DB84A"]].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, g1));
    const g2 = el("linearGradient", { id: "pipShade", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    el("stop", { offset: "0.45", "stop-color": "#2F6B22", "stop-opacity": "0" }, g2);
    el("stop", { offset: "1", "stop-color": "#2F6B22", "stop-opacity": "0.38" }, g2);
    const g3 = el("linearGradient", { id: "pipLeaf", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    el("stop", { offset: "0", "stop-color": "#4E9B35" }, g3);
    el("stop", { offset: "1", "stop-color": "#A8EC72" }, g3);
    const g4 = el("linearGradient", { id: "pipSteel", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    el("stop", { offset: "0", "stop-color": "#E7EDF3" }, g4);
    el("stop", { offset: "1", "stop-color": "#7E8A98" }, g4);
    const f = el("filter", { id: "pipGlow", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
    el("feGaussianBlur", { stdDeviation: "10" }, f);
    const f2 = el("filter", { id: "pipSoft", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
    el("feGaussianBlur", { stdDeviation: "2.2" }, f2);

    this.shadow = el("ellipse", { cx: 0, cy: GROUND + 14, rx: 52, ry: 9, fill: "#000", opacity: 0.32, filter: "url(#pipSoft)" }, svg);
    this.root = el("g", {}, svg);
    this.glow = el("path", { fill: "#B8F06A", opacity: 0.42, filter: "url(#pipGlow)" }, this.root);

    this.sproutG = el("g", {}, this.root);
    this.stem = el("path", { fill: "none", stroke: "#5E9E3A", "stroke-width": 4.5, "stroke-linecap": "round" }, this.sproutG);
    this.leaves = [0, 1].map(() => el("path", { d: LEAF, fill: "url(#pipLeaf)" }, this.sproutG));
    this.bud = el("ellipse", { rx: 5, ry: 7, fill: "#F7A6C1" }, this.sproutG);
    this.flower = el("g", {}, this.sproutG);
    for (let i = 0; i < 6; i++) el("ellipse", { cx: 0, cy: -8, rx: 5, ry: 8.5, fill: i % 2 ? "#FFD6E4" : "#FFC2D6", transform: `rotate(${i * 60})` }, this.flower);
    el("circle", { r: 5.2, fill: "#FFE27A" }, this.flower);

    this.body = el("path", { fill: "url(#pipBody)", stroke: "#F3FFD0", "stroke-opacity": 0.55, "stroke-width": 2 }, this.root);
    this.shade = el("path", { fill: "url(#pipShade)" }, this.root);
    this.hl = el("ellipse", { cx: -24, cy: -30, rx: 15, ry: 8, fill: "#fff", opacity: 0.55, transform: "rotate(-28 -24 -30)", filter: "url(#pipSoft)" }, this.root);

    this.accG = el("g", {}, this.root);
    this.face = el("g", {}, this.root);
    this.cheeks = [-31, 31].map((x) => el("ellipse", { cx: x, cy: 12, rx: 8, ry: 4.5, fill: "#FF8FA8" }, this.face));
    this.eyes = [-19, 19].map((x) => {
      const g = el("g", {}, this.face);
      const ball = el("ellipse", { cx: 0, cy: 0, rx: 6.5, ry: 9, fill: "#1D2A13" }, g);
      const arc = el("path", { d: "M-7 3 Q0 -7 7 3", fill: "none", stroke: "#1D2A13", "stroke-width": 4, "stroke-linecap": "round" }, g);
      const lid = el("path", { d: "M-7 0 L7 0", fill: "none", stroke: "#1D2A13", "stroke-width": 3.6, "stroke-linecap": "round" }, g);
      const shine = el("circle", { cx: 2.2, cy: -3.2, r: 2.4, fill: "#fff" }, g);
      const brow = el("path", { fill: "none", stroke: "#1D2A13", "stroke-width": 3.2, "stroke-linecap": "round" }, this.face);
      return { x, g, ball, arc, lid, shine, brow };
    });
    this.mouth = el("path", { fill: "none", stroke: "#1D2A13", "stroke-width": 3.6, "stroke-linecap": "round", "stroke-linejoin": "round" }, this.face);
    this.partG = el("g", {}, svg);
    this.svg = svg;
    this.host.appendChild(svg);
    this.drawAccessory();
  }

  bind() {
    window.addEventListener("pointermove", (e) => {
      const r = this.svg.getBoundingClientRect();
      const sx = 230 / r.width;
      const px = (e.clientX - r.left) * sx - 115, py = (e.clientY - r.top) * sx - 160;
      if (this.pointer) {
        const dx = px - this.pointer.x, dy = py - this.pointer.y;
        const over = Math.hypot(px, py + 5) < R + 6;
        if (over) this.petEnergy = Math.min(3, this.petEnergy + Math.hypot(dx, dy) / 120);
      }
      this.pointer = { x: px, y: py };
      this.pointerSeen = performance.now();
    }, { passive: true });
    this.svg.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.jump(1);
      this.burst(10, "leaf");
      this.feel("happy", 1400);
      this.onPoke?.();
    });
  }

  // ---------- public API ----------
  setBase(m) { this.base = MOODS[m] ? m : "idle"; }
  feel(m, ms = 1500) { this.temp = m; this.tempUntil = performance.now() + ms; }
  setStage(n) { this.stage = clamp(n | 0, 0, 4); }
  setAccessory(id) { this.accessory = id; this.drawAccessory(); }
  setReducedMotion(b) { this.reduced = !!b; }

  say(text, ms = 3400) {
    if (!this.bubble || !text) return;
    this.bubble.textContent = text;
    this.bubble.classList.add("show");
    clearTimeout(this._sayT);
    this._sayT = setTimeout(() => this.bubble.classList.remove("show"), ms);
  }

  jump(power = 1) {
    if (this.y < -2) return;
    this.sv -= 3.2 * power; // anticipation squash
    setTimeout(() => { this.vy = -430 * power; }, this.reduced ? 0 : 85);
  }

  celebrate() {
    this.feel("happy", 3200);
    this.jump(1.15);
    setTimeout(() => this.jump(0.8), 650);
    this.burst(26, "mix");
  }

  burst(n, kind) {
    if (this.reduced) n = Math.ceil(n / 3);
    const colors = ["#C6F36B", "#9DD95E", "#FFC2D6", "#FFE27A", "#7C83F2"];
    for (let i = 0; i < n; i++) {
      const leaf = kind === "leaf" || (kind === "mix" && i % 2 === 0);
      const node = leaf
        ? el("path", { d: LEAF, fill: i % 3 ? "#9DD95E" : "#C6F36B" }, this.partG)
        : el("circle", { r: 2 + Math.random() * 2.5, fill: colors[i % colors.length] }, this.partG);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = 160 + Math.random() * 220;
      this.particles.push({ node, x: (Math.random() - 0.5) * 30, y: -30 + this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: Math.random() * 360, vr: (Math.random() - 0.5) * 600, life: 1.3 + Math.random() * 0.6, age: 0, leaf });
    }
  }

  // ---------- drawing ----------
  drawAccessory() {
    const g = this.accG;
    while (g.firstChild) g.removeChild(g.firstChild);
    this.scarfTail = null;
    switch (this.accessory) {
      case "scarf": {
        el("path", { d: "M-58 14 Q0 38 58 14 L56 30 Q0 52 -56 30 Z", fill: "#F26B5B" }, g);
        for (let i = -3; i <= 3; i++) el("path", { d: `M${i * 15 - 3} ${24 + Math.abs(i) * -1.6} l6 0 l-2 12 l-6 0 Z`, fill: "#FFD1C9", opacity: 0.75 }, g);
        this.scarfTail = el("path", { d: "M0 0 l14 0 l3 30 l-14 2 Z", fill: "#E25A4A" }, g);
        break;
      }
      case "headphones": {
        el("path", { d: "M-60 -2 Q-64 -78 0 -80 Q64 -78 60 -2", fill: "none", stroke: "#2B2F3A", "stroke-width": 8, "stroke-linecap": "round" }, g);
        el("rect", { x: -74, y: -20, width: 18, height: 34, rx: 9, fill: "#7C83F2" }, g);
        el("rect", { x: 56, y: -20, width: 18, height: 34, rx: 9, fill: "#7C83F2" }, g);
        el("rect", { x: -70, y: -14, width: 6, height: 22, rx: 3, fill: "#A7ACFF", opacity: 0.8 }, g);
        break;
      }
      case "beret": {
        el("ellipse", { cx: -12, cy: -56, rx: 40, ry: 13, fill: "#B65CF2", transform: "rotate(-12 -12 -56)" }, g);
        el("ellipse", { cx: -16, cy: -61, rx: 30, ry: 8, fill: "#CE86FF", opacity: 0.55, transform: "rotate(-12 -16 -61)" }, g);
        break;
      }
      case "helmet": {
        el("path", { d: "M-61 -18 Q-64 -84 0 -86 Q64 -84 61 -18 Q40 -30 0 -30 Q-40 -30 -61 -18 Z", fill: "url(#pipSteel)", stroke: "#5F6B78", "stroke-width": 1.5 }, g);
        el("path", { d: "M0 -86 L0 -31", stroke: "#9AA6B3", "stroke-width": 5 }, g);
        for (const x of [-46, -26, 26, 46]) el("circle", { cx: x, cy: -30 + Math.abs(x) / 6, r: 2.4, fill: "#5F6B78" }, g);
        el("path", { d: "M-61 -18 L-64 10 Q-56 16 -50 6 L-52 -20 Z", fill: "url(#pipSteel)", stroke: "#5F6B78", "stroke-width": 1.2 }, g);
        el("path", { d: "M61 -18 L64 10 Q56 16 50 6 L52 -20 Z", fill: "url(#pipSteel)", stroke: "#5F6B78", "stroke-width": 1.2 }, g);
        el("path", { d: "M4 -84 C 30 -110 58 -100 64 -80 C 46 -92 24 -88 8 -78 Z", fill: "#F26B5B" }, g);
        break;
      }
      case "crown": {
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * (1.12 + (i / 8) * 0.76);
          const x = Math.cos(a) * 58, y = Math.sin(a) * 52 - 4;
          el("path", { d: LEAF, fill: i % 2 ? "#7CC35A" : "#A8EC72", transform: `translate(${x} ${y}) rotate(${(a * 180) / Math.PI - 90 - 70}) scale(0.9)` }, g);
          if (i % 3 === 1) el("circle", { cx: x, cy: y - 4, r: 3.4, fill: "#FFC2D6" }, g);
        }
        break;
      }
    }
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    if (document.hidden) { requestAnimationFrame(this.loop); return; }

    // mood blending
    if (this.temp && now > this.tempUntil) this.temp = null;
    let moodName = this.temp || this.base;
    if (this.petEnergy > 1.2 && !this.temp) {
      moodName = "happy";
      if (now - this.lastPetSay > 6000) { this.lastPetSay = now; this.onPet?.(); this.burst(4, "dot"); }
    }
    this.petEnergy = Math.max(0, this.petEnergy - dt * 0.9);
    const target = MOODS[moodName];
    const k = 1 - Math.pow(0.0015, dt);
    for (const key of Object.keys(this.p)) this.p[key] = lerp(this.p[key], target[key], k);
    const P = this.p;

    // physics: jump + squash spring
    if (this.y < 0 || this.vy < 0) {
      this.vy += 1900 * dt;
      this.y += this.vy * dt;
      if (this.y >= 0) {
        const impact = clamp(this.vy / 600, 0.2, 1.4);
        this.y = 0; this.vy = 0;
        this.sv += 4.2 * impact;
      }
    }
    const stretchTarget = this.y < 0 ? -clamp(Math.abs(this.vy) / 3600, 0, 0.12) : 0;
    const sa = -190 * (this.s - stretchTarget) - 11 * this.sv;
    this.sv += sa * dt;
    this.s += this.sv * dt;
    const motion = this.reduced ? 0.25 : 1;
    const breathe = Math.sin(this.t * 2.1) * 0.02 * P.bob * motion;
    const sy = 1 - this.s * 0.75 + breathe;
    const sx = 1 + this.s * 0.6 - breathe * 0.6;

    // idle hop now and then
    if (!this.reduced && moodName === "idle" && now > this.nextHop) {
      this.jump(0.45);
      this.nextHop = now + 18000 + Math.random() * 25000;
    }

    // eyes look target
    const recent = now - this.pointerSeen < 2500;
    if (recent && this.pointer) {
      const dx = this.pointer.x, dy = this.pointer.y + 10;
      const d = Math.hypot(dx, dy) || 1;
      const m = Math.min(1, d / 160);
      this.lookT = { x: (dx / d) * 5 * m, y: (dy / d) * 4 * m };
    } else if (moodName === "focus") {
      this.lookT = { x: Math.sin(this.t * 0.3) * 1.2, y: 3.5 };
    } else if (Math.random() < dt * 0.25) {
      this.lookT = { x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 4 };
    }
    this.look.x = lerp(this.look.x, this.lookT.x, 1 - Math.pow(0.0005, dt));
    this.look.y = lerp(this.look.y, this.lookT.y, 1 - Math.pow(0.0005, dt));

    // blink
    if (now > this.blinkAt) { this.blinkUntil = now + 130; this.blinkAt = now + 2200 + Math.random() * 4200; }
    const blink = now < this.blinkUntil ? 0.08 : 1;

    // body outline: wobble + curiosity bulge toward pointer
    const N = 14;
    const pts = [];
    const pa = this.pointer && recent ? Math.atan2(this.pointer.y, this.pointer.x) : null;
    const pd = this.pointer && recent ? Math.hypot(this.pointer.x, this.pointer.y) : 999;
    const bulgeAmt = pa === null ? 0 : clamp((220 - pd) / 220, 0, 1) * 5 * motion;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      let r = R * (1 + 0.055 * Math.sin(a));
      r += R * (0.022 * Math.sin(this.t * 1.7 + i * 1.3) + 0.016 * Math.sin(this.t * 2.6 + i * 2.2)) * P.wobble * motion;
      if (pa !== null) { const c = Math.max(0, Math.cos(a - pa)); r += bulgeAmt * c ** 4; }
      let x = Math.cos(a) * r * 1.03, y = Math.sin(a) * r * 0.97;
      if (y > 0) x *= 1 + y / 900;
      pts.push([x, y]);
    }
    const d = smoothClosed(pts);
    this.body.setAttribute("d", d);
    this.shade.setAttribute("d", d);
    this.glow.setAttribute("d", d);

    const top = -R * 0.97 * (1 - 0.055) ;
    this.root.setAttribute("transform", `translate(0 ${this.y.toFixed(2)}) translate(0 ${GROUND}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(0 ${-GROUND})`);
    const lift = clamp(-this.y / 160, 0, 1);
    this.shadow.setAttribute("rx", (52 * (1 - lift * 0.45) * sx).toFixed(2));
    this.shadow.setAttribute("opacity", (0.32 * (1 - lift * 0.6)).toFixed(3));

    // face
    const fy = this.look.y * 0.6, fx = this.look.x * 0.7;
    this.face.setAttribute("transform", `translate(${fx.toFixed(2)} ${(2 + fy).toFixed(2)})`);
    const open = P.open * blink;
    for (const e of this.eyes) {
      e.g.setAttribute("transform", `translate(${(e.x + this.look.x * 0.5).toFixed(2)} ${(-6 + this.look.y * 0.4).toFixed(2)})`);
      const arc = P.arc > 0.5 && blink > 0.5;
      const closed = !arc && open < 0.18;
      e.ball.setAttribute("ry", (9 * Math.max(open, 0.1)).toFixed(2));
      e.ball.style.display = arc || closed ? "none" : "";
      e.shine.style.display = arc || closed ? "none" : "";
      e.arc.style.display = arc ? "" : "none";
      e.lid.style.display = closed ? "" : "none";
      const side = Math.sign(e.x);
      const b = P.brow;
      if (Math.abs(b) > 0.08) {
        const inner = e.x - side * 4, outer = e.x + side * 8;
        const yIn = -20 + (b > 0 ? 3 * b : 2 * b), yOut = -21 - (b > 0 ? 1.5 * b : -3 * b);
        e.brow.setAttribute("d", `M${inner} ${yIn.toFixed(2)} L${outer} ${yOut.toFixed(2)}`);
        e.brow.setAttribute("opacity", Math.min(1, Math.abs(b)).toFixed(2));
      } else e.brow.setAttribute("opacity", 0);
    }
    for (const c of this.cheeks) c.setAttribute("opacity", (P.blush * 0.75).toFixed(3));
    const w = P.mw / 2, c = P.mc, o = P.mo;
    if (o > 0.4) {
      this.mouth.setAttribute("d", `M${-w} 14 Q0 ${14 + c * 0.25} ${w} 14 Q0 ${14 + c + o * 6} ${-w} 14 Z`);
      this.mouth.setAttribute("fill", "#1D2A13");
    } else {
      this.mouth.setAttribute("d", `M${-w} 15 Q0 ${15 + c} ${w} 15`);
      this.mouth.setAttribute("fill", "none");
    }

    // sprout: spring sway that lags behind body motion
    const swayTarget = Math.sin(this.t * 1.3) * 7 * motion + this.s * 40;
    this.swayV += (-(this.sway - swayTarget) * 60 - this.swayV * 6) * dt;
    this.sway += this.swayV * dt;
    const stage = this.stage;
    const len = [5, 15, 21, 25, 27][stage];
    const baseY = top + 4;
    const tipX = Math.sin((this.sway * Math.PI) / 180) * len, tipY = baseY - Math.cos((this.sway * Math.PI) / 180) * len;
    this.stem.setAttribute("d", `M0 ${baseY} Q${(tipX * 0.2).toFixed(2)} ${((baseY + tipY) / 2).toFixed(2)} ${tipX.toFixed(2)} ${tipY.toFixed(2)}`);
    const leafCount = [0, 1, 2, 2, 2][stage];
    const ls = [0.55, 0.8, 1, 1.05, 1.1][stage];
    this.leaves.forEach((lf, i) => {
      lf.style.display = i < leafCount ? "" : "none";
      const dir = i === 0 ? 1 : -1;
      const ax = tipX * 0.75, ay = baseY + (tipY - baseY) * 0.75;
      const rot = (dir === 1 ? -25 : 205) + this.sway * 1.3 + Math.sin(this.t * 2 + i) * 4 * motion;
      lf.setAttribute("transform", `translate(${ax.toFixed(2)} ${ay.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${ls})`);
    });
    this.bud.style.display = stage === 3 ? "" : "none";
    this.bud.setAttribute("cx", tipX.toFixed(2)); this.bud.setAttribute("cy", (tipY - 4).toFixed(2));
    this.flower.style.display = stage === 4 ? "" : "none";
    this.flower.setAttribute("transform", `translate(${tipX.toFixed(2)} ${(tipY - 6).toFixed(2)}) rotate(${(this.t * 12) % 360})`);
    if (this.scarfTail) this.scarfTail.setAttribute("transform", `translate(30 26) rotate(${(-8 + this.sway * 0.8 + this.s * 30).toFixed(2)})`);
    this.hl.setAttribute("opacity", (0.5 + this.s * 0.4).toFixed(3));

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.age += dt;
      q.vy += 520 * dt; q.vx *= 0.985;
      if (q.leaf) { q.vy *= 0.97; q.vx += Math.sin(q.age * 6 + i) * 8; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      const a = 1 - q.age / q.life;
      if (a <= 0) { q.node.remove(); this.particles.splice(i, 1); continue; }
      q.node.setAttribute("transform", `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) rotate(${q.rot.toFixed(0)}) scale(${q.leaf ? 0.6 : 1})`);
      q.node.setAttribute("opacity", a.toFixed(2));
    }

    requestAnimationFrame(this.loop);
  }
}
