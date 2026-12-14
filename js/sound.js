// All sounds are synthesized with Web Audio: no audio files, nothing downloaded.
let ctx = null;
const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

export function chime(kind = "focus") {
  const a = ac();
  const notes = kind === "focus" ? [659.25, 783.99, 1046.5] : [523.25, 659.25];
  const t0 = a.currentTime + 0.02;
  notes.forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.value = f;
    const o2 = a.createOscillator(); o2.type = "triangle"; o2.frequency.value = f * 2; const g2 = a.createGain(); g2.gain.value = 0.15;
    o2.connect(g2).connect(g);
    o.connect(g).connect(a.destination);
    const s = t0 + i * 0.16;
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(0.18, s + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 1.6);
    o.start(s); o2.start(s); o.stop(s + 1.7); o2.stop(s + 1.7);
  });
}

export function pop() {
  const a = ac();
  const o = a.createOscillator(), g = a.createGain();
  o.type = "sine";
  const t = a.currentTime;
  o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.08);
  g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.16);
}

function noiseBuffer(a, type) {
  const len = a.sampleRate * 4;
  const buf = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w;
    }
  }
  return buf;
}

let amb = null;
export function setAmbient(kind, volume = 0.35) {
  if (amb) { const { nodes, gain } = amb; gain.gain.setTargetAtTime(0, ac().currentTime, 0.4); setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch {} }), 1500); amb = null; }
  if (!kind || kind === "off") return;
  const a = ac();
  const gain = a.createGain(); gain.gain.value = 0; gain.connect(a.destination);
  const nodes = [];
  if (kind === "brown") {
    const s = a.createBufferSource(); s.buffer = noiseBuffer(a, "brown"); s.loop = true; s.connect(gain); s.start(); nodes.push(s);
  } else if (kind === "rain") {
    const s = a.createBufferSource(); s.buffer = noiseBuffer(a, "white"); s.loop = true;
    const hp = a.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 900;
    const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 7000;
    const g = a.createGain(); g.gain.value = 0.35;
    s.connect(hp).connect(lp).connect(g).connect(gain); s.start(); nodes.push(s);
    const b = a.createBufferSource(); b.buffer = noiseBuffer(a, "brown"); b.loop = true; const bg = a.createGain(); bg.gain.value = 0.5; b.connect(bg).connect(gain); b.start(); nodes.push(b);
  } else if (kind === "wind") {
    const s = a.createBufferSource(); s.buffer = noiseBuffer(a, "white"); s.loop = true;
    const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = 0.8;
    const lfo = a.createOscillator(); lfo.frequency.value = 0.07; const lg = a.createGain(); lg.gain.value = 260;
    lfo.connect(lg).connect(bp.frequency); lfo.start(); nodes.push(lfo);
    const g = a.createGain(); g.gain.value = 0.9;
    s.connect(bp).connect(g).connect(gain); s.start(); nodes.push(s);
  }
  gain.gain.setTargetAtTime(volume, a.currentTime, 0.8);
  amb = { nodes, gain };
}

export function setAmbientVolume(v) { if (amb) amb.gain.gain.setTargetAtTime(v, ac().currentTime, 0.2); }
