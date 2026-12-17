/* viz.js - drawing helpers and the interactive theory demos.
   PistonDisplay draws the animated piston-cylinder + P-t, T-t, V-t graphs and the P-V diagram; it is used both on the
   control-room wall screen (green CRT style) and inside the upgrade theory panels (lab style). */
'use strict';
const STYLE = {
  crt: { bg: '#031208', fg: '#7dff9a', dim: '#2f8f4d', grid: 'rgba(125,255,154,0.14)', hot: '#ff9a5a', cold: '#6ad0ff', warn: '#ff5a4a', font: FONT_UI },
  lab: { bg: '#0d1317', fg: '#e8efe9', dim: '#7e8d86', grid: 'rgba(255,255,255,0.10)', hot: '#ff8c52', cold: '#62c4ff', warn: '#ff5a4a', font: FONT_UI },
};

function plot(ctx, x, y, w, h, series, o) {
  const st = o.st; ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = st.grid; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x, y + h * i / 4); ctx.lineTo(x + w, y + h * i / 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + w * i / 4, y); ctx.lineTo(x + w * i / 4, y + h); ctx.stroke(); }
  ctx.strokeStyle = st.dim; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const s of series) for (let i = 0; i < s.x.length; i++) { xmin = Math.min(xmin, s.x[i]); xmax = Math.max(xmax, s.x[i]); ymin = Math.min(ymin, s.y[i]); ymax = Math.max(ymax, s.y[i]); }
  if (o.yminForce != null) ymin = Math.min(ymin, o.yminForce); if (o.ymaxForce != null) ymax = Math.max(ymax, o.ymaxForce);
  if (!isFinite(xmin)) { xmin = 0; xmax = 1; ymin = 0; ymax = 1; }
  if (xmax - xmin < 1e-9) xmax = xmin + 1;
  let pad = (ymax - ymin) * 0.12; if (pad < 1e-9) pad = Math.max(Math.abs(ymax) * 0.05, 0.5);
  ymin -= pad; ymax += pad;
  const X = (v) => x + 4 + (v - xmin) / (xmax - xmin) * (w - 8), Y = (v) => y + h - 4 - (v - ymin) / (ymax - ymin) * (h - 8);
  if (o.limit != null && o.limit > ymin && o.limit < ymax) { ctx.strokeStyle = st.warn; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x, Y(o.limit)); ctx.lineTo(x + w, Y(o.limit)); ctx.stroke(); ctx.setLineDash([]); }
  for (const s of series) {
    if (s.ref) { ctx.setLineDash([3, 3]); } ctx.strokeStyle = s.color || st.fg; ctx.lineWidth = s.lw || 2;
    ctx.beginPath(); for (let i = 0; i < s.x.length; i++) { const px = X(s.x[i]), py = Y(s.y[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); ctx.setLineDash([]);
    if (s.dot && s.x.length) { const i = s.x.length - 1; ctx.fillStyle = s.color || st.fg; ctx.beginPath(); ctx.arc(X(s.x[i]), Y(s.y[i]), 3.5, 0, TAU); ctx.fill(); }
  }
  ctx.fillStyle = st.fg; ctx.font = `bold ${o.fs || 12}px ${st.font}`; ctx.textAlign = 'left'; ctx.fillText(o.title, x + 5, y + (o.fs || 12) + 2);
  ctx.fillStyle = st.dim; ctx.font = `${(o.fs || 12) - 1}px ${st.font}`;
  ctx.textAlign = 'right'; ctx.fillText(fmt(ymax, o.dec || 0), x + w - 3, y + (o.fs || 12) + 2 + ((o.fs || 12))); ctx.fillText(fmt(ymin, o.dec || 0), x + w - 3, y + h - 4);
  ctx.textAlign = 'left'; ctx.fillText(o.xl || '', x + 5, y + h - 4);
  ctx.restore();
}

function tempColor(Tk) {                // gas colour from temperature: blue -> amber -> red
  const t = clamp((Tk - 250) / 350, 0, 1);
  const r = Math.round(lerp(60, 255, smooth(0.15, 0.7, t))), g = Math.round(lerp(150, 90, t) * (1 - 0.3 * smooth(0.5, 1, t))), b = Math.round(lerp(255, 40, smooth(0, 0.6, t)));
  return `rgb(${r},${g},${b})`;
}

class PistonDisplay {
  // opts: style 'crt'|'lab'; showGraphs
  constructor(style = 'lab') { this.st = STYLE[style]; this.crt = style === 'crt'; this.H = { t: [], P: [], T: [], V: [] }; this._acc = 0; this.maxPts = 360; this.limitP = null; this.label = ''; }
  record(piston, dt) {
    this._acc += dt; if (this._acc < 0.1) return; this._acc = 0;
    const H = this.H; H.t.push(piston.t); H.P.push(piston.P / 1000); H.T.push(piston.T - 273.15); H.V.push(piston.V * 1000);
    if (H.t.length > this.maxPts) for (const k in H) H[k].shift();
  }
  clear() { for (const k in this.H) this.H[k].length = 0; }
  cylinder(ctx, x, y, w, h, pis, q) {
    const st = this.st, p = pis.p;
    const cx = x + w / 2, cw = Math.min(w * 0.62, 150), top = y + 22, bot = y + h - 40, ch = bot - top;
    const fx = (xx) => bot - (xx / p.Lmax) * ch;           // piston height -> pixel
    const xp = pis.x, py = fx(xp);
    // cylinder walls and gas
    ctx.fillStyle = tempColor(pis.T); ctx.globalAlpha = 0.55; ctx.fillRect(cx - cw / 2, py, cw, bot - py); ctx.globalAlpha = 1;
    // gas molecules (cheap)
    const n = 26, tt = performance.now() / 1000, sp = 0.3 + (pis.T - 250) / 300;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < n; i++) { const fxv = (Math.sin(tt * sp * (1.1 + (i % 5) * 0.37) + i * 2.3) * 0.5 + 0.5), fyv = (Math.sin(tt * sp * (0.9 + (i % 7) * 0.29) + i * 1.7) * 0.5 + 0.5); ctx.fillRect(cx - cw / 2 + 4 + fxv * (cw - 8), py + 4 + fyv * Math.max(bot - py - 8, 1), 2.2, 2.2); }
    ctx.strokeStyle = st.fg; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - cw / 2, top - 8); ctx.lineTo(cx - cw / 2, bot); ctx.lineTo(cx + cw / 2, bot); ctx.lineTo(cx + cw / 2, top - 8); ctx.stroke();
    // stops
    ctx.strokeStyle = st.warn; ctx.lineWidth = 3;
    if (p.stopHi) { const sy = fx(p.xHi); ctx.beginPath(); ctx.moveTo(cx - cw / 2 - 8, sy); ctx.lineTo(cx - cw / 2 + 8, sy); ctx.moveTo(cx + cw / 2 - 8, sy); ctx.lineTo(cx + cw / 2 + 8, sy); ctx.stroke(); }
    if (p.stopLo) { const sy = fx(p.xLo); ctx.strokeStyle = st.cold; ctx.beginPath(); ctx.moveTo(cx - cw / 2 - 8, sy); ctx.lineTo(cx - cw / 2 + 8, sy); ctx.moveTo(cx + cw / 2 - 8, sy); ctx.lineTo(cx + cw / 2 + 8, sy); ctx.stroke(); }
    // piston + rod + load blocks (more load = more blocks)
    ctx.fillStyle = this.crt ? '#1a5a30' : '#9aa7a0'; ctx.fillRect(cx - cw / 2 + 2, py - 9, cw - 4, 9);
    ctx.strokeStyle = st.fg; ctx.lineWidth = 2; ctx.strokeRect(cx - cw / 2 + 2, py - 9, cw - 4, 9);
    const loadF = pis.F, nb = Math.min(5, Math.round(loadF / (q.loadUnit || 5000)));
    ctx.fillStyle = this.crt ? '#2a7a45' : '#c9a24a';
    for (let i = 0; i < nb; i++) { ctx.fillRect(cx - cw / 2 + 12, py - 9 - (i + 1) * 12, cw - 24, 10); }
    // heater / cooler arrows
    if (q.Q > 1) { ctx.fillStyle = st.hot; for (let i = 0; i < 4; i++) { const ax = cx - cw / 2 + 12 + i * (cw - 24) / 3; ctx.beginPath(); ctx.moveTo(ax, bot + 24 - ((tt * 20 + i * 6) % 14)); ctx.lineTo(ax - 5, bot + 32 - ((tt * 20 + i * 6) % 14)); ctx.lineTo(ax + 5, bot + 32 - ((tt * 20 + i * 6) % 14)); ctx.fill(); } ctx.fillRect(cx - cw / 2, bot + 3, cw, 4); }
    if (q.Q < -1) { ctx.fillStyle = st.cold; ctx.fillRect(cx - cw / 2, bot + 3, cw, 4); for (let i = 0; i < 4; i++) { const ax = cx - cw / 2 + 12 + i * (cw - 24) / 3; ctx.beginPath(); ctx.moveTo(ax, bot + 14 + ((tt * 20 + i * 6) % 14)); ctx.lineTo(ax - 5, bot + 6 + ((tt * 20 + i * 6) % 14)); ctx.lineTo(ax + 5, bot + 6 + ((tt * 20 + i * 6) % 14)); ctx.fill(); } }
    // readouts
    ctx.fillStyle = st.fg; ctx.font = `bold 12px ${st.font}`; ctx.textAlign = 'center';
    const regs = { [-1]: 'ON LOWER STOP', 0: 'PISTON FREE', 1: 'SPRING', 2: 'ON UPPER STOP' };
    ctx.fillStyle = pis.reg === HI ? st.warn : st.fg; ctx.fillText(regs[pis.reg], cx, y + 12);
    ctx.fillStyle = st.fg; ctx.textAlign = 'left'; ctx.font = `11px ${st.font}`;
    ctx.fillText(`P ${(pis.P / 1000).toFixed(0)} kPa`, x + 4, y + h - 24); ctx.fillText(`T ${(pis.T - 273.15).toFixed(0)} C`, x + 4, y + h - 11);
    ctx.textAlign = 'right'; ctx.fillText(`V ${(pis.V * 1000).toFixed(0)} L`, x + w - 4, y + h - 24);
    const dU = pis.U - pis.p.m * pis.p.cv * pis.p.T0;
    ctx.fillText(`Q-W ${((pis.Qh + pis.Qw - pis.Wb) / 1000).toFixed(1)}=dU ${(dU / 1000).toFixed(1)} kJ`, x + w - 4, y + h - 11);
  }
  // whole display: cylinder left, 2x2 graphs right
  draw(ctx, W, H, pis, q = {}) {
    const st = this.st; ctx.save();
    ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H);
    const lw = Math.round(W * 0.34);
    this.cylinder(ctx, 0, 0, lw, H, pis, q);
    const gx = lw + 4, gw = (W - gx - 6) / 2, gh = (H - 8) / 2, fs = H < 300 ? 11 : 12, Hh = this.H;
    plot(ctx, gx, 3, gw - 3, gh - 2, [{ x: Hh.t, y: Hh.P, color: st.fg, dot: true }], { st, title: 'P-t  kPa', xl: 't', limit: this.limitP, ymaxForce: this.limitP ? this.limitP * 1.0 : null, fs });
    plot(ctx, gx + gw, 3, gw - 3, gh - 2, [{ x: Hh.t, y: Hh.T, color: st.hot, dot: true }], { st, title: 'T-t  C', xl: 't', fs });
    plot(ctx, gx, 3 + gh + 2, gw - 3, gh - 2, [{ x: Hh.t, y: Hh.V, color: st.cold, dot: true }], { st, title: 'V-t  L', xl: 't', fs });
    const ref = q.pvRef || [];
    plot(ctx, gx + gw, 3 + gh + 2, gw - 3, gh - 2, [...ref, { x: Hh.V, y: Hh.P, color: st.fg, dot: true }], { st, title: 'P-V', xl: 'V (L)', limit: this.limitP, fs });
    ctx.restore();
  }
}

// ------------------------------------------------------------------------------------------------
//  Theory demos
// ------------------------------------------------------------------------------------------------
function wrapText(ctx, text, x, y, maxW, lh) {          // draws wrapped text, returns the y after the last line
  const words = text.split(' '); let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lh; } else line = t; }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}

class TheoryViz {
  constructor(kind, canvas) {
    this.kind = kind; this.cv = canvas; this.ctx = canvas.getContext('2d'); this.t = 0; this.v = {}; this.pd = new PistonDisplay('lab');
    this.controls = []; this.init();
  }
  ctl(id, label, min, max, step, val, unit = '', dec = 0) { this.controls.push({ id, label, min, max, step, unit, dec }); this.v[id] = val; }
  init() {
    const k = this.kind, v = this.v;
    if (k === 'depth' || k === 'buoyancy') {
      this.A = Math.PI * 0.3 * 0.3;
      this.mk = (ins) => new Piston({ gas: 'Air', D: 0.6, Lmin: 0.02, Lmax: 1.2, P0: 101325, T0: 285, V0: 0.2 * this.A, mp: 0, Patm: 101325, Tamb: 285, UA: ins ? 0 : 150, Fext: 0, stopLo: true, xlo: 0.02 });
      this.ctl('depth', 'Depth (m)', 0, 120, 1, 0, ' m'); this.ctl('ins', 'Insulated walls (adiabatic)', 0, 1, 1, 0, '');
      if (k === 'depth') this.ctl('design', 'Hull design depth (m)', 0, 11000, 100, 4500, ' m');
      this.pis = this.mk(0); this.pis.p.xlo = 0.02;
      v._ins = 0;
    } else if (k === 'thermal') {
      this.bs = new BuoySystem({}); this.pd.limitP = this.bs.cfg.Pmax / 1000; this.pd.maxPts = 600;
      this.ctl('heat', 'Heater (0 off, 1 low, 2 high)', 0, 2, 1, 0); this.ctl('cool', 'Cooler (0 off, 1 low, 2 high)', 0, 2, 1, 0); this.ctl('load', 'Piston load (0 low, 1 med, 2 high)', 0, 2, 1, 1);
    } else if (k === 'cabin') {
      this.cab = { T: 20, t: 0, h: { t: [], T: [] } };
      this.ctl('Teq', 'Water / zone temperature (C)', 2, 40, 1, 34, ' C'); this.ctl('tau', 'Time constant tau = C/(UA) (s)', 5, 120, 1, 40, ' s');
    } else if (k === 'compressor') {
      this.cmp = new Compressor({ UA: 14, Ptank: 700e3 }); this.ph = 0; this.ref = null; this.pv = { V: [], P: [] };
      this.ctl('ratio', 'Tank pressure (kPa)', 300, 2000, 50, 700, ' kPa'); this.ctl('ua', 'Intercooler UA (W/K)', 0, 60, 1, 14, ' W/K');
      this.cycles = 0; this.lastW = 0; this.maxT = 0;
    } else if (k === 'lamp') {
      this.ctl('power', 'Lamp power (W)', 50, 800, 10, 300, ' W'); this.ctl('kappa', 'Water attenuation (1/m)', 0.02, 0.4, 0.01, 0.08, '', 2);
    } else if (k === 'horn') {
      this.ctl('len', 'Tube length L (m)', 0.3, 4, 0.05, 1.5, ' m', 2); this.ctl('med', 'Medium (0 air / 1 sea water)', 0, 1, 1, 0, '');
    } else if (k === 'wrench') {
      this.ctl('force', 'Hand force (N)', 0, 400, 5, 120, ' N'); this.ctl('arm', 'Wrench length (m)', 0.15, 0.8, 0.05, 0.3, ' m', 2);
      this.ctl('dia', 'Bolt diameter (mm)', 8, 30, 1, 16, ' mm');
    }
  }
  tick(dt) {
    this.t += dt; const k = this.kind, v = this.v;
    if (k === 'depth' || k === 'buoyancy') {
      if (v.ins !== v._ins) { const old = this.pis; this.pis = this.mk(v.ins); this.pis.setLoad(this.pis.F, 1e9); v._ins = v.ins; this.pd.clear(); this.pis.p.xlo = 0.02; }
      const F = RHO_W * G0 * v.depth * this.A;
      this.pis.setLoad(F, 6000); this.pis.p.Tamb = 285;
      for (let i = 0; i < 3; i++) this.pis.advance(dt / 3, 0);
      this.pd.record(this.pis, dt); this.pd.limitP = null;
    } else if (k === 'thermal') {
      const bs = this.bs; bs.heat = v.heat; bs.cool = v.cool; if (bs.load !== v.load) bs.setLoad(v.load); bs.fault = 0; bs.tripped = false;
      const sp = 3; for (let i = 0; i < sp; i++) bs.step(dt, 4);
      this.pd.record(bs.gas, dt * sp);
    } else if (k === 'cabin') {
      const c = this.cab, sp = 4; for (let i = 0; i < sp; i++) { c.t += dt; c.T += (v.Teq - c.T) * (1 - Math.exp(-dt / v.tau)); }
      if (c.t > 0.05 * 1) { c.h.t.push(c.t); c.h.T.push(c.T); } if (c.t > 240) { c.t = 0; c.T = 20; c.h.t.length = 0; c.h.T.length = 0; }
    } else if (k === 'compressor') {
      const c = this.cmp; c.cfg.Ptank = v.ratio * 1000; c.cfg.UA = v.ua;
      const sdt = dt * 1.2;
      if (this.ph === 0) { c.intake = true; c.discharge = false; c.step(sdt, -1); if (c.x >= c.cfg.xmax - 1e-6) { this.ph = 1; c.intake = false; this.Wc0 = c.W; this.pv = { V: [], P: [] }; this.maxT = 0; } }
      else if (this.ph === 1) { c.step(sdt, 1); this.pv.V.push(c.V * 1000); this.pv.P.push(c.P / 1000); this.maxT = Math.max(this.maxT, c.T); if (c.P >= c.cfg.Ptank) { this.ph = 2; c.discharge = true; this.Wc0 = c.Wcycle; } if (c.x <= c.cfg.xmin + 1e-6) { this.ph = 2; c.discharge = true; } }
      else { c.step(sdt, 1); this.pv.V.push(c.V * 1000); this.pv.P.push(c.P / 1000); if (c.x <= c.cfg.xmin + 1e-6) { this.ph = 0; c.discharge = false; this.lastW = c.Wcycle; c.Wcycle = 0; c.m = c.cfg.Pin * c.A * c.cfg.xmin / (c.R * c.cfg.Tin); c.T = c.cfg.Tin; this.cycles++; this.lastMaxT = this.maxT; } }
    }
  }
  draw() {
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height, k = this.kind, v = this.v, st = STYLE.lab;
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H);
    ctx.font = `13px ${st.font}`; ctx.textBaseline = 'alphabetic';
    if (k === 'depth' || k === 'buoyancy') {
      const pis = this.pis; const refV = [], refP = [];
      const V1 = this.pis.p.V0, P1 = 101325; for (let i = 0; i <= 60; i++) { const V = V1 * (0.03 + 0.97 * (1 - i / 60)) ; refV.push(V * 1000); refP.push(P1 * V1 / V / 1000); }
      const iso = { x: refV, y: refP, color: '#62c4ff', ref: true, lw: 1.5 }; const ad = { x: refV.slice(), y: refV.map((V) => P1 * Math.pow(V1 / (V / 1000), 1.4) / 1000), color: '#ff8c52', ref: true, lw: 1.5 };
      const pdH = k === 'depth' ? H * 0.62 : H * 0.55;
      this.pd.draw(ctx, W, pdH, pis, { Q: 0, loadUnit: 1e9, pvRef: [iso, ad] });
      const P = P_ATM + RHO_W * G0 * v.depth;
      ctx.fillStyle = st.fg; ctx.font = `bold 14px ${st.font}`; ctx.textAlign = 'left';
      ctx.fillText(`Ambient pressure at ${v.depth} m: ${(P / 1e5).toFixed(1)} bar`, 10, pdH + 20); ctx.font = `12px ${st.font}`; ctx.fillStyle = st.dim; ctx.fillText('P-V curves: blue = isothermal (P V = const), orange = adiabatic (P V^k = const)', 10, pdH + 38); ctx.fillStyle = st.fg;
      if (k === 'depth') {
        const h = v.design, Pd = P_ATM + RHO_W * G0 * h, r = 1.0, sig = 600e6, t = Pd * r / (2 * sig);
        ctx.font = `13px ${st.font}`; ctx.fillStyle = st.fg;
        ctx.fillText(`Design depth ${fmt(h)} m  ->  P = ${(Pd / 1e6).toFixed(1)} MPa`, 10, pdH + 50);
        ctx.fillText(`Steel sphere r = 1 m, 600 MPa allowable: wall t = P r/(2 sigma) = ${(t * 1000).toFixed(0)} mm`, 10, pdH + 72);
        // bar comparing P to the game's hull ratings
        const bx = 10, by = pdH + 90, bw = W - 20; ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(bx, by, bw, 14);
        ctx.fillStyle = Pd / 1e6 > 110 ? '#ff5a4a' : '#d68a3c'; ctx.fillRect(bx, by, bw * Math.min(1, Pd / 1.2e8), 14); ctx.fillStyle = st.dim; ctx.fillText('0', bx, by + 30); ctx.textAlign = 'right'; ctx.fillText('120 MPa', bx + bw, by + 30);
      } else {
        // buoyancy: net force of a sealed gas chamber of fixed mass of gas
        const Vg = pis.V, Fb = RHO_W * G0 * Vg, Vhull = 1.0, Wt = RHO_W * G0 * (Vhull + 0.2 * this.A * 1.0 * 0 + 0.2 * this.A) * 1.0;
        const net = RHO_W * G0 * (Vhull + Vg) - Wt; const vt = Math.sign(-net) * Math.sqrt(2 * Math.abs(net) / (RHO_W * 0.9 * 1.5));
        ctx.font = `13px ${st.font}`; ctx.fillStyle = st.fg; ctx.textAlign = 'left';
        let yy = pdH + 58;
        ctx.fillText(`Gas chamber ${(Vg * 1000).toFixed(0)} L  ->  buoyant force from chamber ${(Fb / 1000).toFixed(2)} kN`, 10, yy); yy += 22;
        yy = wrapText(ctx, `Net force on sub (hull neutral at the surface): ${(net / 1000).toFixed(2)} kN  ->  ${net < 0 ? 'sinks' : 'rises'} at ${Math.abs(vt).toFixed(2)} m/s (C_d A = 1.35 m^2)`, 10, yy, W - 20, 18) + 4;
        ctx.fillStyle = st.dim; wrapText(ctx, 'Deeper water squeezes the sealed gas (P V = const), so buoyancy drops with depth unless the piston compensates.', 10, yy, W - 20, 18);
      }
    } else if (k === 'thermal') {
      const bs = this.bs, g = bs.gas, Q = BuoySystem.frac(bs.heat) * bs.cfg.Pheat - BuoySystem.frac(bs.cool) * bs.cfg.Pcool;
      this.pd.draw(ctx, W, H * 0.72, g, { Q, loadUnit: 12500 });
      const y0 = H * 0.72 + 8, f = clamp(1 - 0.9 * (g.x - 0.7) / 0.3, 0.25, 1.9); ctx.textAlign = 'left'; ctx.fillStyle = st.fg; ctx.font = `bold 14px ${st.font}`;
      ctx.fillText(`Gas ${(g.T - 273.15).toFixed(0)} C    V ${(g.V * 1000).toFixed(0)} L    P ${(g.P / 1000).toFixed(0)} kPa / limit ${(bs.cfg.Pmax / 1000).toFixed(0)} kPa    descent ${(f * 100).toFixed(0)} %`, 10, y0 + 14);
      ctx.font = `13px ${st.font}`; ctx.fillStyle = st.dim;
      let yt = wrapText(ctx, g.reg === HI ? 'Piston on the upper stop: constant volume, so every extra joule raises the PRESSURE (Q = m cv dT).' : g.reg === LO ? 'Piston on the lower stop: constant volume.' : 'Piston free: constant pressure, heat makes the gas expand and do work (Q = m cp dT, W = P dV).', 10, y0 + 36, W - 20, 17);
      ctx.fillText(`Heat into gas Q = ${(Q / 1000).toFixed(2)} kW   (Q - W = dU,  first law)`, 10, yt + 2);
      if (g.P > bs.cfg.Pmax) { ctx.fillStyle = st.warn; ctx.fillText('OVERPRESSURE: the safety system would shut the chamber down!', 10, yt + 22); }
    } else if (k === 'cabin') {
      const c = this.cab, Tt = (v.Teq - 20) * (1 - Math.exp(-1)) + 20;
      plot(ctx, 10, 8, W - 20, H * 0.62, [{ x: [0, 240], y: [14, 14], color: '#d6a24a', ref: true, lw: 1 }, { x: [0, 240], y: [26, 26], color: '#d6a24a', ref: true, lw: 1 }, { x: [0, 240], y: [30, 30], color: '#ff5a4a', ref: true, lw: 1 }, { x: [0, 240], y: [10, 10], color: '#ff5a4a', ref: true, lw: 1 }, { x: [0, 240], y: [v.Teq, v.Teq], color: '#62c4ff', ref: true, lw: 1 }, { x: c.h.t, y: c.h.T, color: st.fg, dot: true }], { st, title: 'Cabin T(t): amber 14/26 C, red 10/30 C', xl: 't (s)', fs: 12, yminForce: 0, ymaxForce: 42 });
      ctx.fillStyle = st.fg; ctx.font = `bold 14px ${st.font}`; ctx.textAlign = 'left'; ctx.fillText(`T = ${c.T.toFixed(1)} C        T(t) = T_eq + (T_0 - T_eq) e^(-t/tau)`, 10, H * 0.62 + 30);
      ctx.font = `13px ${st.font}`; ctx.fillStyle = st.dim; const lim = v.Teq > 26 ? 26 : v.Teq < 14 ? 14 : null;
      let yy = H * 0.62 + 52; ctx.fillText(lim ? `Crosses the comfort limit ${lim} C after t = tau ln((T_eq - T_0)/(T_eq - ${lim})) = ${(v.tau * Math.log((v.Teq - 20) / (v.Teq - lim))).toFixed(0)} s` : 'T_eq is inside the comfort band: the cabin never leaves it.', 10, yy);
      wrapText(ctx, 'Insulation (smaller UA) or more thermal mass (bigger C) makes tau longer: more time to find a hot or cold zone.', 10, yy + 20, W - 20, 18);
    } else if (k === 'compressor') {
      const c = this.cmp; const gx = 10, gh = H - 20;
      // cylinder drawing (simple)
      const cw = 110, ch = H - 40, cx = 20, cy = 20; ctx.strokeStyle = st.fg; ctx.lineWidth = 3; ctx.strokeRect(cx, cy, cw, ch);
      const frac = (c.x - c.cfg.xmin) / (c.cfg.xmax - c.cfg.xmin); const py = cy + ch - frac * (ch - 20) - 10;
      ctx.fillStyle = tempColor(c.T); ctx.globalAlpha = 0.6; ctx.fillRect(cx + 2, py, cw - 4, cy + ch - py - 2); ctx.globalAlpha = 1;
      ctx.fillStyle = '#9aa7a0'; ctx.fillRect(cx + 2, py - 8, cw - 4, 8);
      ctx.fillStyle = st.fg; ctx.font = `12px ${st.font}`; ctx.textAlign = 'left';
      ctx.fillText(this.ph === 0 ? 'INTAKE' : this.ph === 1 ? 'COMPRESS (closed)' : 'DISCHARGE', cx, cy + ch + 14);
      ctx.fillText(`P ${(c.P / 1000).toFixed(0)} kPa   T ${(c.T - 273.15).toFixed(0)} C`, cx + cw + 12, cy + 14);
      // P-V
      const Vs = [], Ps = [], Vi = c.cfg.xmax * c.A * 1000, Pi = c.cfg.Pin / 1000, Pt = c.cfg.Ptank / 1000;
      const iso = { x: [], y: [], color: '#62c4ff', ref: true, lw: 1.5 }, ad = { x: [], y: [], color: '#ff8c52', ref: true, lw: 1.5 };
      const Vend = Vi * Pi / Pt; for (let i = 0; i <= 50; i++) { const V = Vi - (Vi - Vend * 0.7) * i / 50; iso.x.push(V); iso.y.push(Pi * Vi / V); ad.x.push(V); ad.y.push(Pi * Math.pow(Vi / V, 1.4)); }
      plot(ctx, cx + cw + 12, cy + 24, W - cx - cw - 24, ch - 40 - 20, [iso, ad, { x: this.pv.V, y: this.pv.P, color: st.fg, dot: true }], { st, title: 'P-V diagram (kPa vs L): blue isothermal, orange adiabatic', fs: 12, limit: Pt, ymaxForce: Pt * 1.1 });
      ctx.fillStyle = st.fg; ctx.fillText(`Work last cycle ${(this.lastW / 1000).toFixed(1)} kJ   peak T ${(Math.max(this.lastMaxT || 0, this.maxT || 0, 288) - 273.15).toFixed(0)} C   cycles ${this.cycles}`, cx + cw + 12, H - 6);
    } else if (k === 'lamp') {
      const eta = 0.12, kappa = v.kappa, P = v.power, Ithr = 2e-4;   // visibility threshold (scaled units)
      const I = (d) => eta * P / (4 * Math.PI * d * d * 0.35) * Math.exp(-kappa * d);
      let range = 1; for (let d = 1; d < 400; d += 0.5) { if (I(d) > Ithr) range = d; }
      // scene: sub on the left, beam cone
      ctx.fillStyle = '#06141f'; ctx.fillRect(0, 0, W, H * 0.55);
      const sy = H * 0.275, g = ctx.createLinearGradient(60, 0, W, 0);
      g.addColorStop(0, 'rgba(255,240,170,0.55)'); g.addColorStop(1, 'rgba(255,240,170,0)'); ctx.fillStyle = g;
      const reach = Math.min(W - 80, 60 + range * (W - 140) / 120);
      ctx.beginPath(); ctx.moveTo(60, sy - 6); ctx.lineTo(reach + 60, sy - 70); ctx.lineTo(reach + 60, sy + 70); ctx.lineTo(60, sy + 6); ctx.fill();
      ctx.fillStyle = '#9aa7a0'; ctx.fillRect(20, sy - 18, 48, 36); ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(68, sy, 6, 0, TAU); ctx.fill();
      for (let i = 0; i < 4; i++) { const d = 15 + i * 30, x = 60 + d * (W - 140) / 120, vis = I(d) > Ithr; ctx.fillStyle = vis ? '#d2d8d4' : '#1a2630'; ctx.fillRect(x, sy - 16 + (i % 2) * 14, 22, 22); ctx.fillStyle = st.dim; ctx.font = `11px ${st.font}`; ctx.textAlign = 'center'; ctx.fillText(d + ' m', x + 11, H * 0.55 - 6); }
      // intensity plot (log y)
      const xs = [], ys = []; for (let d = 2; d <= 120; d += 2) { xs.push(d); ys.push(Math.log10(Math.max(I(d), 1e-9))); }
      plot(ctx, 10, H * 0.58, W - 20, H * 0.4, [{ x: xs, y: ys, color: '#e8d25a' }, { x: [2, 120], y: [Math.log10(Ithr), Math.log10(Ithr)], color: '#ff5a4a', ref: true, lw: 1 }], { st, title: 'log10 intensity vs distance (red = visibility threshold)', xl: 'distance (m)', fs: 12, dec: 1 });
      ctx.fillStyle = st.fg; ctx.textAlign = 'left'; ctx.font = `bold 14px ${st.font}`; ctx.fillText(`Visible range ~ ${range.toFixed(0)} m`, 10, 22); ctx.font = `12px ${st.font}`; ctx.fillStyle = st.dim; ctx.fillText('I(d) = eta P e^(-k d) / (4 pi d^2): spreading x absorption', 10, 40);
    } else if (k === 'horn') {
      const c = v.med ? 1500 : 343, L = v.len, f = c / (4 * L), lam = c / f;
      ctx.fillStyle = st.fg; ctx.font = `bold 14px ${st.font}`; ctx.textAlign = 'left';
      ctx.fillText(`f = c / (4 L) = ${c} / (4 x ${L.toFixed(2)}) = ${f.toFixed(0)} Hz     wavelength = ${lam.toFixed(2)} m`, 10, 22);
      const tx = 40, ty = H * 0.3, tw = W * 0.55, th = 56;
      ctx.strokeStyle = st.fg; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + tw, ty); ctx.moveTo(tx, ty + th); ctx.lineTo(tx + tw, ty + th); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty + th); ctx.stroke();
      // standing wave: pressure antinode at closed end (x=0), node at open end -> cos(pi x /(2L))
      const ph = Math.cos(this.t * 6);
      for (let i = 0; i <= 60; i++) { const xx = i / 60, amp = Math.cos(Math.PI / 2 * xx) * ph; ctx.fillStyle = amp > 0 ? `rgba(255,140,82,${Math.abs(amp)})` : `rgba(98,196,255,${Math.abs(amp)})`; ctx.fillRect(tx + xx * tw, ty + 2, tw / 60 + 1, th - 4); }
      for (let r = 1; r < 6; r++) { ctx.strokeStyle = `rgba(232,239,233,${0.5 - r * 0.08})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx + tw, ty + th / 2, ((this.t * 60 + r * 28) % 140), -1, 1); ctx.stroke(); }
      ctx.fillStyle = st.dim; ctx.font = `12px ${st.font}`; ctx.fillText('closed end: pressure antinode', tx, ty + th + 18); ctx.fillText('open end: pressure node', tx + tw - 150, ty + th + 18);
      ctx.fillStyle = st.fg; ctx.font = `13px ${st.font}`; const yh = wrapText(ctx, `Sound level of a 1 Pa source:  air ${(20 * Math.log10(1 / 20e-6)).toFixed(0)} dB re 20 uPa,  water ${(20 * Math.log10(1 / 1e-6)).toFixed(0)} dB re 1 uPa`, 10, H * 0.72, W - 20, 18);
      ctx.fillStyle = st.dim; wrapText(ctx, 'Shorter tube -> higher pitch. Sound travels about 4.4x faster in sea water, so the same tube is 4.4x higher in pitch.', 10, yh + 6, W - 20, 18);
    } else if (k === 'wrench') {
      const T = v.force * v.arm, d = v.dia / 1000, Kn = 0.2, Fp = T / (Kn * d);
      const As = Math.PI * Math.pow(d * 0.85, 2) / 4, sig = Fp / As / 1e6;   // MPa on tensile-stress area
      ctx.fillStyle = st.fg; ctx.font = `bold 14px ${st.font}`; ctx.textAlign = 'left';
      ctx.fillText(`Torque T = F x arm = ${v.force} x ${v.arm.toFixed(2)} = ${T.toFixed(1)} N m`, 10, 22);
      ctx.fillText(`Preload F = T/(K d) = ${(Fp / 1000).toFixed(1)} kN    bolt stress ~ ${sig.toFixed(0)} MPa  (K = 0.2)`, 10, 44);
      const bx = 10, by = 66, bw = W - 20; ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(bx, by, bw, 18);
      const zones = [[0, 250, '#5a6770', 'LOOSE'], [250, 600, '#58c76a', 'CORRECT PRELOAD'], [600, 900, '#ff5a4a', 'BOLT YIELDS']];
      for (const [a, b, col, nm] of zones) { ctx.fillStyle = col; ctx.globalAlpha = 0.55; ctx.fillRect(bx + bw * a / 900, by, bw * (b - a) / 900, 18); ctx.globalAlpha = 1; ctx.fillStyle = st.fg; ctx.font = `11px ${st.font}`; ctx.fillText(nm, bx + bw * a / 900 + 4, by + 13); }
      ctx.fillStyle = '#fff'; ctx.fillRect(bx + bw * Math.min(sig, 900) / 900 - 2, by - 5, 4, 28);
      // star pattern
      const cx = W * 0.22, cy = H * 0.68, R = Math.min(H * 0.22, 90);
      ctx.strokeStyle = st.dim; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
      const order = [0, 3, 1, 4, 2, 5], step = Math.floor(this.t * 1.2) % 7;
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 2, x = cx + R * Math.cos(a), y = cy + R * Math.sin(a), n = order.indexOf(i), done = n < step; ctx.fillStyle = done ? '#58c76a' : '#2a3338'; ctx.beginPath(); ctx.arc(x, y, 13, 0, TAU); ctx.fill(); ctx.strokeStyle = st.fg; ctx.stroke(); ctx.fillStyle = st.fg; ctx.font = `bold 12px ${st.font}`; ctx.textAlign = 'center'; ctx.fillText(n + 1, x, y + 4); }
      ctx.textAlign = 'left'; ctx.fillStyle = st.dim; ctx.font = `13px ${st.font}`; wrapText(ctx, 'Star pattern: opposite bolts keep the gasket pressing evenly. Tighten in 2-3 passes, never one bolt all the way.', W * 0.38, cy - 20, W * 0.6 - 10, 20);
    }
  }
}
