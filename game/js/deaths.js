/* deaths.js - a short animation for every way to die (flood, implosion, no air, heat, cold, shark, leviathan).
   They are drawn on a transparent canvas laid over the game, so the control room is still visible underneath at first. */
'use strict';
const Deaths = (() => {
  const W = 1280, H = 720; let cv = null, ctx = null, raf = 0, running = false;
  const rnd = makeRng(1234), cracks = [], frost = [];
  const ease = (x) => x * x * (3 - 2 * x);
  function buildCracks() {
    cracks.length = 0; const r = makeRng(99);
    for (let i = 0; i < 16; i++) { const a = r() * TAU, pts = [[W / 2 + (r() - 0.5) * 60, H / 2 + (r() - 0.5) * 60]]; let ang = a, x = pts[0][0], y = pts[0][1];
      for (let k = 0; k < 14; k++) { ang += (r() - 0.5) * 0.7; const l = 30 + r() * 60; x += Math.cos(ang) * l; y += Math.sin(ang) * l; pts.push([x, y]); } cracks.push(pts); }
  }
  function buildFrost() {
    frost.length = 0; const r = makeRng(7);
    for (let i = 0; i < 70; i++) { const edge = Math.floor(r() * 4), p = r(); let x = edge === 0 ? p * W : edge === 1 ? W : edge === 2 ? p * W : 0, y = edge === 0 ? 0 : edge === 1 ? p * H : edge === 2 ? H : p * H; const ang0 = Math.atan2(H / 2 - y, W / 2 - x);
      const branches = []; let bx = x, by = y, ang = ang0; for (let k = 0; k < 9; k++) { ang += (r() - 0.5) * 0.6; const l = 24 + r() * 40; branches.push([bx, by, bx + Math.cos(ang) * l, by + Math.sin(ang) * l]); bx += Math.cos(ang) * l; by += Math.sin(ang) * l; if (r() < 0.5) { const a2 = ang + (r() < 0.5 ? 1 : -1) * 0.9; branches.push([bx, by, bx + Math.cos(a2) * l * 0.7, by + Math.sin(a2) * l * 0.7]); } }
      frost.push(branches); }
  }
  function black(a) { ctx.fillStyle = `rgba(0,0,0,${clamp(a, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
  const ANIM = {
    hull(t, d) {                                                  // the hull cracks and the cabin floods
      const k = ease(clamp((t - 0.3) / 2.2, 0, 1)); const top = H - k * (H + 40);
      const g = ctx.createLinearGradient(0, top, 0, H); g.addColorStop(0, 'rgba(120,190,220,0.85)'); g.addColorStop(0.2, 'rgba(18,70,100,0.94)'); g.addColorStop(1, 'rgba(2,20,36,0.98)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, top); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, top + Math.sin(x * 0.02 + t * 6) * 10); ctx.lineTo(W, H); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 40; i++) { const bx = (i * 97) % W, by = H - ((t * 260 + i * 53) % (H * 0.9)); if (by > top) { ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 4), 0, TAU); ctx.fill(); } }
      if (t < 0.5) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; for (const c of cracks.slice(0, 8)) { ctx.beginPath(); c.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); } }
      black((t - 2.6) / 0.8);
    },
    pressure(t, d) {                                              // cracks race across the window, then everything goes white
      const k = clamp(t / 1.3, 0, 1); ctx.lineCap = 'round';
      for (const c of cracks) { const n = Math.floor(k * (c.length - 1)); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); for (let i = 0; i <= n; i++) i ? ctx.lineTo(c[i][0], c[i][1]) : ctx.moveTo(c[i][0], c[i][1]); ctx.stroke(); }
      ctx.fillStyle = `rgba(255,255,255,${0.1 * k})`; ctx.fillRect(0, 0, W, H);
      if (t > 1.3) { const f = clamp((t - 1.3) / 0.12, 0, 1); ctx.fillStyle = `rgba(255,255,255,${f})`; ctx.fillRect(0, 0, W, H); }
      if (t > 1.6) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - 1.6) / 1.0, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
    },
    oxygen(t, d) {                                                // tunnel vision with a failing heartbeat
      const beat = Math.max(0, Math.sin(t * (7 - t * 1.3))) ** 6, R = lerp(0.95, 0.06, ease(clamp(t / 3.0, 0, 1))) * W * 0.6 * (1 + 0.04 * beat);
      const g = ctx.createRadialGradient(W / 2, H / 2, R * 0.2, W / 2, H / 2, R); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.7, 'rgba(40,0,0,0.55)'); g.addColorStop(1, `rgba(0,0,0,1)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.fillStyle = `rgba(0,0,0,1)`; // outside the radius is black
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H / 2, R, 0, TAU, true); ctx.clip('evenodd'); ctx.fillRect(0, 0, W, H); ctx.restore();
      ctx.fillStyle = `rgba(120,0,0,${0.18 * beat + 0.1 * t / 3})`; ctx.fillRect(0, 0, W, H); black((t - 2.8) / 0.5);
    },
    heat(t, d) {                                                  // red shimmering air, the screen whites out
      const k = clamp(t / 2.6, 0, 1); const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.95); g.addColorStop(0, `rgba(255,120,30,${0.12 * k})`); g.addColorStop(1, `rgba(220,20,0,${0.75 * k})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = `rgba(255,220,150,${0.22 * k})`; ctx.lineWidth = 4;
      for (let i = 0; i < 18; i++) { const yy = i / 18 * H; ctx.beginPath(); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, yy + Math.sin(x * 0.015 + t * 7 + i) * 12 * k); ctx.stroke(); }
      ctx.fillStyle = `rgba(255,255,230,${clamp((t - 2.1) / 0.8, 0, 1) * 0.9})`; ctx.fillRect(0, 0, W, H); black((t - 2.8) / 0.6);
    },
    cold(t, d) {                                                  // frost grows in from the edges, breath fogs the glass
      const k = clamp(t / 2.6, 0, 1); ctx.fillStyle = `rgba(150,205,255,${0.28 * k})`; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, H * 0.95); g.addColorStop(0, 'rgba(230,250,255,0)'); g.addColorStop(1, `rgba(235,250,255,${0.85 * k})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255,255,255,${0.85})`; ctx.lineWidth = 2; for (const br of frost) { const n = Math.floor(k * br.length); ctx.beginPath(); for (let i = 0; i < n; i++) { ctx.moveTo(br[i][0], br[i][1]); ctx.lineTo(br[i][2], br[i][3]); } ctx.stroke(); }
      black((t - 2.8) / 0.6);
    },
    creature(t, d) {                                              // the shark fills the window and its jaws open
      const k = ease(clamp(t / 0.9, 0, 1)), body = Art.shark(); if (!body) return; const s = lerp(0.5, 2.3, k), w = W * s, h = w * body.height / body.width, sh = t > 0.9 ? (rnd() - 0.5) * 12 : 0;
      black(0.6 * k); ctx.save(); ctx.translate(W / 2 + sh, H / 2 + 40 + sh); ctx.drawImage(body, -w / 2, -h / 2, w, h);
      const open = ease(clamp((t - 0.5) / 0.6, 0, 1)), mw = w * 0.2, mh = h * 0.24 * open; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, h * 0.12, mw, mh, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#eef3ec'; for (let i = 0; i < 26; i++) { const a = (i / 25) * TAU, tx = Math.cos(a) * mw * 0.97, ty = h * 0.12 + Math.sin(a) * mh * 0.97, tl = h * 0.035 * open; ctx.beginPath(); ctx.moveTo(tx - 5, ty); ctx.lineTo(tx + 5, ty); ctx.lineTo(tx * 0.9, ty + (Math.sin(a) > 0 ? -tl : tl)); ctx.fill(); }
      ctx.globalCompositeOperation = 'lighter'; for (const sd of [-1, 1]) { const ex = sd * w * 0.17, ey = -h * 0.07, gr = ctx.createRadialGradient(ex, ey, 0, ex, ey, w * 0.05); gr.addColorStop(0, 'rgba(255,80,50,1)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(ex - w * 0.05, ey - w * 0.05, w * 0.1, w * 0.1); }
      ctx.restore(); ctx.globalCompositeOperation = 'source-over'; if (t > 1.5) black((t - 1.5) / 0.4); if (t > 1.3 && t < 1.45) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(0, 0, W, H); }
    },
    leviathan(t, d) {                                             // JUMPSCARE: the angler lunges out of the dark, fills the window, the jaws slam shut
      const body = Art.lev(), k = ease(clamp(t / 0.55, 0, 1)), shake = t > 0.5 ? (rnd() - 0.5) * 26 * Math.max(0, 1 - (t - 0.5) / 1.4) : 0;
      black(0.75 * k);
      if (body) { const s2 = lerp(0.35, 3.1, k * k), w = W * s2, h = w * body.height / body.width; ctx.save(); ctx.translate(W / 2 + shake, H * 0.55 + shake * 0.6); ctx.drawImage(body, -w / 2, -h / 2, w, h); ctx.restore(); }
      const f = 0.6 + 0.4 * Math.sin(t * 40); ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(W / 2, H * 0.3, 0, W / 2, H * 0.3, lerp(60, 520, k)); gr.addColorStop(0, `rgba(220,255,245,${f})`); gr.addColorStop(0.35, `rgba(90,255,210,${0.45 * f})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      const jk = ease(clamp((t - 0.7) / 0.5, 0, 1));                                   // upper and lower jaw slam together
      for (const sd of [-1, 1]) { const gy = sd < 0 ? 0 : H, edge = gy + sd * H * 0.5 * (1 - jk) * 0 ; ctx.save(); ctx.translate(0, sd * (1 - jk) * H * 0.55);
        const g = ctx.createLinearGradient(0, gy, 0, gy + sd * H * 0.56); g.addColorStop(0, '#020406'); g.addColorStop(1, '#0d1a22'); ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(-40, gy); ctx.lineTo(W + 40, gy); ctx.lineTo(W + 40, gy + sd * H * 0.4); ctx.bezierCurveTo(W * 0.8, gy + sd * H * 0.56, W * 0.2, gy + sd * H * 0.56, -40, gy + sd * H * 0.4); ctx.fill();
        ctx.fillStyle = '#e6eeea'; for (let i = 0; i < 20; i++) { const tx = 30 + i * (W - 60) / 19, ty = gy + sd * (H * 0.4 + Math.sin(i / 19 * Math.PI) * H * 0.1), tl = H * (0.16 + 0.08 * ((i * 7) % 5) / 5); ctx.beginPath(); ctx.moveTo(tx - 16, ty - sd * 8); ctx.lineTo(tx + 16, ty - sd * 8); ctx.lineTo(tx, ty - sd * tl); ctx.fill(); }
        ctx.restore(); }
      if (t > 0.45 && t < 0.58) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(0, 0, W, H); }           // the flash of the first sight
      if (t > 1.15 && t < 1.25) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(0, 0, W, H); }           // the jaws hit
      if (t > 1.5) black((t - 1.5) / 0.6);
    },
  };
  ANIM.glitch = function (t, d) {                                 // the Null digests the sub: the picture breaks up and dies
    const k = clamp(t / (d * 0.85), 0, 1); ctx.fillStyle = `rgba(60,0,10,${0.6 * k})`; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { const y = rnd() * H, h = 4 + rnd() * 60, dx = (rnd() - 0.5) * 220 * k; ctx.fillStyle = rnd() < 0.5 ? `rgba(255,40,30,${0.5 * k})` : `rgba(30,230,255,${0.4 * k})`; ctx.fillRect(dx, y, W, h * 0.2); ctx.fillStyle = `rgba(0,0,0,${0.8 * k})`; ctx.fillRect(dx * 0.4, y + 6, W, h * 0.35); }
    black((t - d * 0.7) / (d * 0.3));
  };
  ANIM.temp_hot = ANIM.heat; ANIM.temp_cold = ANIM.cold;
  const LEN = { hull: 3.4, pressure: 2.6, oxygen: 3.3, heat: 3.4, cold: 3.4, creature: 2.1, leviathan: 2.6, glitch: 3.0 };
  function play(reason, el, done) {
    cv = el; ctx = cv.getContext('2d'); cv.width = W; cv.height = H; cv.style.display = 'block'; buildCracks(); buildFrost(); running = true;
    const fn = ANIM[reason] || ANIM.hull, len = LEN[reason] || 3, t0 = performance.now();
    if (reason === 'oxygen') { Sound.play('gasp', { vol: 0.9 }); for (let i = 0; i < 7; i++) setTimeout(() => Sound.thump(0.5 - i * 0.04, 70 - i * 4), 300 + i * (500 + i * 60)); }
    else if (reason === 'heat') Sound.play('sizzle', { vol: 0.8 }); else if (reason === 'cold') Sound.play('ice', { vol: 0.8 });
    else if (reason === 'hull') Sound.play('impact', { vol: 1, rate: 0.6 });
    else if (reason === 'glitch') { Sound.glitch(1, 1.2); Sound.play('sting', { vol: 1, rate: 0.6 }); setTimeout(() => Sound.glitch(0.8, 0.8), 900); }
    else if (reason === 'leviathan') { Sound.play('lev_roar', { vol: 1 }); Sound.play('sting', { vol: 1 }); setTimeout(() => Sound.play('impact', { vol: 1, rate: 0.5 }), 1150); }
    const loop = (now) => { if (!running) return; const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H); fn(t, len); if (t >= len) { running = false; done && done(); return; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); if (cv) { cv.style.display = 'none'; if (ctx) ctx.clearRect(0, 0, W, H); } }
  return { play, stop, LEN, get running() { return running; } };
})();
