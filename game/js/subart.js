/* subart.js - the facility's submersible picture really CHANGES when you fit an upgrade.
   1) paint(): a canvas that starts from the real render of the sub and re-works its own pixels: hull upgrades re-skin the pressure hull
      (titanium, carbon weave, ceramic tiles, riveted plate, extra ribs, gaskets, sensors), a bigger cylinder / ballast tank is the real tank scaled up,
      insulation wraps the body. Because it edits the picture itself, the lighting and shading of the original stay.
   2) render(): bolt-on hardware (dishes, lamps, bottles, fins ...) as small shaded SVG pieces in the sub's own rust / steel colours,
      each one at a fixed mount point of its component. No icons, no labels. Selling an upgrade removes it again. */
'use strict';
const SubArt = (() => {
  // ------------------------------------------------------------------------------------------- geometry of the three renders (1920 x 1080)
  const GEO = {
    side: { sphere: [650, 405, 182, 206], body: [[830, 228], [1340, 228], [1482, 300], [1482, 520], [1340, 560], [830, 560]], tanksO: [865, 305, 400, 225], tankG: [755, 565, 510, 145], joint: [822, 400, 20, 196], studs: [[560, 300], [620, 250], [700, 270]] },
    front: { sphere: [815, 500, 215, 215], body: [[960, 330], [1250, 320], [1290, 560], [1010, 640]], tanksO: [1085, 395, 225, 230], tankG: [835, 610, 340, 150], joint: [1018, 470, 30, 190], studs: [[720, 330], [800, 300], [900, 340]] },
    top: { sphere: [1260, 335, 175, 205], body: [[590, 170], [1090, 170], [1090, 500], [590, 500]], tanksO: [695, 75, 360, 100], tankG: [695, 495, 360, 100], joint: [1088, 335, 20, 200], studs: [[1180, 220], [1250, 190], [1330, 230]] },
  };
  // mount points of the bolt-on parts: [x, y, w, h, axis] (three cells along the axis; more upgrades simply get narrower cells)
  const R = {
    side:  { temp: [1050, 70, 300, 150, 'x'], oxygen: [880, 235, 380, 70, 'x'], lights: [500, 420, 290, 120, 'x'], horn: [520, 100, 320, 110, 'x'], maint: [520, 580, 330, 100, 'x'], buoy: [800, 650, 460, 80, 'x'] },
    front: { temp: [930, 170, 330, 140, 'x'], oxygen: [1180, 330, 200, 70, 'x'], lights: [520, 570, 330, 140, 'x'], horn: [610, 140, 330, 140, 'x'], maint: [560, 720, 330, 180, 'x'], buoy: [860, 760, 340, 110, 'x'] },
    top:   { temp: [590, 225, 280, 225, 'x'], oxygen: [700, 85, 340, 70, 'x'], lights: [1320, 420, 150, 150, 'y'], horn: [1190, 285, 260, 120, 'x'], maint: [1380, 110, 280, 110, 'x'], buoy: [700, 515, 340, 80, 'x'] },
  };
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (h, k) => { const c = hex(h).map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))))); return `rgb(${c})`; };
  const K = { steel: '#7f90a2', rust: '#b8793f', brass: '#d1a24e', dark: '#202c36', olive: '#6e7a4a', cu: '#c8844a', ice: '#9cc4e0' };

  // ------------------------------------------------------------------------------------------- 1. canvas: change the sub itself
  let tmp = null;
  const copyOf = (cv) => { if (!tmp) tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height; tmp.getContext('2d').drawImage(cv, 0, 0); return tmp; };
  const pat = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  function hullPath(ctx, g, withTanks) {
    ctx.beginPath(); ctx.ellipse(g.sphere[0], g.sphere[1], g.sphere[2], g.sphere[3], 0, 0, Math.PI * 2);
    ctx.moveTo(g.body[0][0], g.body[0][1]); for (const p of g.body.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath();
  }
  function reskin(cv, g, filter, overlay) {
    const ctx = cv.getContext('2d'), src = copyOf(cv); ctx.save(); hullPath(ctx, g); ctx.clip(); ctx.filter = filter; ctx.drawImage(src, 0, 0); ctx.filter = 'none';
    if (overlay) overlay(ctx, g); ctx.restore();
  }
  const MAT = {
    h_ti(cv, g) { reskin(cv, g, 'saturate(0.22) brightness(1.2) contrast(1.06)', (x) => { x.globalCompositeOperation = 'soft-light'; x.fillStyle = 'rgba(150,190,235,0.55)'; x.fillRect(0, 0, 1920, 1080); x.globalCompositeOperation = 'source-over';
      x.strokeStyle = 'rgba(235,245,255,0.35)'; x.lineWidth = 2; const [cx, cy, rx, ry] = g.sphere; for (let i = -3; i <= 3; i++) { x.beginPath(); x.ellipse(cx, cy, rx * 1.02, Math.abs(i) * ry * 0.3 + 2, 0, 0, Math.PI); x.stroke(); } }); },
    h_cf(cv, g) { const w = pat(16, 16, (x) => { x.fillStyle = '#808080'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#4a4a4a'; for (let i = 0; i < 16; i += 8) for (let j = 0; j < 16; j += 8) { x.fillRect(i + ((j / 8) % 2) * 0, j, 4, 8); x.fillStyle = '#b8b8b8'; x.fillRect(i + 4, j, 4, 8); x.fillStyle = '#4a4a4a'; } });
      reskin(cv, g, 'grayscale(1) brightness(0.42) contrast(1.35)', (x) => { x.globalCompositeOperation = 'overlay'; x.fillStyle = x.createPattern(w, 'repeat'); x.globalAlpha = 0.9; x.fillRect(0, 0, 1920, 1080); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }); },
    h_ceramic(cv, g) { const t = pat(44, 38, (x) => { x.fillStyle = '#808080'; x.fillRect(0, 0, 44, 38); x.strokeStyle = '#3a3a3a'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(11, 0); x.lineTo(0, 19); x.lineTo(11, 38); x.moveTo(33, 0); x.lineTo(44, 19); x.lineTo(33, 38); x.moveTo(11, 0); x.lineTo(33, 0); x.moveTo(11, 38); x.lineTo(33, 38); x.moveTo(11, 19); x.lineTo(0, 19); x.moveTo(33, 19); x.lineTo(44, 19); x.stroke(); });
      reskin(cv, g, 'saturate(0.15) brightness(1.65) sepia(0.2) contrast(0.95)', (x) => { x.globalCompositeOperation = 'multiply'; x.fillStyle = x.createPattern(t, 'repeat'); x.globalAlpha = 0.8; x.fillRect(0, 0, 1920, 1080); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }); },
    h_steel(cv, g) { reskin(cv, g, 'brightness(0.86) contrast(1.12) saturate(0.8)', (x) => { const [cx, cy, rx, ry] = g.sphere; x.lineWidth = 3; for (let i = -2; i <= 2; i++) { const yy = cy + i * ry * 0.36; x.strokeStyle = 'rgba(10,14,20,0.55)'; x.beginPath(); x.ellipse(cx, yy, rx * 1.01, ry * 0.1, 0, 0, Math.PI); x.stroke();
        for (let k = 0; k < 14; k++) { const a = (k + 0.5) / 14 * Math.PI, px = cx + Math.cos(a) * rx * 0.96, py = yy + Math.sin(a) * ry * 0.1; x.fillStyle = 'rgba(0,0,0,0.5)'; x.beginPath(); x.arc(px + 1.5, py + 2, 3.6, 0, 6.3); x.fill(); x.fillStyle = 'rgba(225,230,235,0.9)'; x.beginPath(); x.arc(px, py, 3.2, 0, 6.3); x.fill(); } } }); },
    h_ribs(cv, g) { const ctx = cv.getContext('2d'); ctx.save(); hullPath(ctx, g); ctx.clip(); const [cx, cy, rx, ry] = g.sphere;
      for (const f of [-0.45, 0.42]) { const yy = cy + f * ry; ctx.lineWidth = 15; const gr = ctx.createLinearGradient(0, yy - 12, 0, yy + 12); gr.addColorStop(0, '#3a4654'); gr.addColorStop(0.5, '#9fb0c2'); gr.addColorStop(1, '#2a3440'); ctx.strokeStyle = gr; ctx.beginPath(); ctx.ellipse(cx, yy, rx * 1.01, ry * 0.15, 0, 0.02, Math.PI - 0.02); ctx.stroke(); }
      const xs = g.body.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), ys = g.body.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), horiz = x1 - x0 >= y1 - y0;
      if (horiz) for (const t of [0.28, 0.46, 0.64]) { const xx = x0 + (x1 - x0) * t, gr = ctx.createLinearGradient(xx - 13, 0, xx + 13, 0); gr.addColorStop(0, '#26303a'); gr.addColorStop(0.5, '#a6b6c6'); gr.addColorStop(1, '#2c3844'); ctx.fillStyle = gr; ctx.fillRect(xx - 13, y0, 26, y1 - y0); }
      ctx.restore(); },
    h_seal(cv, g) { const ctx = cv.getContext('2d'), [cx, cy, rx, ry] = g.joint; ctx.save(); for (const [w, c] of [[20, '#4a2a14'], [14, '#c8844a'], [5, '#f0c890']]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke(); } ctx.restore(); },
    h_mon(cv, g) { const ctx = cv.getContext('2d'); for (const [x, y] of g.studs) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(x + 3, y + 5, 15, 0, 6.3); ctx.fill(); const gr = ctx.createRadialGradient(x - 4, y - 5, 1, x, y, 15); gr.addColorStop(0, '#dbe6ee'); gr.addColorStop(0.5, '#6f8296'); gr.addColorStop(1, '#27323e'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, 14, 0, 6.3); ctx.fill(); ctx.fillStyle = '#5be0a0'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 6.3); ctx.fill(); } },
    t_insul(cv, g) { const ctx = cv.getContext('2d'), src = copyOf(cv); const xs = g.body.map((p) => p[0]), ys = g.body.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      ctx.save(); hullPath(ctx, g); ctx.clip(); const bx = x1 - x0 >= y1 - y0 ? [x0 + (x1 - x0) * 0.1, y0, (x1 - x0) * 0.13, y1 - y0] : [x0, y0 + (y1 - y0) * 0.1, x1 - x0, (y1 - y0) * 0.13];
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(232,190,80,0.9)'; ctx.fillRect(...bx); ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(90,60,10,0.6)'; ctx.lineWidth = 3; for (let i = 1; i < 6; i++) { ctx.beginPath(); if (bx[2] < bx[3]) { ctx.moveTo(bx[0], bx[1] + bx[3] * i / 6); ctx.lineTo(bx[0] + bx[2], bx[1] + bx[3] * i / 6); } else { ctx.moveTo(bx[0] + bx[2] * i / 6, bx[1]); ctx.lineTo(bx[0] + bx[2] * i / 6, bx[1] + bx[3]); } ctx.stroke(); } ctx.restore(); },
  };
  // a real tank, scaled up
  function bigger(cv, img, r, k) { const ctx = cv.getContext('2d'), [x, y, w, h] = r, cx = x + w / 2, cy = y + h / 2, nw = w * k, nh = h * (1 + (k - 1) * 1.3);
    const c = document.createElement('canvas'); c.width = nw; c.height = nh; const t = c.getContext('2d'); t.drawImage(img, x, y, w, h, 0, 0, nw, nh);
    const m = document.createElement('canvas'); m.width = nw; m.height = nh; const mx = m.getContext('2d'); mx.filter = 'blur(9px)'; mx.fillStyle = '#fff'; mx.beginPath(); mx.roundRect ? mx.roundRect(14, 14, nw - 28, nh - 28, 22) : mx.rect(14, 14, nw - 28, nh - 28); mx.fill();
    t.globalCompositeOperation = 'destination-in'; t.drawImage(m, 0, 0); ctx.drawImage(c, cx - nw / 2, cy - nh / 2); }
  function paint(cv, view, installed, img) {
    cv.width = 1920; cv.height = 1080; const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, 1920, 1080); const g = GEO[view], has = (id) => Object.values(installed).some((l) => l.includes(id));
    if (has('o_cyl')) bigger(cv, img, g.tanksO, 1.1); if (has('b_big')) bigger(cv, img, g.tankG, 1.12);
    for (const id of ['h_steel', 'h_ti', 'h_cf', 'h_ceramic', 'h_ribs', 't_insul', 'h_seal', 'h_mon']) if (has(id)) MAT[id](cv, g);
  }

  // ------------------------------------------------------------------------------------------- 2. bolt-on hardware (SVG, shaded)
  let defs = [], gid = 0;
  const grad = (c, vertical = true) => { const id = 'g' + (++gid); defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}"><stop offset="0" stop-color="${mix(c, 0.38)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, -0.55)}"/></linearGradient>`); return `url(#${id})`; };
  const edge = `stroke="#10171d" stroke-width="3" stroke-linejoin="round"`;
  const cylH = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2.2}" fill="${grad(c)}" ${edge}/>`;
  const cylV = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2.2}" fill="${grad(c, false)}" ${edge}/>`;
  const box = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${grad(c)}" ${edge}/>${bolt(x + 7, y + 7)}${bolt(x + w - 7, y + 7)}${bolt(x + 7, y + h - 7)}${bolt(x + w - 7, y + h - 7)}`;
  const bolt = (x, y) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#cdd5db" stroke="#10171d" stroke-width="1"/>`;
  const band = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" ${edge}/>`;
  const lens = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r * 2.4}" fill="${c}" opacity=".22"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${grad(c)}" ${edge}/><circle cx="${cx - r * 0.3}" cy="${cy - r * 0.3}" r="${r * 0.3}" fill="#fff" opacity=".7"/>`;
  const fins = (x, y, w, h, n, c) => { let s = box(x, y, w, h, K.dark); for (let i = 0; i < n; i++) s += `<rect x="${x + 6 + i * (w - 12) / n}" y="${y + 5}" width="${(w - 12) / n - 3}" height="${h - 10}" fill="${grad(c, false)}"/>`; return s; };
  const pipe = (d, c, w = 9) => `<path d="${d}" fill="none" stroke="#10171d" stroke-width="${w + 4}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="${w * 0.25}" stroke-linecap="round" transform="translate(0,-${w * 0.25})"/>`;
  const dish = (cx, cy, r, c) => `<rect x="${cx - 6}" y="${cy}" width="12" height="${r * 0.9}" fill="${grad(K.steel, false)}" ${edge}/><path d="M${cx - r} ${cy - r * 0.1}A${r} ${r * 0.8} 0 0 0 ${cx + r} ${cy - r * 0.1}Z" fill="${grad(c)}" ${edge}/><circle cx="${cx}" cy="${cy - r * 0.5}" r="${r * 0.12}" fill="#e8eef2" ${edge}/>`;
  const dome = (cx, cy, r, c) => `<path d="M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}Z" fill="${grad(c)}" ${edge}/>`;
  const DRAW = {
    t_radar: (x, y, w, h, cx, cy) => dish(cx, cy - h * 0.1, Math.min(w, h) * 0.42, K.steel),
    t_radar2: (x, y, w, h, cx, cy) => dish(cx, cy - h * 0.05, Math.min(w, h) * 0.34, K.brass),
    t_exch: (x, y, w, h) => fins(x + w * 0.1, y + h * 0.25, w * 0.8, h * 0.5, 7, K.ice),
    t_buffer: (x, y, w, h, cx, cy) => cylV(cx - 22, y + h * 0.1, 44, h * 0.8, '#8aa2b6') + band(cx - 22, cy - 4, 44, 8, K.dark),
    t_heater: (x, y, w, h, cx, cy) => pipe(`M${x + 14} ${cy}q${w * 0.07} ${-h * 0.35} ${w * 0.14} 0t${w * 0.14} 0t${w * 0.14} 0t${w * 0.14} 0t${w * 0.14} 0`, K.cu, 8),
    t_auto: (x, y, w, h, cx, cy) => box(cx - 36, cy - 28, 72, 56, K.dark) + lens(cx - 14, cy, 6, '#76d68a') + lens(cx + 14, cy, 6, '#e8b84a'),
    t_wreck: (x, y, w, h, cx, cy) => dome(cx, cy + 18, 38, '#5f7f96') + `<path d="M${cx - 24} ${cy + 18}A24 24 0 0 1 ${cx + 24} ${cy + 18}" fill="none" stroke="#bfe6ff" stroke-width="3" opacity=".7"/>`,
    o_inter: (x, y, w, h) => fins(x + 4, y + h * 0.1, w - 8, h * 0.75, 6, K.ice),
    o_batt: (x, y, w, h, cx, cy) => box(x + 8, y + h * 0.1, w - 16, h * 0.78, '#31506f') + band(x + w * 0.3, y + h * 0.1 - 7, 10, 8, K.brass) + band(x + w * 0.62, y + h * 0.1 - 7, 10, 8, K.brass),
    o_scrub: (x, y, w, h, cx, cy) => cylV(cx - 18, y + 2, 36, h - 4, '#5e8a63') + band(cx - 18, cy - 10, 36, 5, K.dark) + band(cx - 18, cy + 8, 36, 5, K.dark),
    o_reserve: (x, y, w, h, cx, cy) => cylH(x + 6, y + h * 0.08, w - 12, h * 0.8, K.rust) + band(x + w * 0.3, y + h * 0.08, 8, h * 0.8, '#d8b878') + band(x + w * 0.7, y + h * 0.08, 8, h * 0.8, '#d8b878'),
    o_reg: (x, y, w, h, cx, cy) => `<rect x="${cx - 4}" y="${cy}" width="8" height="${h * 0.4}" fill="${grad(K.steel, false)}" ${edge}/><circle cx="${cx}" cy="${cy - 6}" r="22" fill="${grad('#c9d3da')}" ${edge}/><circle cx="${cx}" cy="${cy - 6}" r="15" fill="#f2f5f4"/><line x1="${cx}" y1="${cy - 6}" x2="${cx + 9}" y2="${cy - 14}" stroke="#c0392b" stroke-width="3"/>`,
    l_led: (x, y, w, h, cx, cy) => box(cx - 38, cy - 38, 76, 76, K.dark) + [0, 1, 2].map((i) => [0, 1, 2].map((j) => lens(cx - 20 + i * 20, cy - 20 + j * 20, 6, '#fff0b0')).join('')).join(''),
    l_wide: (x, y, w, h, cx, cy) => `<path d="M${cx - 24} ${cy - 22}L${cx + 36} ${cy - 44}L${cx + 36} ${cy + 44}L${cx - 24} ${cy + 22}Z" fill="${grad(K.steel)}" ${edge}/>` + lens(cx - 2, cy, 12, '#fff0b0'),
    l_surge: (x, y, w, h, cx, cy) => box(cx - 40, cy - 24, 80, 48, '#5a3a32') + band(cx - 24, cy - 6, 14, 12, K.brass) + band(cx + 10, cy - 6, 14, 12, K.brass),
    l_backup: (x, y, w, h, cx, cy) => cylH(cx - 34, cy - 24, 68, 48, K.steel) + lens(cx + 30, cy, 13, '#ffe9a0'),
    l_survey: (x, y, w, h, cx, cy) => cylH(cx - 34, cy - 24, 68, 48, '#59557a') + lens(cx + 30, cy, 13, '#b78cf0'),
    l_sink: (x, y, w, h) => fins(x + 8, y + h * 0.3, w - 16, h * 0.5, 8, K.steel),
    e_dia: (x, y, w, h, cx, cy) => `<circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) * 0.34}" fill="${grad('#b9c4cc')}" ${edge}/><circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) * 0.22}" fill="#1c262e"/><circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) * 0.1}" fill="${grad(K.steel)}"/>`,
    e_air: (x, y, w, h, cx, cy) => cylH(x + 8, cy - 24, w - 16, 48, '#6f8fae') + band(x + w * 0.5, cy - 24, 7, 48, K.dark),
    e_tube: (x, y, w, h, cx, cy) => pipe(`M${x + 8} ${cy + 24}H${x + w * 0.6}a30 30 0 0 0 0-60H${x + w * 0.3}`, K.brass, 14),
    e_rein: (x, y, w, h) => box(x + 12, y + 16, w - 24, h - 32, '#5c6873') + `<line x1="${x + 12}" y1="${y + 16}" x2="${x + w - 12}" y2="${y + h - 16}" stroke="#10171d" stroke-width="4"/>`,
    e_cone: (x, y, w, h, cx, cy) => `<path d="M${x + 10} ${cy - 16}L${x + w - 10} ${cy - h * 0.4}L${x + w - 10} ${cy + h * 0.4}L${x + 10} ${cy + 16}Z" fill="${grad('#6a7a48', false)}" ${edge}/><ellipse cx="${x + w - 10}" cy="${cy}" rx="12" ry="${h * 0.4}" fill="#1b2412" ${edge}/>`,
    m_torque: (x, y, w, h, cx, cy) => `<line x1="${x + 18}" y1="${cy + 18}" x2="${x + w - 26}" y2="${cy - 18}" stroke="#10171d" stroke-width="22" stroke-linecap="round"/><line x1="${x + 18}" y1="${cy + 18}" x2="${x + w - 26}" y2="${cy - 18}" stroke="#b9c3ca" stroke-width="15" stroke-linecap="round"/><circle cx="${x + w - 26}" cy="${cy - 18}" r="19" fill="${grad('#b9c3ca')}" ${edge}/><circle cx="${x + w - 26}" cy="${cy - 18}" r="8" fill="#10171d"/>`,
    m_ratchet: (x, y, w, h, cx, cy) => `<line x1="${x + 18}" y1="${cy + 12}" x2="${x + w - 36}" y2="${cy - 12}" stroke="#10171d" stroke-width="18" stroke-linecap="round"/><line x1="${x + 18}" y1="${cy + 12}" x2="${x + w - 36}" y2="${cy - 12}" stroke="${K.rust}" stroke-width="11" stroke-linecap="round"/><circle cx="${x + w - 36}" cy="${cy - 12}" r="21" fill="${grad(K.steel)}" ${edge}/>`,
    m_fuses: (x, y, w, h, cx, cy) => box(cx - 40, cy - 28, 80, 56, '#8a6a2e') + `<rect x="${cx - 26}" y="${cy - 4}" width="52" height="8" fill="#e8dcc0"/>`,
    m_scan: (x, y, w, h, cx, cy) => box(cx - 46, cy - 30, 92, 60, K.dark) + `<rect x="${cx - 36}" y="${cy - 20}" width="72" height="34" rx="3" fill="#0c2a1c"/><path d="M${cx - 30} ${cy + 4}l12-14 12 18 14-22 12 14 10-6" fill="none" stroke="#5be0a0" stroke-width="3"/>`,
    m_arm: (x, y, w, h, cx, cy) => pipe(`M${x + 14} ${cy + 30}L${x + w * 0.45} ${cy - 10}L${x + w - 34} ${cy + 12}`, K.steel, 11) + `<circle cx="${x + w * 0.45}" cy="${cy - 10}" r="9" fill="${grad(K.brass)}" ${edge}/>` + pipe(`M${x + w - 34} ${cy + 12}l22-16M${x + w - 34} ${cy + 12}l22 18`, K.brass, 6),
    m_patch: (x, y, w, h, cx, cy) => box(cx - 38, cy - 30, 76, 60, K.olive) + band(cx - 38, cy - 4, 76, 8, '#2c3320'),
    b_heater: (x, y, w, h, cx, cy) => DRAW.t_heater(x, y, w, h, cx, cy),
    b_hx: (x, y, w, h) => fins(x + 10, y + h * 0.2, w - 20, h * 0.6, 8, '#7fcfc0'),
    b_wall: (x, y, w, h) => [0.18, 0.5, 0.82].map((t) => band(x + w * t - 7, y + h * 0.1, 14, h * 0.78, '#9aa8b4')).join(''),
    b_relief: (x, y, w, h, cx, cy) => cylV(cx - 8, cy - 4, 16, h * 0.5, K.steel) + `<path d="M${cx - 24} ${cy - 4}h48l-9-24h-30z" fill="${grad('#b0392b')}" ${edge}/>`,
    b_fins: (x, y, w, h, cx, cy) => `<path d="M${x + 14} ${y + h * 0.9}Q${cx} ${y - 4} ${x + w - 14} ${y + h * 0.9}L${x + w - 50} ${y + h * 0.9}Q${cx} ${y + h * 0.45} ${x + 50} ${y + h * 0.9}Z" fill="${grad('#4f8f84')}" ${edge}/>`,
    b_pods: (x, y, w, h, cx, cy) => `<ellipse cx="${cx}" cy="${cy}" rx="${w * 0.34}" ry="${h * 0.34}" fill="${grad(K.rust)}" ${edge}/>` + band(cx - 5, cy - h * 0.34, 10, h * 0.68, '#d8b878'),
    b_damp: (x, y, w, h, cx, cy) => { let p = `M${cx} ${y + 6}`; for (let i = 0; i < 6; i++) p += `l${i % 2 ? -18 : 18} ${(h - 14) / 6}`; return pipe(p, '#c9d2d8', 6) + band(cx - 26, y - 4, 52, 8, K.dark) + band(cx - 26, y + h - 6, 52, 8, K.dark); },
  };
  function render(view, installed, fresh) {
    defs = []; gid = 0; let s = '';
    const regs = R[view];
    for (const cid in regs) {
      const [rx, ry, rw, rh, ax] = regs[cid], list = (installed[cid] || []).filter((id) => DRAW[id]), nn = Math.max(3, list.length);
      list.forEach((id, k) => {
        const cw = ax === 'x' ? rw / nn : rw, ch = ax === 'x' ? rh : rh / nn, x = rx + (ax === 'x' ? k * cw : 0), y = ry + (ax === 'y' ? k * ch : 0), u = UPG[id];
        s += `<g class="mod ${fresh && fresh.has(id) ? 'fresh' : ''}"><title>${COMP[cid].name.toUpperCase()}: ${u.name} - ${u.stat}</title>${DRAW[id](x, y, cw, ch, x + cw / 2, y + ch / 2, view)}</g>`;
      });
    }
    return `<defs>${defs.join('')}</defs>${s}`;
  }
  return { render, paint, DRAW };
})();
