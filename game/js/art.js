/* art.js - everything that is drawn with code instead of pictures: the ocean outside the window (biomes, plants, crystals, vents),
   the sample models, and the silhouettes of the two creatures. Sprites are painted once into small canvases and then re-used. */
'use strict';
const Art = (() => {
  const C = {};                                                    // sprite cache
  const FLOOR = -2.6;                                              // height of the sea floor below eye level [m]
  const hash = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const sprite = (key, w, h, fn) => { const c = mkCanvas(w, h); fn(c.getContext('2d'), w, h); C[key] = c; return c; };
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const radial = (x, cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); for (const [o, col] of stops) g.addColorStop(o, col); return g; };

  // ---------------------------------------------------------------- biomes
  const BIOMES = [
    { to: 1500, name: 'KELP FOREST', tint: [4, 30, 10], seabed: [10, 34, 26], items: [['kelp', 5], ['kelp2', 4], ['coral', 3], ['mound', 3]], dens: 0.5 },
    { to: 3500, name: 'GLOW GARDENS', tint: [18, 4, 34], seabed: [22, 14, 40], items: [['bulb', 6], ['jelly', 4], ['kelp2', 1], ['tube', 2], ['mound', 2]], dens: 0.5 },
    { to: 5500, name: 'CRYSTAL CAVERNS', tint: [2, 22, 36], seabed: [10, 26, 40], items: [['crystal', 7], ['arch', 1], ['bulb', 1], ['mound', 2]], dens: 0.5 },
    { to: 8000, name: 'STONE HALLS', tint: [22, 8, 4], seabed: [34, 20, 16], items: [['arch', 3], ['stalag', 5], ['bulb', 2], ['mound', 3]], dens: 0.42 },
    { to: 1e9, name: 'THE ABYSS', tint: [0, 6, 16], seabed: [6, 10, 20], items: [['tube', 6], ['bulb', 2], ['crystal', 2], ['stalag', 2], ['mound', 2]], dens: 0.34 },
  ];
  // every dive gets its own random order of biomes: segments of 900-2200 m, never the same biome twice in a row
  let run = BIOMES, runSeed = null;
  function randomizeBiomes(seed) {
    if (runSeed === seed) return; runSeed = seed; const r = makeRng((seed ^ 0x5bd1e995) >>> 0 || 7), list = []; let d = 0, last = -1;
    while (d < 13000) { let k; do { k = Math.floor(r() * BIOMES.length); } while (k === last); last = k; d += 900 + r() * 1300; list.push(Object.assign({}, BIOMES[k], { to: d })); }
    list[list.length - 1].to = 1e9; run = list;
  }
  const biomeAt = (d) => run.find((b) => d < b.to) || run[run.length - 1];
  // world sizes [width m, height m, anchor: 'floor' | 'mid' , glow rgb]
  const DEF = {
    kelp: [4, 11, 'floor'], kelp2: [4, 8.5, 'floor'], coral: [4, 3.4, 'floor'], mound: [6, 2.2, 'floor'],
    bulb: [3.2, 7.5, 'floor', [180, 120, 255]], jelly: [3, 3.8, 'mid', [140, 200, 255]], tube: [3.2, 6.4, 'floor', [90, 255, 200]],
    crystal: [4.2, 6.8, 'floor', [90, 220, 255]], arch: [14, 10, 'floor', [255, 150, 70]], stalag: [3.6, 9, 'floor'],
    vent: [4.2, 7, 'floor', [255, 120, 40]], ice: [4, 6.5, 'floor', [190, 235, 255]],
  };

  // ---------------------------------------------------------------- sprite painters
  function paintKelp(x, w, h, v) {
    for (let s = 0; s < 5; s++) {
      const bx = w * (0.2 + 0.15 * s) + hash(s, v) * 10, ph = hash(s, v, 3) * 6, amp = 14 + hash(s, v, 4) * 18, wd = 5 + hash(s, v, 5) * 5;
      x.strokeStyle = `rgb(${14 + s * 4},${60 + s * 14},${22 + s * 4})`; x.lineWidth = wd; x.lineCap = 'round'; x.beginPath(); x.moveTo(bx, h);
      for (let i = 1; i <= 24; i++) { const f = i / 24, yy = h - f * h * (0.7 + 0.28 * hash(s, v, 6)); x.lineTo(bx + Math.sin(f * 5 + ph) * amp * f, yy); }
      x.stroke();
      for (let i = 3; i < 24; i += 2) { const f = i / 24, yy = h - f * h * 0.9, xx = bx + Math.sin(f * 5 + ph) * amp * f, sd = i % 4 === 1 ? 1 : -1;
        x.fillStyle = `rgba(${40 + s * 8},${120 + s * 12},${44},0.9)`; x.beginPath(); x.ellipse(xx + sd * 12, yy, 16, 5, sd * 0.5 - 0.2, 0, TAU); x.fill(); }
    }
  }
  function paintKelp2(x, w, h, v) {
    const bx = w / 2; x.strokeStyle = '#2a4a1e'; x.lineWidth = 9; x.beginPath(); x.moveTo(bx, h); x.quadraticCurveTo(bx + 18, h * 0.5, bx - 6, h * 0.12); x.stroke();
    for (let i = 0; i < 9; i++) { const f = 0.15 + i * 0.09, yy = h * (1 - f), xx = bx + Math.sin(f * 4) * 10, sd = i % 2 ? 1 : -1;
      const g = x.createLinearGradient(xx, yy, xx + sd * 70, yy - 30); g.addColorStop(0, '#2c6a2a'); g.addColorStop(1, '#8fbf4a');
      x.fillStyle = g; x.beginPath(); x.moveTo(xx, yy); x.quadraticCurveTo(xx + sd * 50, yy - 44, xx + sd * 82, yy - 10 - hash(i, v) * 30); x.quadraticCurveTo(xx + sd * 44, yy - 8, xx, yy + 6); x.fill(); }
  }
  function paintCoral(x, w, h) {
    const branch = (px, py, ang, len, d) => { if (d > 5 || len < 6) return; const nx = px + Math.cos(ang) * len, ny = py + Math.sin(ang) * len;
      x.strokeStyle = d < 2 ? '#b8465a' : '#ff8a6a'; x.lineWidth = Math.max(1.5, 9 - d * 1.7); x.lineCap = 'round'; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke();
      branch(nx, ny, ang - 0.45 - hash(d, len | 0) * 0.2, len * 0.74, d + 1); branch(nx, ny, ang + 0.45 + hash(len | 0, d) * 0.2, len * 0.74, d + 1); };
    branch(w / 2, h, -Math.PI / 2, h * 0.34, 0);
  }
  function paintMound(x, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a3b36'); g.addColorStop(1, '#14130f'); x.fillStyle = g;
    x.beginPath(); x.moveTo(0, h); x.bezierCurveTo(w * 0.1, h * 0.2, w * 0.35, 0, w * 0.52, h * 0.15); x.bezierCurveTo(w * 0.75, 0, w * 0.92, h * 0.3, w, h); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < 18; i++) x.fillRect(hash(i, 1) * w, h * (0.3 + 0.6 * hash(i, 2)), 8, 2);
  }
  function paintBulb(x, w, h, v) {
    const hue = [[190, 120, 255], [90, 220, 255], [255, 120, 200]][v % 3], bx = w / 2;
    x.strokeStyle = '#26203a'; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(bx, h); x.bezierCurveTo(bx - 40, h * 0.7, bx + 40, h * 0.5, bx + 6, h * 0.3); x.stroke();
    x.fillStyle = radial(x, bx + 6, h * 0.26, 90, [[0, rgba(hue, 0.95)], [0.35, rgba(hue, 0.55)], [1, rgba(hue, 0)]]); x.fillRect(0, 0, w, h * 0.6);
    x.fillStyle = radial(x, bx + 6, h * 0.26, 42, [[0, '#fff'], [0.5, rgba(hue, 1)], [1, rgba(hue, 0.4)]]); x.beginPath(); x.arc(bx + 6, h * 0.26, 42, 0, TAU); x.fill();
    for (let i = 0; i < 3; i++) { x.fillStyle = rgba(hue, 0.9); x.beginPath(); x.arc(bx - 50 + i * 50, h * 0.62 + (i % 2) * 40, 10, 0, TAU); x.fill(); x.strokeStyle = '#26203a'; x.lineWidth = 4; x.beginPath(); x.moveTo(bx - 50 + i * 50, h * 0.62 + (i % 2) * 50); x.lineTo(bx, h * 0.8); x.stroke(); }
  }
  function paintJelly(x, w, h, v) {
    const hue = [[140, 200, 255], [255, 140, 200], [160, 255, 200]][v % 3], cx = w / 2;
    x.strokeStyle = rgba(hue, 0.55); x.lineWidth = 3; for (let i = 0; i < 9; i++) { const tx = cx - 56 + i * 14; x.beginPath(); x.moveTo(tx, h * 0.45); for (let k = 1; k <= 10; k++) x.lineTo(tx + Math.sin(k * 0.9 + i) * 8, h * 0.45 + k * h * 0.052); x.stroke(); }
    x.fillStyle = radial(x, cx, h * 0.34, 90, [[0, rgba(hue, 0.9)], [0.6, rgba(hue, 0.35)], [1, rgba(hue, 0.08)]]);
    x.beginPath(); x.ellipse(cx, h * 0.38, 76, 62, 0, Math.PI, 0); x.quadraticCurveTo(cx + 60, h * 0.5, cx, h * 0.46); x.quadraticCurveTo(cx - 60, h * 0.5, cx - 76, h * 0.38); x.fill();
  }
  function paintTube(x, w, h, v) {
    for (let i = 0; i < 6; i++) { const bx = w * (0.14 + i * 0.14), th = h * (0.45 + 0.4 * hash(i, v)), cw = 12 + hash(i, 9) * 6;
      const g = x.createLinearGradient(bx - cw, 0, bx + cw, 0); g.addColorStop(0, '#16282a'); g.addColorStop(0.5, '#3a5a58'); g.addColorStop(1, '#0e1a1c'); x.fillStyle = g;
      x.beginPath(); x.moveTo(bx - cw, h); x.quadraticCurveTo(bx - cw - 6, h - th * 0.5, bx - cw * 0.55 + (i % 2) * 8, h - th); x.lineTo(bx + cw * 0.55 + (i % 2) * 8, h - th); x.quadraticCurveTo(bx + cw + 6, h - th * 0.5, bx + cw, h); x.fill();
      x.fillStyle = radial(x, bx + (i % 2) * 8, h - th, 40, [[0, 'rgba(120,255,210,1)'], [0.3, 'rgba(60,255,180,0.5)'], [1, 'rgba(60,255,180,0)']]); x.fillRect(bx - 40, h - th - 40, 80, 80); }
  }
  function paintCrystal(x, w, h, v) {
    const hue = [[90, 220, 255], [200, 110, 255], [255, 190, 90]][v % 3], n = 6 + (v % 2);
    x.fillStyle = radial(x, w / 2, h * 0.7, w * 0.6, [[0, rgba(hue, 0.5)], [1, rgba(hue, 0)]]); x.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { const bx = w * (0.18 + 0.64 * (i / (n - 1))) + (hash(i, v) - 0.5) * 20, th = h * (0.35 + 0.55 * hash(i, v, 2) * (1 - Math.abs(i / (n - 1) - 0.5))), cw = 18 + hash(i, v, 3) * 16, lean = (hash(i, v, 4) - 0.5) * 40;
      const g = x.createLinearGradient(bx - cw, 0, bx + cw, 0); g.addColorStop(0, rgba(hue.map((c) => c * 0.35), 1)); g.addColorStop(0.45, rgba(hue, 0.95)); g.addColorStop(1, rgba(hue.map((c) => c * 0.25), 1));
      x.fillStyle = g; x.beginPath(); x.moveTo(bx - cw, h); x.lineTo(bx - cw * 0.9 + lean * 0.3, h - th * 0.78); x.lineTo(bx + lean, h - th); x.lineTo(bx + cw * 0.9 + lean * 0.3, h - th * 0.78); x.lineTo(bx + cw, h); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(bx, h); x.lineTo(bx + lean * 0.8, h - th * 0.95); x.stroke(); }
  }
  function paintArch(x, w, h, v) {
    const hue = v % 2 ? [255, 140, 60] : [100, 220, 255], g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b1a1a'); g.addColorStop(1, '#0a0909');
    x.fillStyle = g; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * 0.35); x.bezierCurveTo(w * 0.1, 0, w * 0.4, 0, w * 0.5, h * 0.06); x.bezierCurveTo(w * 0.7, -h * 0.04, w * 0.95, h * 0.1, w, h * 0.4); x.lineTo(w, h); x.lineTo(w * 0.78, h); x.lineTo(w * 0.78, h * 0.5); x.bezierCurveTo(w * 0.7, h * 0.22, w * 0.3, h * 0.22, w * 0.22, h * 0.5); x.lineTo(w * 0.22, h); x.closePath(); x.fill();
    x.fillStyle = radial(x, w / 2, h * 0.62, w * 0.3, [[0, rgba(hue, 0.55)], [0.6, rgba(hue, 0.18)], [1, rgba(hue, 0)]]); x.fillRect(w * 0.2, h * 0.2, w * 0.6, h * 0.8);
    x.strokeStyle = rgba(hue, 0.5); x.lineWidth = 3; x.beginPath(); x.moveTo(w * 0.22, h * 0.5); x.bezierCurveTo(w * 0.3, h * 0.22, w * 0.7, h * 0.22, w * 0.78, h * 0.5); x.stroke();
  }
  function paintStalag(x, w, h, v) {
    for (let i = 0; i < 4; i++) { const bx = w * (0.15 + i * 0.22), th = h * (0.4 + 0.55 * hash(i, v)), cw = 20 + hash(i, v, 2) * 20; const g = x.createLinearGradient(bx - cw, 0, bx + cw, 0); g.addColorStop(0, '#2a2420'); g.addColorStop(0.6, '#4a3e36'); g.addColorStop(1, '#14100e');
      x.fillStyle = g; x.beginPath(); x.moveTo(bx - cw, h); x.lineTo(bx + (hash(i, 5) - 0.5) * 14, h - th); x.lineTo(bx + cw, h); x.closePath(); x.fill(); }
  }
  function paintVent(x, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a1810'); g.addColorStop(1, '#0c0705'); x.fillStyle = g;
    x.beginPath(); x.moveTo(w * 0.2, h); x.lineTo(w * 0.38, h * 0.3); x.lineTo(w * 0.46, h * 0.16); x.lineTo(w * 0.58, h * 0.16); x.lineTo(w * 0.68, h * 0.32); x.lineTo(w * 0.82, h); x.closePath(); x.fill();
    x.fillStyle = radial(x, w * 0.52, h * 0.15, 90, [[0, 'rgba(255,200,90,1)'], [0.3, 'rgba(255,110,30,0.7)'], [1, 'rgba(255,60,10,0)']]); x.fillRect(0, 0, w, h * 0.5);
    x.strokeStyle = 'rgba(255,130,40,0.7)'; x.lineWidth = 3; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(w * (0.35 + i * 0.09), h * 0.9); x.lineTo(w * (0.4 + i * 0.07), h * 0.45); x.stroke(); }
  }
  function paintIce(x, w, h, v) {
    x.fillStyle = radial(x, w / 2, h * 0.7, w * 0.6, [[0, 'rgba(180,230,255,0.45)'], [1, 'rgba(180,230,255,0)']]); x.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) { const bx = w * (0.12 + 0.76 * (i / 6)), th = h * (0.3 + 0.6 * hash(i, v) * (1 - Math.abs(i / 6 - 0.5))), cw = 14 + hash(i, v, 3) * 12;
      const g = x.createLinearGradient(bx - cw, 0, bx + cw, 0); g.addColorStop(0, 'rgba(120,180,220,0.9)'); g.addColorStop(0.5, 'rgba(235,250,255,0.95)'); g.addColorStop(1, 'rgba(90,150,200,0.9)');
      x.fillStyle = g; x.beginPath(); x.moveTo(bx - cw, h); x.lineTo(bx - cw * 0.5, h - th * 0.85); x.lineTo(bx + (hash(i, 2) - 0.5) * 16, h - th); x.lineTo(bx + cw * 0.5, h - th * 0.85); x.lineTo(bx + cw, h); x.closePath(); x.fill(); }
  }
  const PAINT = { kelp: paintKelp, kelp2: paintKelp2, coral: paintCoral, mound: paintMound, bulb: paintBulb, jelly: paintJelly, tube: paintTube, crystal: paintCrystal, arch: paintArch, stalag: paintStalag, vent: paintVent, ice: paintIce };

  // ---------------------------------------------------------------- samples (scientific specimens)
  const SAMPLE_PAINT = {
    canister(x, s) {
      const g = x.createLinearGradient(s * 0.3, 0, s * 0.7, 0); g.addColorStop(0, '#6c7a82'); g.addColorStop(0.45, '#d4e0e6'); g.addColorStop(1, '#4a565c'); x.fillStyle = g;
      rr(x, s * 0.3, s * 0.18, s * 0.4, s * 0.64, 9); x.fill(); x.fillStyle = '#ffcf2a'; x.fillRect(s * 0.3, s * 0.42, s * 0.4, s * 0.12); x.fillStyle = '#222'; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(s * (0.3 + i * 0.09), s * 0.42); x.lineTo(s * (0.34 + i * 0.09), s * 0.42); x.lineTo(s * (0.3 + i * 0.09), s * 0.54); x.lineTo(s * (0.26 + i * 0.09), s * 0.54); x.fill(); }
      x.fillStyle = '#31383c'; rr(x, s * 0.36, s * 0.1, s * 0.28, s * 0.1, 4); x.fill(); x.fillStyle = '#ff5a3a'; x.beginPath(); x.arc(s * 0.5, s * 0.67, s * 0.045, 0, TAU); x.fill();
    },
    core(x, s) {
      x.fillStyle = '#9cb9c4'; rr(x, s * 0.4, s * 0.12, s * 0.2, s * 0.76, 8); x.fill(); const layers = ['#8a6a45', '#c8a974', '#5a4430', '#a98a5c', '#3d3a2c', '#7a9a5a'];
      layers.forEach((c, i) => { x.fillStyle = c; x.fillRect(s * 0.42, s * (0.16 + i * 0.11), s * 0.16, s * 0.105); }); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(s * 0.44, s * 0.14, s * 0.025, s * 0.72);
      x.fillStyle = '#334'; rr(x, s * 0.37, s * 0.08, s * 0.26, s * 0.07, 3); x.fill(); rr(x, s * 0.37, s * 0.85, s * 0.26, s * 0.07, 3); x.fill();
    },
    geode(x, s) {
      x.fillStyle = '#4a4036'; x.beginPath(); x.ellipse(s * 0.5, s * 0.55, s * 0.36, s * 0.3, 0, 0, TAU); x.fill(); x.fillStyle = '#c9b9e8'; x.beginPath(); x.ellipse(s * 0.5, s * 0.55, s * 0.28, s * 0.22, 0, 0, TAU); x.fill();
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r0 = s * 0.08, r1 = s * (0.16 + 0.08 * hash(i, 3)); x.fillStyle = i % 2 ? '#a36cf0' : '#d6a8ff'; x.beginPath(); x.moveTo(s * 0.5 + Math.cos(a - 0.12) * r0, s * 0.55 + Math.sin(a - 0.12) * r0 * 0.8); x.lineTo(s * 0.5 + Math.cos(a) * r1, s * 0.55 + Math.sin(a) * r1 * 0.78); x.lineTo(s * 0.5 + Math.cos(a + 0.12) * r0, s * 0.55 + Math.sin(a + 0.12) * r0 * 0.8); x.fill(); }
    },
    jar(x, s) {
      x.fillStyle = 'rgba(160,255,200,0.35)'; rr(x, s * 0.28, s * 0.22, s * 0.44, s * 0.62, 12); x.fill(); x.strokeStyle = 'rgba(230,255,240,0.85)'; x.lineWidth = 3; rr(x, s * 0.28, s * 0.22, s * 0.44, s * 0.62, 12); x.stroke();
      x.fillStyle = '#3a4a42'; rr(x, s * 0.3, s * 0.12, s * 0.4, s * 0.12, 4); x.fill();
      x.fillStyle = 'rgba(20,60,40,0.85)'; x.beginPath(); x.ellipse(s * 0.5, s * 0.55, s * 0.1, s * 0.15, 0.3, 0, TAU); x.fill(); x.strokeStyle = 'rgba(20,60,40,0.85)'; x.lineWidth = 3; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(s * (0.44 + i * 0.04), s * 0.66); x.quadraticCurveTo(s * (0.42 + i * 0.05), s * 0.76, s * (0.46 + i * 0.03), s * 0.8); x.stroke(); }
      x.fillStyle = '#fff'; x.fillRect(s * 0.34, s * 0.3, s * 0.12, s * 0.09);
    },
    dish(x, s) {
      x.fillStyle = 'rgba(220,240,255,0.28)'; x.beginPath(); x.ellipse(s * 0.5, s * 0.55, s * 0.38, s * 0.16, 0, 0, TAU); x.fill(); x.strokeStyle = 'rgba(240,250,255,0.9)'; x.lineWidth = 3; x.stroke();
      x.fillStyle = 'rgba(190,255,120,0.85)'; for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(s * (0.28 + hash(i, 1) * 0.44), s * (0.5 + hash(i, 2) * 0.1), 5 + hash(i, 3) * 6, 3 + hash(i, 4) * 3, 0, 0, TAU); x.fill(); }
      x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.ellipse(s * 0.5, s * 0.62, s * 0.38, s * 0.07, 0, 0, Math.PI); x.fill();
    },
  };

  // ---------------------------------------------------------------- creatures
  function paintShark(x, w, h, blur) {
    x.filter = blur ? `blur(${blur}px)` : 'none'; const cx = w / 2, cy = h * 0.5;
    // fins first (behind the body)
    x.fillStyle = '#040a10';
    x.beginPath(); x.moveTo(cx - w * 0.15, cy + h * 0.02); x.quadraticCurveTo(cx - w * 0.42, cy + h * 0.14, cx - w * 0.5, cy + h * 0.34); x.quadraticCurveTo(cx - w * 0.3, cy + h * 0.24, cx - w * 0.12, cy + h * 0.2); x.fill();
    x.beginPath(); x.moveTo(cx + w * 0.15, cy + h * 0.02); x.quadraticCurveTo(cx + w * 0.42, cy + h * 0.14, cx + w * 0.5, cy + h * 0.34); x.quadraticCurveTo(cx + w * 0.3, cy + h * 0.24, cx + w * 0.12, cy + h * 0.2); x.fill();
    x.beginPath(); x.moveTo(cx - w * 0.06, cy - h * 0.3); x.quadraticCurveTo(cx - w * 0.01, cy - h * 0.55, cx + w * 0.04, cy - h * 0.62); x.quadraticCurveTo(cx + w * 0.04, cy - h * 0.4, cx + w * 0.08, cy - h * 0.3); x.fill();
    // body: broad head-on torpedo, dark with a pale top rim (light from above)
    const g = x.createLinearGradient(0, cy - h * 0.4, 0, cy + h * 0.4); g.addColorStop(0, '#2a3c4c'); g.addColorStop(0.18, '#0b1620'); g.addColorStop(0.7, '#03070b'); g.addColorStop(1, '#10202a');
    x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, w * 0.27, h * 0.34, 0, 0, TAU); x.fill();
    x.fillStyle = '#020508'; x.beginPath(); x.ellipse(cx, cy + h * 0.1, w * 0.22, h * 0.24, 0, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(130,200,230,0.3)'; x.lineWidth = Math.max(2, w * 0.006); x.beginPath(); x.ellipse(cx, cy, w * 0.27, h * 0.34, 0, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
    // gill slits
    x.strokeStyle = 'rgba(0,0,0,0.9)'; x.lineWidth = Math.max(2, w * 0.008); for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(cx + sd * (w * 0.19 + i * w * 0.012), cy + h * 0.02 + i * h * 0.02, h * 0.1, sd < 0 ? 1.1 : 1.0, sd < 0 ? 2.1 : 2.0); x.stroke(); }
    x.filter = 'none';
  }
  function paintSharkSide(x, w, h, blur) {
    x.filter = blur ? `blur(${blur}px)` : 'none'; const cy = h * 0.5, body = new Path2D();
    body.moveTo(w * 0.02, cy + h * 0.03); body.bezierCurveTo(w * 0.1, cy - h * 0.14, w * 0.28, cy - h * 0.2, w * 0.41, cy - h * 0.2);
    body.lineTo(w * 0.46, cy - h * 0.5); body.quadraticCurveTo(w * 0.52, cy - h * 0.3, w * 0.56, cy - h * 0.19); body.bezierCurveTo(w * 0.7, cy - h * 0.14, w * 0.8, cy - h * 0.06, w * 0.87, cy - h * 0.03);
    body.lineTo(w * 0.98, cy - h * 0.36); body.quadraticCurveTo(w * 0.93, cy - h * 0.12, w * 0.92, cy); body.quadraticCurveTo(w * 0.94, cy + h * 0.12, w * 0.99, cy + h * 0.26); body.lineTo(w * 0.87, cy + h * 0.04);
    body.bezierCurveTo(w * 0.7, cy + h * 0.1, w * 0.5, cy + h * 0.21, w * 0.3, cy + h * 0.19); body.bezierCurveTo(w * 0.14, cy + h * 0.17, w * 0.05, cy + h * 0.09, w * 0.02, cy + h * 0.03); body.closePath();
    const g = x.createLinearGradient(0, cy - h * 0.3, 0, cy + h * 0.25); g.addColorStop(0, '#070e16'); g.addColorStop(0.55, '#03070b'); g.addColorStop(1, '#16252f'); x.fillStyle = g; x.fill(body);
    x.beginPath(); x.moveTo(w * 0.3, cy + h * 0.16); x.quadraticCurveTo(w * 0.33, cy + h * 0.42, w * 0.46, cy + h * 0.52); x.quadraticCurveTo(w * 0.43, cy + h * 0.32, w * 0.43, cy + h * 0.18); x.closePath(); x.fillStyle = '#03070b'; x.fill();
    x.beginPath(); x.moveTo(w * 0.6, cy + h * 0.16); x.lineTo(w * 0.66, cy + h * 0.3); x.lineTo(w * 0.69, cy + h * 0.13); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.9)'; x.lineWidth = Math.max(2, w * 0.004); for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(w * (0.25 + i * 0.012), cy - h * 0.1); x.quadraticCurveTo(w * (0.24 + i * 0.012), cy + h * 0.01, w * (0.255 + i * 0.012), cy + h * 0.1); x.stroke(); }
    x.strokeStyle = 'rgba(130,200,230,0.28)'; x.lineWidth = Math.max(2, w * 0.004); x.stroke(body);
    x.fillStyle = 'rgba(255,60,40,0.95)'; x.beginPath(); x.arc(w * 0.1, cy - h * 0.03, Math.max(2.5, w * 0.008), 0, TAU); x.fill();
    x.filter = 'none';
  }
  // a broken old ship lying on its side on the sea floor, with a glow of gold in the hold
  function paintWreck(x, w, h) {
    const base = h * 0.92; x.save();
    const hull = x.createLinearGradient(0, h * 0.35, 0, base); hull.addColorStop(0, '#2b2a2a'); hull.addColorStop(1, '#0c0b0c');
    x.fillStyle = hull; x.beginPath(); x.moveTo(w * 0.08, base); x.quadraticCurveTo(w * 0.04, h * 0.52, w * 0.2, h * 0.42); x.lineTo(w * 0.72, h * 0.36); x.quadraticCurveTo(w * 0.93, h * 0.44, w * 0.95, base); x.closePath(); x.fill();
    x.strokeStyle = '#4a3a2a'; x.lineWidth = 7; for (let i = 0; i < 9; i++) { const bx = w * (0.14 + i * 0.09); x.beginPath(); x.moveTo(bx, base); x.quadraticCurveTo(bx - 8 + hash(i, 3) * 16, h * 0.6, bx + (hash(i, 4) - 0.5) * 30, h * (0.38 + 0.12 * hash(i, 5))); x.stroke(); }   // broken ribs
    x.fillStyle = 'rgba(0,0,0,0.85)'; x.beginPath(); x.moveTo(w * 0.28, h * 0.46); x.lineTo(w * 0.58, h * 0.44); x.lineTo(w * 0.6, base); x.lineTo(w * 0.3, base); x.closePath(); x.fill();                                   // the open hold
    x.strokeStyle = '#3b2b1b'; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.moveTo(w * 0.62, h * 0.4); x.lineTo(w * 0.78, h * 0.02); x.stroke(); x.lineWidth = 7; x.beginPath(); x.moveTo(w * 0.7, h * 0.16); x.lineTo(w * 0.9, h * 0.24); x.stroke();    // mast and yard
    x.strokeStyle = 'rgba(70,60,50,0.8)'; x.lineWidth = 2; x.beginPath(); x.moveTo(w * 0.78, h * 0.02); x.quadraticCurveTo(w * 0.86, h * 0.2, w * 0.95, base * 0.78); x.stroke();
    x.fillStyle = radial(x, w * 0.44, base * 0.88, w * 0.26, [[0, 'rgba(255,215,90,0.95)'], [0.4, 'rgba(255,170,40,0.45)'], [1, 'rgba(255,150,30,0)']]); x.fillRect(0, h * 0.3, w, h * 0.7);                       // treasure glow
    x.fillStyle = '#e8b830'; for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(w * (0.32 + hash(i, 1) * 0.25), base - hash(i, 2) * h * 0.1, 4 + hash(i, 3) * 6, 0, TAU); x.fill(); }
    x.fillStyle = '#6a3f1a'; x.fillRect(w * 0.38, base - h * 0.12, w * 0.1, h * 0.1); x.fillStyle = '#e8b830'; x.fillRect(w * 0.38, base - h * 0.12, w * 0.1, h * 0.02);
    x.restore();
  }
  function drawWreck(room, ctx, wr, Z, vis, t) {
    const im = C.wreck; if (!im) return; const p = room._proj(wr.x - room.world.shipX, FLOOR + 0.1, Z), wpx = room.warp.R * (22 / Math.max(Z, 3)) * room.out.kx, hpx = wpx * im.height / im.width;
    if (wpx < 3) return; const lit = clamp(1.2 - Z / Math.max(vis, 20), 0.18, 1);
    ctx.globalAlpha = clamp(1.4 - Z / 95, 0.2, 1) * lit; ctx.drawImage(im, p[0] - wpx / 2, p[1] - hpx * 0.92, wpx, hpx);
    ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(p[0], p[1] - hpx * 0.1, 0, p[0], p[1] - hpx * 0.1, wpx * 0.45); const f = wr.got ? 0.08 : 0.3 + 0.12 * Math.sin(t * 3); gr.addColorStop(0, `rgba(255,205,80,${f})`); gr.addColorStop(1, 'rgba(255,170,40,0)');
    ctx.globalAlpha = clamp(1.5 - Z / 100, 0.15, 1); ctx.fillStyle = gr; ctx.fillRect(p[0] - wpx * 0.7, p[1] - hpx, wpx * 1.4, hpx * 1.2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  function paintLev(x, w, h, blur) {
    x.filter = blur ? `blur(${blur}px)` : 'none'; const cx = w / 2, cy = h * 0.55;
    // frills and side fins
    for (const sd of [-1, 1]) { x.fillStyle = 'rgba(8,16,28,0.95)'; x.beginPath(); x.moveTo(cx + sd * w * 0.2, cy - h * 0.08); for (let i = 0; i < 6; i++) x.quadraticCurveTo(cx + sd * w * (0.32 + i * 0.03), cy - h * (0.28 - i * 0.07), cx + sd * w * (0.4 + i * 0.015), cy - h * (0.22 - i * 0.07)); x.lineTo(cx + sd * w * 0.24, cy + h * 0.2); x.fill(); }
    const g = x.createLinearGradient(0, cy - h * 0.45, 0, cy + h * 0.45); g.addColorStop(0, '#1b2c3a'); g.addColorStop(0.2, '#080f18'); g.addColorStop(1, '#020407');
    x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, w * 0.31, h * 0.4, 0, 0, TAU); x.fill();
    // photophore rows
    for (let r = 0; r < 3; r++) for (let i = 0; i < 18; i++) { const a = Math.PI + (i / 17) * Math.PI, rx = w * (0.28 - r * 0.045), ry = h * (0.36 - r * 0.07); x.fillStyle = `rgba(110,255,230,${0.5 - r * 0.12})`; x.beginPath(); x.arc(cx + Math.cos(a) * rx, cy + 0.02 * h + Math.sin(a) * ry * -0.6 + r * h * 0.04, Math.max(1.5, w * 0.004), 0, TAU); x.fill(); }
    // wide mouth + needle teeth (static, closed)
    x.fillStyle = '#010204'; x.beginPath(); x.ellipse(cx, cy + h * 0.14, w * 0.27, h * 0.15, 0, 0, Math.PI); x.fill();
    x.fillStyle = '#d9e4e0'; for (let i = 0; i < 26; i++) { const t = i / 25, tx = cx + (t - 0.5) * w * 0.52, ty = cy + h * 0.145 + Math.pow(Math.abs(t - 0.5) * 2, 2) * h * -0.02, tl = h * (0.05 + 0.04 * hash(i, 7));
      x.beginPath(); x.moveTo(tx - w * 0.006, ty); x.lineTo(tx + w * 0.006, ty); x.lineTo(tx + (hash(i, 8) - 0.5) * w * 0.006, ty + tl); x.fill(); x.beginPath(); x.moveTo(tx - w * 0.006, ty + h * 0.2); x.lineTo(tx + w * 0.006, ty + h * 0.2); x.lineTo(tx, ty + h * 0.2 - tl * 0.9); x.fill(); }
    x.filter = 'none';
  }

  function init() {
    if (C._ok) return; C._ok = 1;
    const mk = (k, w, h, v) => sprite(k + (v == null ? '' : v), w, h, (x) => PAINT[k](x, w, h, v || 0));
    for (let v = 0; v < 2; v++) { mk('kelp', 256, 512, v); mk('kelp2', 256, 400, v); mk('stalag', 256, 400, v); mk('ice', 256, 320, v); mk('arch', 640, 480, v); }
    for (let v = 0; v < 3; v++) { mk('bulb', 256, 400, v); mk('jelly', 256, 256, v); mk('crystal', 256, 320, v); mk('tube', 256, 320, v); }
    mk('coral', 256, 200); mk('mound', 320, 110); mk('vent', 256, 400);
    for (const k of Object.keys(SAMPLE_PAINT)) sprite('smp_' + k, 160, 160, (x, s) => SAMPLE_PAINT[k](x, s));
    sprite('shark', 640, 460, (x, w, h) => paintShark(x, w, h, 0)); sprite('shark_blur', 640, 460, (x, w, h) => paintShark(x, w, h, 9));
    sprite('sharkS', 900, 380, (x, w, h) => paintSharkSide(x, w, h, 0)); sprite('sharkS_blur', 900, 380, (x, w, h) => paintSharkSide(x, w, h, 10));
    sprite('wreck', 960, 520, (x, w, h) => paintWreck(x, w, h));
    sprite('lev', 900, 560, (x, w, h) => paintLev(x, w, h, 0)); sprite('lev_blur', 900, 560, (x, w, h) => paintLev(x, w, h, 12));
  }

  // pick an item for a cell
  function pickItem(b, r) {
    let tot = 0; for (const it of b.items) tot += it[1]; let t = r * tot; for (const it of b.items) { t -= it[1]; if (t <= 0) return it[0]; } return b.items[0][0];
  }
  const variants = { kelp: 2, kelp2: 2, stalag: 2, ice: 2, arch: 2, bulb: 3, jelly: 3, crystal: 3, tube: 3 };
  const spr = (k, v) => C[k + (variants[k] ? (v % variants[k]) : '')];

  // ---------------------------------------------------------------- the whole scene outside the window
  function scene(room) {
    const w = room.world; randomizeBiomes(w.seed); const o = room.out, ctx = o.ctx, Wc = o.w, Hc = o.h, depth = w.depth, t = room.t, b = biomeAt(depth), kx = o.kx;
    const lamp = w.lightLevel, vis = w.visRange, amb = 0.85 * (1 - smooth(0, 650, depth));
    // ---- water
    const k = smooth(0, 700, depth), top = [lerp(3, 0, k) + b.tint[0] * 0.5, lerp(32, 3, k) + b.tint[1] * 0.5, lerp(50, 6, k) + b.tint[2] * 0.5], bot = [lerp(1, 0, k) + b.tint[0] * 0.25, lerp(11, 1, k) + b.tint[1] * 0.25, lerp(20, 3, k) + b.tint[2] * 0.25];
    let g = ctx.createLinearGradient(0, 0, 0, Hc); g.addColorStop(0, `rgb(${top.map(Math.round)})`); g.addColorStop(1, `rgb(${bot.map(Math.round)})`);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, Wc, Hc);
    // ---- sea floor: a dark plane with scrolling ridges, so that moving forward is felt
    const yH = room._proj(0, 0, 120)[1];
    g = ctx.createLinearGradient(0, yH, 0, Hc); g.addColorStop(0, rgba(b.seabed, 0)); g.addColorStop(0.35, rgba(b.seabed, 0.5)); g.addColorStop(1, rgba(b.seabed.map((c) => c * 0.35), 0.95));
    ctx.fillStyle = g; ctx.fillRect(0, yH, Wc, Hc - yH);
    const travel = w.travel, sx = w.shipX;
    ctx.fillStyle = '#000'; for (let iz = Math.floor((travel + 6) / 6); iz * 6 - travel < 100; iz++) { const Z = iz * 6 - travel; if (Z < 5) continue; const y = room._proj(0, FLOOR, Z)[1], a = clamp(1 - Z / 100, 0, 1) * 0.35 * (hash(iz, 1) > 0.4 ? 1 : 0.4); ctx.globalAlpha = a; ctx.fillRect(0, y, Wc, Math.max(1, 90 / Z)); }
    ctx.globalAlpha = 1;
    // ---- trench walls (dark silhouettes left and right)
    const seed = Math.floor(depth / 60); ctx.fillStyle = 'rgba(0,0,0,0.5)';
    for (const side of [-1, 1]) { ctx.beginPath(); const x0 = side < 0 ? 0 : Wc; ctx.moveTo(x0, 0);
      for (let i = 0; i <= 12; i++) { const yy = i / 12 * Hc, rr2 = Math.abs(Math.sin(seed * 12.9898 + i * 4.1 + side)), wx = Wc * (0.05 + 0.06 * rr2) * (1 + 0.5 * i / 12); ctx.lineTo(x0 + (side < 0 ? wx : -wx), yy); }
      ctx.lineTo(x0, Hc); ctx.closePath(); ctx.fill(); }
    // ---- scenery cells
    const items = [], CZ = 9, CX = 11;
    for (let iz = Math.floor((travel + 5) / CZ); iz * CZ - travel < 96; iz++) {
      const Zc = iz * CZ - travel, lim = Math.max(14, Math.min(Zc, 100) * 1.45 + 10);
      for (let ix = Math.floor((sx - lim) / CX); ix <= Math.ceil((sx + lim) / CX); ix++) {
        if (hash(iz, ix, 1) > b.dens) continue;
        const X = ix * CX + hash(iz, ix, 2) * CX, Z = Zc + hash(iz, ix, 3) * CZ, rel = X - sx;
        if (Z < 4 || (Math.abs(rel) < 5.5 && Z < 50)) continue;
        const type = pickItem(b, hash(iz, ix, 4)); items.push({ type, X: rel, Z, v: Math.floor(hash(iz, ix, 5) * 3), s: 0.75 + 0.6 * hash(iz, ix, 6) });
      }
    }
    // zone scenery (hot vents / cold ice) is placed at the zone centre
    const spd = Math.max(5, w.speed * (w.F.buoy ? w.buoyF : 1));
    for (const z of w.zones || []) {
      const dd = z.d - depth, Z0 = dd * VC / spd; if (Z0 > 95 || Z0 < -20) continue;
      for (let i = 0; i < 6; i++) { const a = hash(i, Math.round(z.d), 9), Z = Z0 + (hash(i, Math.round(z.d), 3) - 0.5) * 22;
        if (Z < 3) continue; items.push({ type: z.hot ? 'vent' : 'ice', X: z.x - sx + (hash(i, Math.round(z.d), 5) - 0.5) * 36 + (a < 0.5 ? -9 : 9) * 0, Z, v: i, s: 0.8 + 0.5 * a, zone: true }); }
    }
    items.sort((a, c) => c.Z - a.Z);
    for (const it of items) {
      const d = DEF[it.type], im = spr(it.type, it.v); if (!im) continue;
      const wm = d[0] * it.s, hm = d[1] * it.s, Y = d[2] === 'floor' ? FLOOR : (hash(Math.round(it.X * 3), Math.round(it.Z), 8) * 5 - 2.5) + (it.type === 'jelly' ? Math.sin(t * 0.7 + it.X) * 0.6 : 0);
      const p = room._proj(it.X, Y, it.Z), wpx = room.warp.R * (wm / it.Z) * kx, hpx = room.warp.R * (hm / it.Z) * kx;
      if (wpx < 2 || p[0] < -wpx || p[0] > Wc + wpx) continue;
      const lit = clamp(1.1 - it.Z / vis, 0, 1) * (lamp > 0 ? 1 : 0), fog = clamp(Math.max(lit, amb * (1 - it.Z / 100)) * 1.0, 0, 1), glow = d[3] ? clamp(1 - it.Z / 105, 0, 1) : 0;
      const sway = (it.type === 'kelp' || it.type === 'kelp2' || it.type === 'tube') ? Math.sin(t * 0.8 + it.X * 0.7) * 0.05 : 0;
      const x0 = p[0] - wpx / 2, y0 = d[2] === 'floor' ? p[1] - hpx : p[1] - hpx / 2;
      ctx.save(); if (sway) { ctx.translate(p[0], p[1]); ctx.rotate(sway); ctx.translate(-p[0], -p[1]); }
      // non-glowing parts are only seen in lamp light or sunlight; glowing parts shine by themselves
      if (d[3]) { ctx.globalAlpha = Math.max(fog, glow * 0.9); } else ctx.globalAlpha = fog;
      if (ctx.globalAlpha > 0.02) ctx.drawImage(im, x0, y0, wpx, hpx);
      if (d[3] && glow > 0.05) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glow * (0.18 + 0.1 * Math.sin(t * 2 + it.X)); const gc = d[3], gr = ctx.createRadialGradient(p[0], p[1] - hpx * 0.45, 0, p[0], p[1] - hpx * 0.45, wpx * 1.4); gr.addColorStop(0, rgba(gc, 1)); gr.addColorStop(1, rgba(gc, 0)); ctx.fillStyle = gr; ctx.fillRect(p[0] - wpx * 1.4, p[1] - hpx * 0.45 - wpx * 1.4, wpx * 2.8, wpx * 2.8); ctx.globalCompositeOperation = 'source-over'; }
      ctx.restore();
      if (it.type === 'vent' && glow > 0.1) { ctx.globalCompositeOperation = 'lighter'; for (let q = 0; q < 6; q++) { const f = ((t * 0.5 + q / 6 + it.X) % 1), py = p[1] - hpx * (0.95 + f * 1.4), px = p[0] + Math.sin(t * 2 + q) * wpx * 0.12; ctx.globalAlpha = glow * 0.3 * (1 - f); ctx.fillStyle = '#ff8a40'; ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, wpx * 0.05 * (0.6 + f)), 0, TAU); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // ---- hot / cold zone: the whole window takes on the colour of the water around you
    if (Math.abs(w.zoneHeat) > 0.5) {
      const a = clamp(Math.abs(w.zoneHeat) / 22, 0, 1), hot = w.zoneHeat > 0;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.28 * a; ctx.fillStyle = hot ? '#ff5a18' : '#7ad0ff'; ctx.fillRect(0, 0, Wc, Hc); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (hot) { ctx.strokeStyle = 'rgba(255,200,120,0.18)'; ctx.lineWidth = 3; for (let i = 0; i < 14; i++) { const yy = (i / 14) * Hc, ph = t * 3 + i; ctx.beginPath(); for (let xx = 0; xx <= Wc; xx += 48) ctx.lineTo(xx, yy + Math.sin(xx * 0.02 + ph) * 5 * a); ctx.stroke(); } }
      else { const fr = ctx.createRadialGradient(Wc / 2, Hc / 2, Hc * 0.35, Wc / 2, Hc / 2, Hc * 0.95); fr.addColorStop(0, 'rgba(200,240,255,0)'); fr.addColorStop(1, `rgba(220,248,255,${0.55 * a})`); ctx.fillStyle = fr; ctx.fillRect(0, 0, Wc, Hc); }
    }
    // ---- biome glow + lamp beam
    const L = lamp * (0.8 + 0.2 * Math.sin(t * 40) * (w.fuse ? 0 : 1));
    if (L > 0.01) { ctx.globalCompositeOperation = 'lighter'; const cx = Wc / 2, cy = Hc * 0.55, wd = w.S.lightWidth, bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Wc * 0.42 * wd * (0.5 + 0.5 * w.S.lightRange / 1.3));
      bg.addColorStop(0, `rgba(255,240,190,${0.5 * L})`); bg.addColorStop(0.45, `rgba(130,200,210,${0.2 * L})`); bg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(0, 0, Wc, Hc); ctx.globalCompositeOperation = 'source-over'; }
    // ---- marine snow (only moves with the sub)
    ctx.fillStyle = '#bcd';
    for (const s of room.snow) { const p = room._proj(s.x - sx, s.y, s.z), vv = clamp(1 - s.z / vis, 0.06, 1) * (0.25 + 0.75 * Math.max(L, amb)), r = Math.max(0.7, 24 / s.z); ctx.globalAlpha = 0.5 * vv; ctx.fillRect(p[0], p[1], r, r); }
    ctx.globalAlpha = 1;
    // ---- ambient sea life (fish schools, jellyfish, mantas, whales, squid...)
    Wildlife.update(room, w, room.dtLast || 0.016); Wildlife.draw(room, ctx, w, vis, t, b, amb);
    // ---- debris and samples, far to near
    const objs = [];
    for (const d of w.debris) objs.push({ z: d.z, d, k: 'd' }); for (const s of w.samples) if (!s.got) objs.push({ z: s.z, s, k: 's' }); for (const wr of w.wrecks) objs.push({ z: wr.z, wr, k: 'w' });
    objs.sort((a, c) => c.z - a.z);
    for (const it of objs) {
      if (it.z < 0.8) continue;
      if (it.k === 'd') { const d = it.d, v2 = clamp(1.15 - it.z / vis, 0, 1), br = Math.max(v2, it.z < 6 ? 0.35 : 0); if (br > 0.02) room._sprite(ctx, d.kind, d.x - sx, d.y, it.z, d.r, br, d.rot); }
      else if (it.k === 'w') drawWreck(room, ctx, it.wr, it.z, vis, t);
      else drawSampleOut(room, ctx, it.s, it.z, vis, t);
    }
    // ---- creatures
    const c = w.creature; if (c.state !== 'none') drawShark(room, ctx, c, vis, t);
    const lv = w.lev; if (lv.state !== 'none') drawLeviathan(room, ctx, lv, vis, t);
    // ---- sea conditions: current streaks, sediment haze
    drawSea(room, ctx, w, Wc, Hc, t);
    // ---- THE NULL
    const gl = w.gl; if (gl.state === 'approach' || gl.state === 'charge' || gl.state === 'flee') drawNull(room, ctx, gl, vis, t);
    if (gl.state === 'swallowed' || gl.state === 'spit') drawNullInside(room, ctx, w, gl, Wc, Hc, t);
    // ---- biome title when entering a new biome
    if (room.biomeName !== b.name) { room.biomeName = b.name; if (room.app.say) room.app.say('ENTERING: ' + b.name, 4); }
  }


  // ---------------------------------------------------------------- sea conditions
  function drawSea(room, ctx, w, Wc, Hc, t) {
    if (Math.abs(w.curV) > 0.3) {                                   // current: streaks sliding sideways
      const sp = w.curV, a = clamp(Math.abs(sp) / 5, 0, 1); ctx.strokeStyle = 'rgba(190,225,240,0.55)'; ctx.lineWidth = 2;
      for (let i = 0; i < 46; i++) { const y = hash(i, 11) * Hc, len = 40 + hash(i, 12) * 140, x0 = ((hash(i, 13) * Wc * 1.4 + t * sp * 70 * (0.5 + hash(i, 14)) + Wc * 4) % (Wc * 1.4)) - Wc * 0.2; ctx.globalAlpha = a * (0.1 + 0.25 * hash(i, 15)); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + Math.sign(sp) * len, y + Math.sin(t + i) * 4); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (w.ventHeat > 0.4) {                                          // hydrothermal vents: the water glows orange and shimmers
      const k = clamp(w.ventHeat / 11, 0, 1); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22 * k; ctx.fillStyle = '#ff5a18'; ctx.fillRect(0, 0, Wc, Hc);
      const g = ctx.createLinearGradient(0, Hc * 0.5, 0, Hc); g.addColorStop(0, 'rgba(255,120,40,0)'); g.addColorStop(1, `rgba(255,110,30,${0.45 * k})`); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, Hc * 0.5, Wc, Hc * 0.5);
      ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = `rgba(255,210,150,${0.16 * k})`; ctx.lineWidth = 3; for (let i = 0; i < 12; i++) { const yy = (i / 12) * Hc, ph = t * 3 + i; ctx.beginPath(); for (let xx = 0; xx <= Wc; xx += 48) ctx.lineTo(xx, yy + Math.sin(xx * 0.02 + ph) * 6 * k); ctx.stroke(); }
      for (let i = 0; i < 4; i++) { const Z = 14 + ((i * 19 - w.travel * 1.0) % 76 + 76) % 76, X = (i % 2 ? -1 : 1) * (6 + hash(i, 61) * 9), im = spr('vent', i % 3); if (!im) continue; const p = room._proj(X, FLOOR, Z), wp = room.warp.R * (7 / Z) * room.out.kx, hp = wp * im.height / im.width; ctx.globalAlpha = clamp(1 - Z / 90, 0, 1) * k; ctx.drawImage(im, p[0] - wp / 2, p[1] - hp, wp, hp); }
      ctx.globalAlpha = 1;
    }
    if (w.silt > 0.02) {                                            // sediment cloud: a brown murk with drifting grit
      const k = w.silt; ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createRadialGradient(Wc / 2, Hc * 0.55, Hc * 0.1, Wc / 2, Hc * 0.55, Hc * 0.95); g.addColorStop(0, `rgba(96,78,52,${0.55 * k})`); g.addColorStop(1, `rgba(60,48,32,${0.86 * k})`); ctx.fillStyle = g; ctx.fillRect(0, 0, Wc, Hc);
      ctx.fillStyle = 'rgba(190,160,115,0.7)'; for (let i = 0; i < 90; i++) { const x = ((hash(i, 21) * Wc + t * 22 * (0.4 + hash(i, 22))) % Wc), y = ((hash(i, 23) * Hc + t * 10 * hash(i, 24)) % Hc), r = 1 + hash(i, 25) * 3; ctx.globalAlpha = 0.35 * k * hash(i, 26); ctx.fillRect(x, y, r, r); }
      ctx.globalAlpha = 1;
    }
  }
  // THE NULL seen through the window: a fish far too big for the picture, flickering in and out as if the image could not hold it
  const tintCache = {};
  function tinted(img, col, key) { if (tintCache[key]) return tintCache[key]; const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return (tintCache[key] = c); }
  function drawNull(room, ctx, g, vis, t) {
    const Z = Math.max(g.z, 3), body = C.shark; if (!body) return;
    const wpx = room.warp.R * (74 / Z) * room.out.kx, hpx = wpx * body.height / body.width, p = room._proj(g.x - room.world.shipX, -1.2 + Math.sin(t * 0.7) * 0.2, Z), fl = g.state === 'flee';
    const vis2 = clamp(1.2 - Z / 120, 0.25, 1), jit = Math.sin(t * 47) * Math.sin(t * 13) > 0.55, red = tinted(body, '#ff2020', 'nr'), cyan = tinted(body, '#20e8ff', 'nc');
    ctx.save(); ctx.translate(p[0], p[1]); ctx.globalCompositeOperation = 'lighter';
    const off = wpx * (0.012 + (jit ? 0.05 : 0) * Math.random());
    ctx.globalAlpha = 0.5 * vis2; ctx.drawImage(red, -wpx / 2 - off, -hpx / 2, wpx, hpx); ctx.drawImage(cyan, -wpx / 2 + off, -hpx / 2, wpx, hpx);
    ctx.globalCompositeOperation = 'source-over'; const N = 22;                                // body drawn in strips, a few of them torn sideways
    for (let i = 0; i < N; i++) { const sy = i / N * body.height, sh = body.height / N, ty = -hpx / 2 + i / N * hpx, torn = (Math.sin(t * 19 + i * 3.7) > 0.86 || (jit && i % 5 === 0)) ? (Math.sin(i * 9.1 + t * 60) * wpx * 0.12) : 0;
      ctx.globalAlpha = vis2 * (Math.sin(t * 31 + i * 1.3) > 0.93 ? 0.25 : 1); ctx.drawImage(body, 0, sy, body.width, sh + 1, -wpx / 2 + torn, ty, wpx, hpx / N + 1); }
    ctx.globalCompositeOperation = 'lighter';                                                    // eyes: a ring of red points that appear and disappear
    for (let i = 0; i < 9; i++) { if (Math.sin(t * (3 + i) + i * 2.3) < -0.2) continue; const ex = (i - 4) * wpx * 0.075, ey = -hpx * (0.1 + 0.05 * Math.sin(i * 1.9)), er = Math.max(2, wpx * 0.012), gr = ctx.createRadialGradient(ex, ey, 0, ex, ey, er * 5); gr.addColorStop(0, 'rgba(255,60,40,1)'); gr.addColorStop(0.3, 'rgba(255,20,20,0.6)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); ctx.globalAlpha = vis2; ctx.fillStyle = gr; ctx.fillRect(ex - er * 5, ey - er * 5, er * 10, er * 10); }
    if (g.state === 'charge') { ctx.globalCompositeOperation = 'source-over'; const open = clamp((34 - g.z) / 20, 0, 1); ctx.globalAlpha = 0.95; ctx.fillStyle = '#020005'; ctx.beginPath(); ctx.ellipse(0, hpx * 0.16, wpx * 0.3 * open, hpx * 0.2 * open, 0, 0, TAU); ctx.fill(); }
    ctx.restore(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (jit) { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, Math.random() * room.out.h, room.out.w, 3 + Math.random() * 12); }
  }
  // inside the mouth: a red throat sliding past, rings of teeth and static; the white-out when it spits
  function drawNullInside(room, ctx, w, g, Wc, Hc, t) {
    const spit = g.state === 'spit', k = spit ? clamp(g.t / 0.5, 0, 1) : 1, cx = Wc / 2, cy = Hc * 0.55;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Wc * 0.75); bg.addColorStop(0, '#12020a'); bg.addColorStop(0.35, '#5a0d1c'); bg.addColorStop(1, '#1c0208'); ctx.fillStyle = bg; ctx.fillRect(0, 0, Wc, Hc);
    for (let i = 0; i < 14; i++) { const f = ((t * 0.45 * (spit ? 4 : 1) + i / 14) % 1), r = 20 + f * f * Wc * 0.9; ctx.strokeStyle = `rgba(${150 + 60 * f},${30 + 20 * f},${50},${0.5 * f})`; ctx.lineWidth = 3 + f * 18; ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.62, 0, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = 'rgba(235,225,215,0.92)'; for (const sd of [-1, 1]) for (let i = 0; i < 15; i++) { const f = (i + 0.5) / 15, x = Wc * f, y = sd < 0 ? Hc * (0.05 + 0.1 * Math.sin(f * Math.PI)) : Hc * (0.95 - 0.1 * Math.sin(f * Math.PI)), tl = Hc * (0.1 + 0.08 * hash(i, 31)); ctx.beginPath(); ctx.moveTo(x - 22, y); ctx.lineTo(x + 22, y); ctx.lineTo(x + Math.sin(t * 2 + i) * 6, y - sd * -tl); ctx.fill(); }
    ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 40; i++) { const x = (hash(i, 41) * Wc + Math.sin(t * 40 + i) * 30), y = (hash(i, 42) * Hc + t * 90 * hash(i, 43)) % Hc; ctx.globalAlpha = 0.5 * hash(i, 44); ctx.fillStyle = Math.random() < 0.5 ? '#ff3a2a' : '#30e0ff'; ctx.fillRect(x, y, 8 + hash(i, 45) * 70, 2); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const prog = clamp(g.heavyT / 2.2, 0, 1); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(Wc * 0.3, Hc * 0.88, Wc * 0.4, 14); ctx.fillStyle = '#7dff9a'; ctx.fillRect(Wc * 0.3 + 2, Hc * 0.88 + 2, (Wc * 0.4 - 4) * prog, 10);
    if (spit) { ctx.globalAlpha = 1 - k * 0.0; ctx.fillStyle = `rgba(255,255,255,${1 - clamp((g.t - 0.5) / 1.5, 0, 1)})`; ctx.fillRect(0, 0, Wc, Hc); }
    ctx.globalAlpha = 1;
  }
  function drawSampleOut(room, ctx, s, Z, vis, t) {
    const im = C['smp_' + s.kind]; if (!im) return; const p = room._proj(s.x - room.world.shipX, s.y + Math.sin(t * 1.4 + s.x) * 0.15, Z), px = room.warp.R * (2.4 / Math.max(Z, 1.5)) * room.out.kx;
    if (px < 3) return; const a = clamp(1.3 - Z / 90, 0.3, 1);
    ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], px * 0.9); gr.addColorStop(0, 'rgba(255,230,120,0.55)'); gr.addColorStop(0.5, 'rgba(255,200,80,0.18)'); gr.addColorStop(1, 'rgba(255,200,80,0)'); ctx.globalAlpha = a * (0.7 + 0.3 * Math.sin(t * 4 + s.x)); ctx.fillStyle = gr; ctx.fillRect(p[0] - px, p[1] - px, px * 2, px * 2);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(Math.sin(t * 0.9 + s.rot) * 0.25); ctx.drawImage(im, -px / 2, -px / 2, px, px); ctx.restore(); ctx.globalAlpha = 1;
  }

  // the shark: first a long dark side silhouette cruising in the murk, then it turns head-on; the jaws open while it winds up
  function drawShark(room, ctx, c, vis, t) {
    const Z = Math.max(c.z, 1.6), far = clamp((Z - 14) / 60, 0, 1), shake = c.state === 'windup' ? (Math.random() - 0.5) * 0.12 : 0;
    const lit = clamp(1.15 - Z / (vis + 8), 0.4, 1) * clamp(1.15 - Z / 95, 0, 1), turn = smooth(30, 17, Z), side = 1 - turn, dir = c.dir || 1;
    const hc = room._proj(c.x + shake, -0.2, Z), hw = room.warp.R * (34 / Z) * room.out.kx;
    // a pale haze behind it, so that the silhouette reads against the murk
    ctx.globalCompositeOperation = 'lighter'; const hz = ctx.createRadialGradient(hc[0], hc[1], 0, hc[0], hc[1], hw * 0.55); hz.addColorStop(0, `rgba(80,150,180,${0.3 * lit})`); hz.addColorStop(1, 'rgba(70,130,160,0)'); ctx.fillStyle = hz; ctx.fillRect(hc[0] - hw * 0.6, hc[1] - hw * 0.6, hw * 1.2, hw * 1.2); ctx.globalCompositeOperation = 'source-over';
    if (side > 0.02) {                                              // side silhouette swimming toward the middle
      const off = dir * clamp((Z - 16) * 0.55, 0, 30), p = room._proj(c.x + off + shake, -0.4 + Math.sin(t * 0.9) * 0.2, Z), im = C.sharkS, bl = C.sharkS_blur, wpx = room.warp.R * (17 / Z) * room.out.kx, hpx = wpx * im.height / im.width;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(dir > 0 ? 1 : -1, 1); ctx.rotate(Math.sin(t * 1.1) * 0.03);
      ctx.globalAlpha = lit * side; ctx.drawImage(bl, -wpx / 2, -hpx / 2, wpx, hpx); ctx.globalAlpha = lit * side * (1 - far * 0.4); ctx.drawImage(im, -wpx / 2, -hpx / 2, wpx, hpx); ctx.restore();
    }
    if (turn > 0.02) {
      const body = C.shark, blur = C.shark_blur, p = room._proj(c.x + shake, -0.2 + Math.sin(t * 0.9) * 0.15, Z), wpx = room.warp.R * (11 / Z) * room.out.kx, hpx = wpx * body.height / body.width;
      ctx.save(); ctx.translate(p[0], p[1]);
      ctx.globalAlpha = lit * turn; ctx.drawImage(blur, -wpx / 2, -hpx / 2, wpx, hpx); ctx.globalAlpha = lit * turn * (1 - far * 0.8); ctx.drawImage(body, -wpx / 2, -hpx / 2, wpx, hpx);
      const open = c.state === 'windup' ? clamp(1 - c.windup / (room.world.cfg.windup || 3), 0, 1) : 0;
      if (open > 0.02) { const mw = wpx * 0.2, mh = hpx * 0.2 * open; ctx.globalAlpha = lit; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, hpx * 0.12, mw, mh, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e8efe6'; for (let i = 0; i < 18; i++) { const a = (i / 17) * Math.PI, tx = Math.cos(a) * mw * 0.95, ty = hpx * 0.12 + Math.sin(a) * mh * 0.95, tl = hpx * 0.032 * (0.5 + 0.5 * open); ctx.beginPath(); ctx.moveTo(tx - wpx * 0.004, ty); ctx.lineTo(tx + wpx * 0.004, ty); ctx.lineTo(tx * 0.97, ty + tl); ctx.fill(); } }
      ctx.globalCompositeOperation = 'lighter'; const er = Math.max(2, wpx * 0.02), ea = clamp(1.2 - Z / 70, 0.35, 1) * (c.state === 'windup' ? 1 : 0.8) * turn;
      for (const sd of [-1, 1]) { const ex = sd * wpx * 0.17, ey = -hpx * 0.07, gr = ctx.createRadialGradient(ex, ey, 0, ex, ey, er * 4); gr.addColorStop(0, `rgba(255,70,40,${ea})`); gr.addColorStop(0.3, `rgba(255,30,20,${ea * 0.5})`); gr.addColorStop(1, 'rgba(255,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(ex - er * 4, ey - er * 4, er * 8, er * 8); }
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  // the leviathan: an enormous angler with a swinging lure; the lure light is the first thing you see
  function drawLeviathan(room, ctx, c, vis, t) {
    const Z = Math.max(c.z, 2.2), body = C.lev, blur = C.lev_blur, far = clamp((Z - 18) / 70, 0, 1), wob = Math.sin(t * 0.6) * 0.3;
    const p = room._proj(c.x + wob, -0.2, Z), wpx = room.warp.R * (24 / Z) * room.out.kx, hpx = wpx * body.height / body.width, la = clamp(1.25 - Z / 110, 0, 1), flee = c.state === 'flee';
    ctx.save(); ctx.translate(p[0], p[1]);
    // lure: stalk arcs up and forward, the glowing bulb sways
    const lx = Math.sin(t * 1.3) * wpx * 0.05, lyy = -hpx * 0.62 + Math.cos(t * 1.7) * hpx * 0.01;
    ctx.globalAlpha = la * 0.95; ctx.drawImage(blur, -wpx / 2, -hpx / 2 + hpx * 0.02, wpx, hpx); ctx.globalAlpha = la * (1 - far * 0.85); ctx.drawImage(body, -wpx / 2, -hpx / 2 + hpx * 0.02, wpx, hpx);
    ctx.globalAlpha = la; ctx.strokeStyle = '#07101a'; ctx.lineWidth = Math.max(2, wpx * 0.012); ctx.beginPath(); ctx.moveTo(0, -hpx * 0.34); ctx.quadraticCurveTo(lx * 0.6, -hpx * 0.8, lx, lyy); ctx.stroke();
    const flick = c.state === 'windup' ? 0.6 + 0.4 * Math.sin(t * 24) : 0.75 + 0.25 * Math.sin(t * 3.2);
    ctx.globalCompositeOperation = 'lighter'; const lr = Math.max(4, wpx * 0.07), gr = ctx.createRadialGradient(lx, lyy, 0, lx, lyy, lr * 5); gr.addColorStop(0, `rgba(210,255,240,${flick})`); gr.addColorStop(0.15, `rgba(90,255,210,${flick * 0.8})`); gr.addColorStop(0.5, `rgba(40,200,255,${flick * 0.28})`); gr.addColorStop(1, 'rgba(0,100,200,0)');
    ctx.globalAlpha = la; ctx.fillStyle = gr; ctx.fillRect(lx - lr * 5, lyy - lr * 5, lr * 10, lr * 10);
    for (const sd of [-1, 1]) { const ex = sd * wpx * 0.14, ey = -hpx * 0.03, er = Math.max(2, wpx * 0.012), g2 = ctx.createRadialGradient(ex, ey, 0, ex, ey, er * 4); g2.addColorStop(0, `rgba(230,240,255,${la})`); g2.addColorStop(1, 'rgba(120,160,255,0)'); ctx.fillStyle = g2; ctx.fillRect(ex - er * 4, ey - er * 4, er * 8, er * 8); }
    if (flee) { ctx.globalAlpha = 0.35; const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, wpx * 0.5); fg.addColorStop(0, 'rgba(220,255,245,0.8)'); fg.addColorStop(1, 'rgba(220,255,245,0)'); ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, wpx * 0.5, 0, TAU); ctx.fill(); }
    ctx.restore(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  return { init, scene, biomeAt, randomizeBiomes, BIOMES, sample: (k) => C['smp_' + k], shark: () => C.shark, lev: () => C.lev, sprite: (k) => C[k], hash, SAMPLE_PAINT, SAMPLE_KINDS: Object.keys(SAMPLE_PAINT) };
})();
