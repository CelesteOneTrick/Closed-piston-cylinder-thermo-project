/* wildlife.js - harmless ambient sea life that makes the trench feel alive: fish schools, drifting jellyfish, manta rays, whales far
   away, glowing lanternfish, squid and plankton. They are only scenery (no collisions); what shows up depends on the depth.
   Everything is drawn with canvas paths, so there are no extra image files. */
'use strict';
const Wildlife = (() => {
  const KINDS = {  // [kind, weight shallow (<2500 m), mid (<6000 m), deep]
    school: [5, 2, 0.3], jelly: [2, 4, 2], manta: [1.2, 0.8, 0.2], whale: [0.7, 0.5, 0.3], lantern: [0.2, 2, 3], squid: [0, 0.8, 1.6], turtle: [1, 0, 0], eel: [0.2, 0.8, 1.2],
  };
  const SIZE = { school: 9, jelly: 3.2, manta: 8, whale: 34, lantern: 6, squid: 7, turtle: 3, eel: 12 };
  const st = { list: [], timer: 1, last: -1, call: 40 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (d) => { const col = d < 2500 ? 1 : d < 6000 ? 2 : 3; let tot = 0; for (const k in KINDS) tot += KINDS[k][col - 1]; let r = Math.random() * tot; for (const k in KINDS) { r -= KINDS[k][col - 1]; if (r <= 0) return k; } return 'jelly'; };
  function reset() { st.list.length = 0; st.timer = 0.5; st.last = -1; st.call = rnd(25, 50); }
  function spawn(w, kind) {
    const side = Math.random() < 0.5 ? -1 : 1, far = kind === 'whale';
    const e = { kind, x: w.shipX + side * rnd(far ? 25 : 6, far ? 70 : 34), y: rnd(-1.8, 2.6), z: far ? rnd(95, 130) : rnd(26, 100), vx: 0, vz: 0, ph: Math.random() * 9, n: 1, size: SIZE[kind] * rnd(0.8, 1.25), dir: -side, seed: Math.random() * 1000 };
    if (kind === 'school') { e.vx = e.dir * rnd(2.5, 5); e.n = 9 + Math.floor(Math.random() * 9); e.y = rnd(-1.5, 2.8); }
    else if (kind === 'jelly') { e.vx = rnd(-0.4, 0.4); e.vy = rnd(-0.3, 0.3); e.y = rnd(-1.8, 3); e.size = SIZE.jelly * rnd(0.7, 1.6); }
    else if (kind === 'manta') { e.vx = e.dir * rnd(1.5, 3); e.y = rnd(0.5, 3.4); }
    else if (kind === 'whale') { e.vx = e.dir * rnd(1.2, 2.2); e.y = rnd(1.2, 4.5); }
    else if (kind === 'lantern') { e.vx = e.dir * rnd(1, 2.4); e.n = 5 + Math.floor(Math.random() * 6); }
    else if (kind === 'squid') { e.vx = e.dir * rnd(0.8, 2); e.y = rnd(-0.5, 3); }
    else if (kind === 'turtle') { e.vx = e.dir * rnd(1, 1.8); e.y = rnd(0.5, 3); }
    else if (kind === 'eel') { e.vx = e.dir * rnd(2, 4); e.y = rnd(-2, 0.4); }
    st.list.push(e);
  }
  function update(room, w, dt) {
    if (dt > 0.2) dt = 0.2; const move = w.moving ? VC : 0;
    st.timer -= dt; const want = w.depth < 2500 ? 9 : w.depth < 6000 ? 8 : 6;
    if (st.timer <= 0) { st.timer = rnd(1.2, 3.2); if (st.list.length < want) spawn(w, pick(w.depth)); }
    for (const e of st.list) {
      e.z -= (move + (e.vz || 0)) * dt; e.x += e.vx * dt; if (e.vy) e.y += e.vy * dt + Math.sin(e.ph + room.t * 0.5) * 0.01; e.ph += dt;
      if (e.kind === 'jelly') { e.y += Math.sin(room.t * 0.9 + e.seed) * 0.004; }
    }
    st.list = st.list.filter((e) => e.z > 3 && e.z < 140 && Math.abs(e.x - w.shipX) < 90 && e.y > -3 && e.y < 6);
    // a far-off whale call now and then
    st.call -= dt; if (st.call <= 0) { st.call = rnd(45, 90); if (Sound.ready && st.list.some((e) => e.kind === 'whale')) Sound.play('sonar', { vol: 0.22, rate: 0.42 }); }
  }
  const px = (room, m, Z) => room.warp.R * (m / Math.max(Z, 2)) * room.out.kx;
  function fish(ctx, x, y, s, dir, wag, col) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.38, 0, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - dir * s * 0.8, y); ctx.lineTo(x - dir * s * 1.6, y - s * (0.5 + wag * 0.2)); ctx.lineTo(x - dir * s * 1.6, y + s * (0.5 - wag * 0.2)); ctx.closePath(); ctx.fill();
  }
  const DRAW = {
    school(room, ctx, e, Z, br, t, b, X, Y) {
      const s = px(room, 0.35, Z), dir = Math.sign(e.vx) || 1, col = `rgb(${Math.round(150 + 60 * br)},${Math.round(185 + 50 * br)},${Math.round(205 + 40 * br)})`;
      for (let i = 0; i < e.n; i++) { const a = e.seed + i * 12.9, ox = Math.sin(a) * e.size * 0.7 + Math.sin(t * 0.7 + a) * 0.5, oy = Math.cos(a * 1.7) * e.size * 0.25 + Math.sin(t * 1.3 + a) * 0.2, oz = Math.sin(a * 3.1) * 3;
        const p = room._proj(X + ox, Y + oy, Z + oz); fish(ctx, p[0], p[1], s, dir, Math.sin(t * 9 + a), col); }
    },
    jelly(room, ctx, e, Z, br, t, b, X, Y) {
      const p = room._proj(X, Y, Z), r = px(room, e.size * 0.5, Z), pulse = 1 + 0.12 * Math.sin(t * 2.2 + e.seed), hue = (e.seed * 37) % 60 + (b.tint[0] > b.tint[1] ? 280 : 170);
      ctx.save(); ctx.translate(p[0], p[1]); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, -r * 0.2, 0, 0, -r * 0.1, r * 1.6); g.addColorStop(0, `hsla(${hue},90%,70%,0.55)`); g.addColorStop(0.5, `hsla(${hue},90%,55%,0.22)`); g.addColorStop(1, `hsla(${hue},90%,50%,0)`); ctx.fillStyle = g; ctx.fillRect(-r * 1.8, -r * 1.8, r * 3.6, r * 3.6);
      ctx.globalAlpha = 0.85; ctx.fillStyle = `hsla(${hue},80%,62%,0.5)`; ctx.beginPath(); ctx.ellipse(0, 0, r * pulse, r * 0.75 / pulse, 0, Math.PI, 0); ctx.quadraticCurveTo(0, r * 0.3, -r * pulse, 0); ctx.fill();
      ctx.strokeStyle = `hsla(${hue},90%,80%,0.55)`; ctx.lineWidth = Math.max(1, r * 0.06); for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.28, r * 0.05); for (let k = 1; k <= 5; k++) ctx.lineTo(i * r * 0.28 + Math.sin(t * 2 + i + k * 0.9 + e.seed) * r * 0.12, r * 0.05 + k * r * 0.34); ctx.stroke(); }
      ctx.restore();
    },
    manta(room, ctx, e, Z, br, t, b, X, Y) {
      const p = room._proj(X, Y, Z), w = px(room, e.size, Z), dir = Math.sign(e.vx) || 1, flap = Math.sin(t * 1.8 + e.seed) * 0.35;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(dir, 1); ctx.fillStyle = `rgba(${10 + 30 * br},${16 + 40 * br},${24 + 50 * br},0.92)`;
      ctx.beginPath(); ctx.moveTo(w * 0.5, 0); ctx.quadraticCurveTo(w * 0.1, -w * (0.22 + flap * 0.4), -w * 0.5, -w * (0.04 + flap * 0.2)); ctx.quadraticCurveTo(-w * 0.12, 0, -w * 0.5, w * (0.04 - flap * 0.2)); ctx.quadraticCurveTo(w * 0.1, w * (0.22 - flap * 0.4), w * 0.5, 0); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1.5, w * 0.012); ctx.beginPath(); ctx.moveTo(-w * 0.1, 0); ctx.quadraticCurveTo(-w * 0.45, w * 0.05, -w * 0.95, w * 0.1 + Math.sin(t * 2 + e.seed) * w * 0.04); ctx.stroke(); ctx.restore();
    },
    whale(room, ctx, e, Z, br, t, b, X, Y) {
      const p = room._proj(X, Y, Z), w = px(room, e.size, Z), dir = Math.sign(e.vx) || 1, bob = Math.sin(t * 0.5 + e.seed) * w * 0.02;
      ctx.save(); ctx.translate(p[0], p[1] + bob); ctx.scale(dir, 1); ctx.globalAlpha = 0.55 * clamp(1.4 - Z / 140, 0.2, 1); ctx.fillStyle = `rgb(${8 + 14 * br},${14 + 20 * br},${24 + 30 * br})`;
      ctx.beginPath(); ctx.moveTo(w * 0.5, 0); ctx.bezierCurveTo(w * 0.4, -w * 0.12, -w * 0.1, -w * 0.13, -w * 0.38, -w * 0.02); ctx.lineTo(-w * 0.5, -w * 0.1 + Math.sin(t * 0.8 + e.seed) * w * 0.02); ctx.lineTo(-w * 0.46, w * 0.02); ctx.lineTo(-w * 0.52, w * 0.1 + Math.sin(t * 0.8 + e.seed) * w * 0.02); ctx.lineTo(-w * 0.36, w * 0.03);
      ctx.bezierCurveTo(-w * 0.1, w * 0.12, w * 0.35, w * 0.1, w * 0.5, 0); ctx.fill(); ctx.beginPath(); ctx.moveTo(w * 0.18, w * 0.07); ctx.lineTo(w * 0.05, w * 0.2); ctx.lineTo(w * 0.1, w * 0.07); ctx.fill(); ctx.restore();
    },
    lantern(room, ctx, e, Z, br, t, b, X, Y) {
      ctx.globalCompositeOperation = 'lighter'; const s = px(room, 0.28, Z), dir = Math.sign(e.vx) || 1;
      for (let i = 0; i < e.n; i++) { const a = e.seed + i * 7.3, p = room._proj(X + Math.sin(a) * e.size * 0.6 + Math.sin(t * 0.6 + a) * 0.4, Y + Math.cos(a * 1.9) * 0.9 + Math.sin(t + a) * 0.15, Z + Math.sin(a * 2.3) * 3);
        ctx.fillStyle = 'rgba(10,22,34,0.9)'; ctx.globalCompositeOperation = 'source-over'; fish(ctx, p[0], p[1], s, dir, Math.sin(t * 8 + a), 'rgba(10,22,34,0.9)'); ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(110,255,230,${0.5 + 0.4 * Math.sin(t * 3 + a + k)})`; ctx.beginPath(); ctx.arc(p[0] - dir * s * (0.5 - k * 0.35), p[1] + s * 0.2, Math.max(0.8, s * 0.12), 0, 6.3); ctx.fill(); } }
      ctx.globalCompositeOperation = 'source-over';
    },
    squid(room, ctx, e, Z, br, t, b, X, Y) {
      const p = room._proj(X, Y, Z), s = px(room, e.size, Z), dir = Math.sign(e.vx) || 1, pulse = Math.sin(t * 1.6 + e.seed);
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(dir, 1); ctx.rotate(-0.15 + pulse * 0.05);
      ctx.fillStyle = `rgba(${70 + 40 * br},${20 + 20 * br},${50 + 30 * br},0.95)`; ctx.beginPath(); ctx.moveTo(s * 0.5, 0); ctx.quadraticCurveTo(s * 0.1, -s * 0.2, -s * 0.2, -s * 0.05); ctx.lineTo(-s * 0.2, s * 0.05); ctx.quadraticCurveTo(s * 0.1, s * 0.2, s * 0.5, 0); ctx.fill();
      ctx.beginPath(); ctx.moveTo(s * 0.42, 0); ctx.lineTo(s * 0.62, -s * 0.16); ctx.lineTo(s * 0.62, s * 0.16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1, s * 0.025); for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(-s * 0.2, i * s * 0.02); ctx.quadraticCurveTo(-s * 0.5, i * s * 0.07 + pulse * s * 0.06, -s * 0.9 - Math.abs(i) * s * 0.04, i * s * 0.12 + Math.sin(t + i) * s * 0.08); ctx.stroke(); }
      ctx.globalCompositeOperation = 'lighter'; for (const k of [-1, 1]) { const gr = ctx.createRadialGradient(s * 0.25, k * s * 0.07, 0, s * 0.25, k * s * 0.07, s * 0.14); gr.addColorStop(0, 'rgba(255,230,120,0.95)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = gr; ctx.fillRect(s * 0.1, k * s * 0.07 - s * 0.14, s * 0.3, s * 0.28); }
      ctx.restore();
    },
    turtle(room, ctx, e, Z, br, t, b, X, Y) {
      const p = room._proj(X, Y, Z), s = px(room, e.size, Z), dir = Math.sign(e.vx) || 1, f = Math.sin(t * 2 + e.seed);
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(dir, 1); ctx.fillStyle = `rgb(${40 + 50 * br},${70 + 70 * br},${40 + 40 * br})`; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.32, s * 0.22, 0, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.36, -s * 0.02, s * 0.1, s * 0.07, 0, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.moveTo(-s * 0.05, s * 0.12); ctx.lineTo(s * 0.2, s * (0.4 + f * 0.1)); ctx.lineTo(s * 0.05, s * 0.18); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-s * 0.05, -s * 0.12); ctx.lineTo(s * 0.2, -s * (0.4 - f * 0.1)); ctx.lineTo(s * 0.05, -s * 0.18); ctx.fill(); ctx.restore();
    },
    eel(room, ctx, e, Z, br, t, b, X, Y) {
      const s = px(room, e.size, Z), dir = Math.sign(e.vx) || 1; ctx.strokeStyle = `rgba(${30 + 60 * br},${50 + 80 * br},${40 + 50 * br},0.95)`; ctx.lineWidth = Math.max(2, s * 0.05); ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i <= 14; i++) { const u = i / 14, p = room._proj(X - dir * (u - 0.5) * e.size, Y + Math.sin(t * 3 + u * 6 + e.seed) * 0.35, Z); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke();
    },
  };
  const GLOWS = { jelly: 1, lantern: 1, squid: 1 };
  function draw(room, ctx, w, vis, t, b, amb) {
    const list = st.list.slice().sort((a, c) => c.z - a.z);
    for (const e of list) {
      const Z = e.z, lit = clamp(1.15 - Z / Math.max(vis, 20), 0, 1), br = Math.max(lit, amb), glow = GLOWS[e.kind] ? 1 : 0;
      if (!glow && br < 0.06) continue;
      const f = glow ? clamp(1.5 - Z / 110, 0.25, 1) : clamp(0.35 + br, 0, 1) * clamp(1.5 - Z / 120, 0, 1); ctx.globalAlpha = f;
      DRAW[e.kind](room, ctx, e, Z, br, t, b, e.x - w.shipX, e.y);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    // glimmering plankton: tiny sparkles that wink in and out
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) { const a = i * 17.31, Z = 8 + (Math.sin(a) * 0.5 + 0.5) * 50, p = room._proj(Math.sin(a * 1.3 + t * 0.07) * 14, Math.cos(a * 2.1) * 2.6 + Math.sin(t * 0.3 + a) * 0.3, Z), tw = Math.max(0, Math.sin(t * 1.5 + a * 3));
      if (tw > 0.2) { ctx.fillStyle = `rgba(${b.tint[0] > b.tint[1] ? '220,150,255' : '120,255,230'},${0.55 * tw})`; const r = Math.max(0.8, 18 / Z); ctx.fillRect(p[0], p[1], r, r); } }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  return { update, draw, reset, st };
})();
