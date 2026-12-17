/* panels.js - everything drawn onto the small screens of the three rooms (control room, oxygen room, buoyancy room).
   Every function paints a 2D canvas; room.js maps the canvases onto the prerendered pictures. */
'use strict';
const LEVELS = ['OFF', 'LOW', 'HIGH'];
Object.assign(Room.prototype, {
  _bar(x, lab, px, py, w, h, f, col, txt) {
    x.fillStyle = CRT.dim; x.font = `bold 16px ${FONT_UI}`; x.textAlign = 'left'; x.fillText(lab, px, py - 4);
    x.strokeStyle = CRT.dim; x.lineWidth = 2; x.strokeRect(px, py, w, h); x.fillStyle = col; x.fillRect(px + 3, py + 3, Math.max(0, (w - 6) * clamp(f, 0, 1)), h - 6);
    x.fillStyle = CRT.fg; x.textAlign = 'right'; x.font = `bold 22px ${FONT_UI}`; x.fillText(txt, px + w, py - 3);
  },
  // THE NULL's omen: the thermal radar tears sideways and shows static
  _radarTear(x, w, h) {
    const t = this.t, cv = x.canvas; for (let i = 0; i < 7; i++) { if (Math.sin(t * (9 + i * 3.7) + i * 5.1) < 0.1) continue; const y = Math.floor(((Math.sin(t * 1.7 + i * 12.9) * 0.5 + 0.5) * h)), hh = 4 + (i * 11) % 22, dx = Math.sin(t * 31 + i * 7) * 26; x.drawImage(cv, 0, y, w, hh, dx, y, w, hh); }
    x.globalAlpha = 0.55; for (let i = 0; i < 160; i++) { x.fillStyle = Math.random() < 0.5 ? '#9fffb0' : '#ff4a3a'; x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 9, 1); } x.globalAlpha = 1;
  },
  _scan(x, w, h) { if (this.world && x === this.P.therm.ctx && ['omen', 'approach', 'charge'].includes(this.world.gl.state)) this._radarTear(x, w, h); x.globalAlpha = 0.18; x.fillStyle = '#000'; for (let y = 0; y < h; y += 3) x.fillRect(0, y, w, 1); x.globalAlpha = 1; },
  _btn(P, id, x0, y0, w, h, label, on, col) {
    const x = P.ctx; x.fillStyle = on ? (col || CRT.fg) : 'rgba(125,255,154,0.08)'; x.fillRect(x0, y0, w, h); x.strokeStyle = col || CRT.mid; x.lineWidth = 2; x.strokeRect(x0, y0, w, h);
    x.fillStyle = on ? CRT.bg : (col || CRT.fg); x.font = `bold 15px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(label, x0 + w / 2, y0 + h / 2 + 5); x.textAlign = 'left';
    P.btn.push({ id, x: x0, y: y0, w, h });
  },
  _wrapT(x, text, px, py, mw, lh, col, font) { x.fillStyle = col; x.font = font; x.textAlign = 'left'; return wrapText(x, text, px, py, mw, lh); },

  // ================================================================ control room
  _drawPanels() {
    if (this.view === 'o2') { this._drawO2(); return; } if (this.view === 'buoy') { this._drawBuoy(); return; }
    const w = this.world, S = w.S, F = w.F, t = this.t, blink = Math.sin(t * 8) > 0;
    // STATUS: hull, oxygen, battery + wallet
    { const P = this.P.status, x = P.ctx; x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
      x.fillStyle = CRT.mid; x.font = `bold 17px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('SYSTEM STATUS', 10, 20);
      const hc = w.hull < 35 ? (blink ? CRT.red : CRT.bg) : w.hull < 60 ? CRT.amber : CRT.fg;
      this._bar(x, 'HULL INTEGRITY', 10, 56, 296, 24, w.hull / 100, hc, Math.round(w.hull) + '%');
      if (F.o2) { const oc = w.o2 < 25 ? (blink ? CRT.red : CRT.bg) : w.o2 < 45 ? CRT.amber : CRT.cyan; this._bar(x, 'OXYGEN', 10, 112, 296, 24, w.o2 / S.o2Cap, oc, Math.round(w.o2) + '%'); }
      else { x.fillStyle = CRT.dim; x.font = `bold 16px ${FONT_UI}`; x.fillText('OXYGEN', 10, 108); x.font = `14px ${FONT_UI}`; x.fillText('SUPPLY STABLE (monitored from voyage 2)', 10, 132); }
      const bc = w.batt < 0.15 * S.battery ? CRT.red : CRT.fg;
      this._bar(x, 'BATTERY', 10, 168, 296, 24, w.batt / S.battery, bc, Math.round(100 * w.batt / S.battery) + '%');
      if (w.warnZ != null) { x.fillStyle = blink ? CRT.red : '#3a0804'; x.fillRect(0, 204, P.w, 42); x.fillStyle = blink ? '#000' : CRT.red; x.font = `bold 20px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(`COLLISION  ${Math.max(0, Math.round(w.warnZ))} m`, P.w / 2, 232); }
      else { const pop = this.walletT > 0; x.fillStyle = pop ? CRT.amber : CRT.dim; x.font = pop ? `bold 22px ${FONT_UI}` : `13px ${FONT_UI}`; x.textAlign = 'left';
        x.fillText(pop ? `WALLET $${fmt(this.app.walletNow())}` : `SAMPLES ${w.sampleCount}  EARNED $${fmt(w.earned)}`, 10, pop ? 232 : 224); }
      this._scan(x, P.w, P.h); }
    // DEPTH + trench map
    { const P = this.P.depth, x = P.ctx; x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
      x.fillStyle = CRT.mid; x.font = `bold 18px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('DEPTH', 12, 24);
      x.fillStyle = CRT.fg; x.font = `bold 50px ${FONT_UI}`; x.fillText(fmt(w.depth), 12, 82); const dw = x.measureText(fmt(w.depth)).width; x.font = `bold 20px ${FONT_UI}`; x.fillText('m', 18 + dw, 82);
      x.font = `15px ${FONT_UI}`; x.fillStyle = CRT.dim; x.fillText(w.free ? 'FREE PLAY - SURVIVE' : `TARGET ${fmt(w.cfg.depth)} m`, 12, 112);
      const tt = Math.floor(w.t); x.fillText(`TIME ${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`, 12, 138);
      if (!w.free) x.fillText(`TO GO ${fmt(Math.max(0, w.cfg.depth - w.depth))} m`, 12, 164);
      x.fillText(`WATER ${waterTemp(w.depth, w.cfg.vents).toFixed(0)} C`, 12, 190);
      x.fillStyle = w.moving ? CRT.fg : CRT.amber; x.fillText(w.moving ? `DIVING ${(w.speed * (F.buoy ? w.buoyF : 1)).toFixed(0)} m/s` : 'STOPPED: HOLD THE WHEEL', 12, 216);
      const mx = 318, my = 14, mw = 148, mh = 272, X = (f) => mx + f * mw, Y = (f) => my + f * mh;
      const prof = [[0.12, 0], [0.16, 0.25], [0.33, 0.55], [0.42, 0.8], [0.5, 1], [0.58, 0.8], [0.67, 0.55], [0.84, 0.25], [0.88, 0]];
      x.strokeStyle = CRT.dim; x.lineWidth = 2; x.strokeRect(mx, my, mw, mh);
      x.fillStyle = 'rgba(125,255,154,0.14)'; x.beginPath(); x.moveTo(X(0), Y(0)); for (const [a, b] of prof) x.lineTo(X(a), Y(b)); x.lineTo(X(1), Y(0)); x.lineTo(X(1), Y(1)); x.lineTo(X(0), Y(1)); x.closePath(); x.fill();
      x.strokeStyle = CRT.mid; x.beginPath(); prof.forEach(([a, b], k) => (k ? x.lineTo(X(a), Y(b)) : x.moveTo(X(a), Y(b)))); x.stroke();
      const dyf = (d) => clamp(d / 10935, 0, 1);
      if (!w.free) { const ty = Y(dyf(w.cfg.depth)); x.strokeStyle = CRT.amber; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(mx, ty); x.lineTo(mx + mw, ty); x.stroke(); x.setLineDash([]); }
      x.fillStyle = blink ? '#ff3a2a' : '#a01510'; x.beginPath(); x.arc(X(0.5), Y(dyf(w.depth)) + 6 * (1 - dyf(w.depth)), 7, 0, TAU); x.fill();
      x.fillStyle = CRT.dim; x.font = `11px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('0 m', mx + 4, my + 12); x.fillText('10,935', mx + 4, my + mh - 5);
      this._scan(x, P.w, P.h); }
    // PRESSURE dial
    { const P = this.P.pdial, x = P.ctx; x.clearRect(0, 0, P.w, P.h); x.fillStyle = CRT.bg; x.beginPath(); x.arc(P.w / 2, 160, 170, 0, TAU); x.fill();      // round: the dial sits in a round bezel
      x.fillStyle = CRT.mid; x.font = `bold 17px ${FONT_UI}`; x.textAlign = 'center'; x.fillText('EXTERNAL PRESSURE', P.w / 2, 24);
      const cx = P.w / 2, cy = 168, R = 124, lim = S.hullMax, pm = w.pressure / 1e6, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
      const ang = (v) => a0 + (a1 - a0) * clamp(v / lim, 0, 1);
      const zones = w.free ? [[0, 1, CRT.dim]] : [[0, 0.6, CRT.fg], [0.6, 0.85, CRT.amber], [0.85, 1, CRT.red]];
      x.lineWidth = 12; for (const [a, b, c] of zones) { x.strokeStyle = c; x.globalAlpha = 0.55; x.beginPath(); x.arc(cx, cy, R, ang(a * lim), ang(b * lim)); x.stroke(); } x.globalAlpha = 1;
      x.strokeStyle = CRT.dim; x.lineWidth = 2; for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; x.beginPath(); x.moveTo(cx + Math.cos(a) * (R - 16), cy + Math.sin(a) * (R - 16)); x.lineTo(cx + Math.cos(a) * (R - 5), cy + Math.sin(a) * (R - 5)); x.stroke(); }
      const na = ang(pm); x.strokeStyle = CRT.fg; x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(na) * (R - 22), cy + Math.sin(na) * (R - 22)); x.stroke(); x.fillStyle = CRT.fg; x.beginPath(); x.arc(cx, cy, 7, 0, TAU); x.fill();
      x.font = `bold 26px ${FONT_UI}`; x.fillText(pm.toFixed(1) + ' MPa', cx, cy + 62); x.font = `14px ${FONT_UI}`; x.fillStyle = w.hullLoad > 0.85 ? CRT.red : CRT.dim;
      const cf = (!w.free && S.pMon) ? w.crushForecast() : Infinity;
      x.fillText(w.free ? 'FREE PLAY: PRESSURE IGNORED' : (w.hullLoad > 1 ? `OVER THE RATING: HULL CRACKING (${lim.toFixed(0)} MPa)` : `HULL LIMIT ${lim.toFixed(0)} MPa  (${Math.round(w.hullRatio * 100)} %)`), cx, cy + 84);
      if (!w.free && S.pMon) { x.fillStyle = cf < 90 ? (blink ? CRT.red : CRT.amber) : CRT.fg; x.fillText(cf === Infinity ? 'SENSORS: HULL WILL LAST TO THE TARGET' : `SENSORS: CRUSH IN ${Math.round(cf)} s AT THIS RATE`, cx, cy + 122); }
      if (w.surge > 0.02) { x.fillStyle = blink ? CRT.red : CRT.amber; x.fillText(`SURGE +${Math.round(w.surge * 100)} %: BALLAST!`, cx, cy + 104); } this._scan(x, P.w, P.h); }
    // CABIN thermometer (comfort band 14-26 C)
    { const P = this.P.dist, x = P.ctx; x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
      const Tc = w.Tcab, gx = 14, gy = 28, gw = 32, gh = 136, tmin = 4, tmax = 36, Y = (v) => gy + gh - (clamp(v, tmin, tmax) - tmin) / (tmax - tmin) * gh;
      x.textAlign = 'left'; x.font = `bold 14px ${FONT_UI}`;
      if (w.dangerT > 0.2) { x.fillStyle = blink ? CRT.red : CRT.bg; x.fillText(`DANGER ${Math.max(0, 15 - w.dangerT).toFixed(0)}s`, 6, 16); } else { x.fillStyle = CRT.mid; x.fillText('CABIN', 8, 16); }
      const zone = (a, b, c) => { x.fillStyle = c; x.globalAlpha = 0.5; x.fillRect(gx, Y(b), gw, Y(a) - Y(b)); x.globalAlpha = 1; };
      zone(tmin, 10, CRT.red); zone(10, 14, CRT.amber); zone(14, 26, CRT.fg); zone(26, 30, CRT.amber); zone(30, tmax, CRT.red);
      x.strokeStyle = CRT.dim; x.lineWidth = 2; x.strokeRect(gx, gy, gw, gh); x.fillStyle = '#fff'; x.fillRect(gx - 7, Y(Tc) - 2, gw + 14, 4);
      x.fillStyle = CRT.dim; x.font = '11px monospace'; for (const v of [10, 14, 26, 30]) x.fillText(v, gx + gw + 8, Y(v) + 4);
      x.fillStyle = CRT.fg; x.font = `bold 23px ${FONT_UI}`; x.fillText(Tc.toFixed(1), 8, 192); x.font = `13px ${FONT_UI}`; x.fillText('C', 78, 192);
      this._scan(x, P.w, P.h); }
    // BALLAST chamber on the wall with an explanation of what moves it
    this._drawWallPiston();
    // HORN
    { const P = this.P.horn_scr, x = P.ctx; x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
      x.fillStyle = CRT.mid; x.font = `bold 17px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('ACOUSTIC HORN', 12, 24);
      const ic = w.hornInt < 25 ? CRT.red : w.hornInt < 55 ? CRT.amber : CRT.fg;
      this._bar(x, 'INTEGRITY', 12, 56, 316, 24, w.hornInt / 100, w.hornBroken && !blink ? CRT.bg : ic, Math.round(w.hornInt) + '%');
      const need = S.hornHold * (w.hornInt < 25 ? 1.5 : 1); this._bar(x, 'SIGNAL', 12, 108, 316, 24, w.hornProg / need, CRT.cyan, w.hornHeld ? 'HOLD' : '');
      x.font = `13px ${FONT_UI}`; x.textAlign = 'left'; x.fillStyle = w.hornBroken ? CRT.red : CRT.dim; x.fillText(w.hornBroken ? 'HORN DEAD - REPAIR AT MAINTENANCE' : F.fish ? 'HOLD BUTTON / SPACE TO SOUND' : 'FOR THE GAUNT: UNLOCKS IN VOYAGE 2', 12, 160);
      if (S.scanner) { x.fillStyle = CRT.amber; x.fillText(`NEXT FUSE FAILURE ~ ${Math.max(0, Math.ceil(w.fuseTimer))} s`, 12, 178); }
      this._scan(x, P.w, P.h); }
    this._drawRadar(); this._drawLights(); this._drawMaint();
  },
  _drawWallPiston() {
    const w = this.world, P = this.P.piston, x = P.ctx, bs = w.bs, CAP = 104, H = P.h - CAP, t = this.t;
    this.pistonViz.limitP = bs.cfg.Pmax / 1000;
    const Qw = BuoySystem.frac(bs.heat) * bs.cfg.Pheat - BuoySystem.frac(bs.cool) * bs.cfg.Pcool;
    this.pistonViz.draw(x, P.w, H, bs.gas, { Q: Qw, loadUnit: 12500 });
    // target marker inside the cylinder
    if (w.F.buoy) {
      const lw = Math.round(P.w * 0.34), cx = lw / 2, cw = Math.min(lw * 0.62, 150), top = 22, bot = H - 40, ch = bot - top, fx = (xx) => bot - (xx / bs.gas.p.Lmax) * ch, tol = 0.05 * w.S.buoyTol, ok = w.buoyOk;
      x.fillStyle = ok ? 'rgba(125,255,154,0.28)' : 'rgba(255,184,74,0.22)'; x.fillRect(cx - cw / 2 - 6, fx(w.buoyXreq + tol), cw + 12, fx(w.buoyXreq - tol) - fx(w.buoyXreq + tol));
      x.strokeStyle = ok ? CRT.fg : CRT.amber; x.lineWidth = 2; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(cx - cw / 2 - 22, fx(w.buoyXreq)); x.lineTo(cx + cw / 2 + 22, fx(w.buoyXreq)); x.stroke(); x.setLineDash([]);
      x.fillStyle = ok ? CRT.fg : CRT.amber; x.font = `bold 12px ${FONT_UI}`; x.textAlign = 'right'; x.fillText('TARGET', cx - cw / 2 - 24, fx(w.buoyXreq) + 4);
    }
    // caption: what changes this picture
    x.fillStyle = '#031a0c'; x.fillRect(0, H, P.w, CAP); x.strokeStyle = CRT.dim; x.lineWidth = 1; x.beginPath(); x.moveTo(0, H + 0.5); x.lineTo(P.w, H + 0.5); x.stroke();
    x.textAlign = 'left'; x.font = `bold 14px ${FONT_UI}`; x.fillStyle = CRT.mid; x.fillText('BALLAST GAS CHAMBER: a closed piston-cylinder (no gas enters or leaves)', 10, H + 18);
    x.font = `12px ${FONT_UI}`; x.fillStyle = CRT.fg;
    x.fillText('HEAT (Q in): gas expands at constant pressure, piston RISES, sub gets lighter, sinks slower.', 10, H + 38);
    x.fillText('COOL (Q out): gas shrinks, piston FALLS, sub gets heavier, sinks faster.   LOAD weights: more weight = higher pressure.', 10, H + 55);
    x.fillText('On a STOP the volume cannot change, so extra heat only raises the PRESSURE.  Controls: BUOYANCY room (right).', 10, H + 72);
    x.fillStyle = w.F.buoy ? (w.buoyOk ? CRT.fg : CRT.amber) : CRT.dim; x.font = `bold 12px ${FONT_UI}`;
    x.fillText(w.F.buoy ? (w.buoyOk ? 'DESCENT RATE: ON TARGET' : (w.buoyS < 0 ? 'DESCENT RATE: TOO FAST: expand the gas' : 'DESCENT RATE: TOO SLOW: shrink the gas')) : 'Ballast control unlocks in voyage 3 (the chamber just floats at neutral until then).', 10, H + 93);
    this._scan(x, P.w, P.h);
  },
  _drawRadar() {
    const w = this.world, S = w.S, P = this.P.therm, x = P.ctx, t = this.t; P.btn = [];
    x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
    x.fillStyle = CRT.mid; x.font = `bold 18px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('THERMAL RADAR', 12, 24);
    const ZN = !!w.F.zones;
    const sx0 = 14, sy0 = 34, sw = 360, sh = 196, LAT = ZN ? 100 : 30, ZR = 90 * S.zoneR, AH = 600 * S.zoneR, X = (dx) => sx0 + (dx + LAT) / (2 * LAT) * sw, Y = (dd) => sy0 + dd / AH * sh;
    x.fillStyle = '#04200f'; x.fillRect(sx0, sy0, sw, sh); x.strokeStyle = CRT.dim; x.lineWidth = 1; x.strokeRect(sx0, sy0, sw, sh);
    x.strokeStyle = 'rgba(79,207,120,0.25)'; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(sx0, sy0 + sh * i / 4); x.lineTo(sx0 + sw, sy0 + sh * i / 4); x.stroke(); } x.beginPath(); x.moveTo(sx0 + sw / 2, sy0); x.lineTo(sx0 + sw / 2, sy0 + sh); x.stroke();
    x.save(); x.beginPath(); x.rect(sx0, sy0, sw, sh); x.clip();
    for (const z of (ZN ? w.zones : [])) {
      const dd = z.d - w.depth, dx = z.x - w.shipX; if (dd < -z.ry || dd > AH + z.ry) continue;
      const cx = X(dx), cy = Y(dd), rx = z.rx / (2 * LAT) * sw, ry = z.ry / AH * sh, c = z.hot ? [255, 100, 40] : [90, 200, 255];
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry)); g.addColorStop(0, rgba2(c, 0.95)); g.addColorStop(0.6, rgba2(c, 0.45)); g.addColorStop(1, rgba2(c, 0));
      x.save(); x.translate(cx, cy); x.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); x.translate(-cx, -cy); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, Math.max(rx, ry), 0, TAU); x.fill(); x.restore();
      x.fillStyle = '#fff'; x.font = `bold 13px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(z.hot ? 'HOT' : 'COLD', cx, cy + 4);
    }
    // debris, treasure and (with the wreck sonar) shipwrecks, ahead of the sub. Their distance scale is ZR metres (see the label)
    { const OY = (z) => sy0 + 14 + clamp(z / ZR, 0, 1) * (sh - 16);
      for (const wr of w.wrecks) { if (!S.wreckScan || wr.z > ZR || wr.z < -3) continue; const cx = X(wr.x - w.shipX), cy = OY(Math.max(0, wr.z)); x.fillStyle = CRT.cyan; x.beginPath(); x.moveTo(cx - 12, cy - 3); x.lineTo(cx + 12, cy - 3); x.lineTo(cx + 7, cy + 5); x.lineTo(cx - 7, cy + 5); x.closePath(); x.fill(); x.fillRect(cx - 1, cy - 11, 2, 8); x.font = `bold 10px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(wr.got ? 'WRECK' : 'WRECK $', cx, cy + 17); }
      for (const q of w.samples) { if (q.got || q.z > ZR || q.z < 0) continue; const cx = X(q.x - w.shipX), cy = OY(q.z); x.fillStyle = CRT.amber; x.beginPath(); x.moveTo(cx, cy - 5); x.lineTo(cx + 5, cy); x.lineTo(cx, cy + 5); x.lineTo(cx - 5, cy); x.closePath(); x.fill(); }
      for (const d of w.debris) { if (d.hit || d.z > ZR || d.z < 0) continue; const cx = X(d.x - w.shipX), cy = OY(d.z), r = Math.max(3.5, d.r * sw / (2 * LAT) * 0.8), danger = d.z < 36 && Math.abs(d.x - w.shipX) < d.r * 0.8 + 2; x.fillStyle = danger && Math.sin(t * 12) > 0 ? '#fff' : CRT.red; x.fillRect(cx - r, cy - r, r * 2, r * 2); } }
    if (['omen', 'approach', 'charge', 'swallowed'].includes(w.gl.state)) {      // THE NULL: many false contacts all around the sub
      const n = 9; for (let i = 0; i < n; i++) { const seed = Math.floor(t * (4 + (i % 3) * 3)) + i * 17, a = Art.hash(seed, 1) * TAU, rr = 26 + Art.hash(seed, 2) * 80, cx = sx0 + sw / 2 + Math.cos(a) * rr * 1.9, cy = sy0 + 6 + Math.abs(Math.sin(a)) * rr * 1.5, big = Art.hash(seed, 3) < 0.25;
        if (Art.hash(seed, 4) < 0.25) continue; x.fillStyle = Math.random() < 0.85 ? '#ff2d1f' : '#ffd0c8'; x.beginPath(); x.arc(cx, cy, big ? 7 : 4, 0, TAU); x.fill(); x.strokeStyle = 'rgba(255,60,40,0.5)'; x.lineWidth = 1; x.beginPath(); x.arc(cx, cy, (big ? 13 : 9) + (t * 20 + i * 3) % 8, 0, TAU); x.stroke(); }
    }
    const sweep = (t * 0.6 % 1) * sh; x.fillStyle = 'rgba(125,255,154,0.14)'; x.fillRect(sx0, sy0 + sweep, sw, 3); x.restore();
    // the sub at the top
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(sx0 + sw / 2, sy0 + 20); x.lineTo(sx0 + sw / 2 - 7, sy0 + 4); x.lineTo(sx0 + sw / 2 + 7, sy0 + 4); x.closePath(); x.fill();       // the sub points DOWN: it dives down the screen
    x.fillStyle = CRT.dim; x.font = `11px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('YOU', sx0 + sw / 2 + 12, sy0 + 17); x.fillText(ZN ? `ZONES ${Math.round(AH)} m DOWN | OBJECTS ${Math.round(ZR)} m AHEAD` : `OBJECTS ${Math.round(ZR)} m AHEAD`, sx0 + 4, sy0 + sh - 5); x.textAlign = 'right'; x.fillText(`<-- ${LAT} m -->`, sx0 + sw - 4, sy0 + 12);
    if (['omen', 'approach', 'charge'].includes(w.gl.state)) { x.fillStyle = Math.sin(t * 12) > 0 ? '#ff3a2a' : '#701008'; x.font = `bold 13px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('SIGNAL CORRUPT', 388, 22); }
    // text column
    const tx = 388; x.textAlign = 'left'; x.fillStyle = CRT.dim; x.font = `bold 14px ${FONT_UI}`; x.fillText('CABIN', tx, 46);
    if (!ZN) { x.fillStyle = CRT.fg; x.font = `bold 13px ${FONT_UI}`; x.fillText(w.Tcab.toFixed(1) + ' C  STEADY', tx, 70); x.font = `12px ${FONT_UI}`; x.fillStyle = CRT.red; x.fillText('\u25A0 DEBRIS', tx, 104); x.fillStyle = CRT.amber; x.fillText('\u25C6 TREASURE', tx, 122); x.fillStyle = S.wreckScan ? CRT.cyan : CRT.dim; x.fillText(S.wreckScan ? '\u25B2 SHIPWRECK' : '\u25B2 WRECKS: needs sonar', tx, 140); x.fillStyle = CRT.dim;
      let nd = 1e9; for (const d of w.debris) if (!d.hit && d.z > 0 && Math.abs(d.x - w.shipX) < d.r + 3) nd = Math.min(nd, d.z); x.fillStyle = nd < 40 ? CRT.red : CRT.dim; x.fillText(nd < 1e8 ? `DEBRIS IN LANE: ${Math.round(nd)} m` : 'LANE CLEAR', tx, 170); x.fillStyle = CRT.dim; x.fillText('Hot / cold zones: voyage 4', tx, 190);
      this._scan(x, P.w, P.h); return; }
    const Tc = w.Tcab, tc = Tc < 10 || Tc > 30 ? CRT.red : (Tc < 14 || Tc > 26) ? CRT.amber : CRT.fg; x.fillStyle = tc; x.font = `bold 30px ${FONT_UI}`; x.fillText(Tc.toFixed(1) + ' C', tx, 76);
    x.font = `12px ${FONT_UI}`; x.fillStyle = CRT.dim; x.fillText('comfort 14 - 26 C', tx, 94);
    const want = Tc < 17 ? true : Tc > 23 ? false : null, nz = nearestZone(w, want); let y = 118; x.font = `13px ${FONT_UI}`;
    if (w.zoneNear) { x.fillStyle = w.zoneNear.hot ? CRT.amber : CRT.cyan; x.fillText(`INSIDE ${w.zoneNear.hot ? 'HOT' : 'COLD'} ZONE`, tx, y); y += 18; x.fillStyle = CRT.dim; x.fillText(`${w.zoneHeat > 0 ? '+' : ''}${w.zoneHeat.toFixed(0)} C pull`, tx, y); y += 18; x.fillText('stop here to soak', tx, y); y += 18; }
    else if (want != null && nz) { x.fillStyle = want ? CRT.amber : CRT.cyan; x.fillText(want ? 'CABIN COLD: GO TO' : 'CABIN HOT: GO TO', tx, y); y += 17; x.fillText(want ? 'A HOT (red) ZONE' : 'A COLD (blue) ZONE', tx, y); y += 21; x.fillStyle = CRT.fg; x.fillText(`${Math.round(nz.d - w.depth)} m ahead`, tx, y); y += 17; const dx = nz.x - w.shipX; x.fillText(`${Math.abs(dx) < 4 ? 'straight on' : Math.round(Math.abs(dx)) + ' m ' + (dx < 0 ? 'LEFT' : 'RIGHT')}`, tx, y); y += 17; }
    else { x.fillStyle = CRT.fg; x.fillText('TEMPERATURE OK', tx, y); y += 18; x.fillStyle = CRT.dim; x.fillText('zones on the map pull', tx, y); y += 16; x.fillText('the cabin hot or cold.', tx, y); y += 16; }
    if (w.dangerT > 0.2) { x.fillStyle = Math.sin(t * 10) > 0 ? CRT.red : CRT.bg; x.font = `bold 14px ${FONT_UI}`; x.fillText(`DANGER ${Math.max(0, 15 - w.dangerT).toFixed(0)} s`, tx, P.h - 8); }
    this._scan(x, P.w, P.h);
  },
  _drawLights() {
    const w = this.world, P = this.P.fuse, x = P.ctx; P.btn = []; const g = this.fuseGame;
    x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
    x.fillStyle = CRT.mid; x.font = `bold 17px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('EXTERIOR LIGHTS', 10, 24);
    this._btn(P, 'lamp', 10, 36, 280, 38, w.lamp.on ? 'LIGHTS ON  [L]' : 'LIGHTS OFF  [L]', w.lamp.on, w.lamp.on ? CRT.amber : CRT.dim);
    x.fillStyle = CRT.dim; x.font = `14px ${FONT_UI}`; x.textAlign = 'left'; x.fillText(`OUTPUT ${Math.round(w.lightLevel * 100)} %   RANGE ${Math.round(w.visRange)} m`, 10, 98);
    if (!g) {
      const ok = w.fuse; x.fillStyle = CRT.mid; x.font = `bold 14px ${FONT_UI}`; x.fillText(ok ? 'FUSE  (OK)' : 'FUSE BLOWN - click it to repair', 10, 126);
      const fx = 20, fy = 138, fw = 130, fh = 70; x.fillStyle = ok ? 'rgba(125,255,154,0.2)' : (Math.sin(this.t * 8) > 0 ? '#ff3a2a' : '#701008'); rr(x, fx, fy, fw, fh, 10); x.fill(); x.strokeStyle = ok ? CRT.mid : CRT.red; x.lineWidth = 3; rr(x, fx, fy, fw, fh, 10); x.stroke();
      x.strokeStyle = ok ? CRT.fg : '#000'; x.lineWidth = 3; x.beginPath(); x.moveTo(fx + 14, fy + fh / 2); x.lineTo(fx + fw - 14, fy + fh / 2); if (!ok) { x.stroke(); x.beginPath(); x.moveTo(fx + fw / 2 - 4, fy + fh / 2 - 14); x.lineTo(fx + fw / 2 + 4, fy + fh / 2 + 14); } x.stroke();
      if (!ok) P.btn.push({ id: 'fuse', x: fx, y: fy, w: fw, h: fh });
      x.fillStyle = CRT.dim; x.font = `13px ${FONT_UI}`; x.fillText(ok ? 'One fuse protects all lamps.' : 'ALL LIGHT IS OUT (0 %).', 160, 160); x.fillText(ok ? 'If it blows the light is gone.' : 'Repeat the breaker pattern.', 160, 178);
      x.fillStyle = CRT.dim; x.fillText('Lights draw battery. A fuse can blow', 10, 244); x.fillText('at any time: check it often.', 10, 262);
      if (w.F.lev) { const n = w.flashLog.length; x.fillStyle = CRT.cyan; x.fillText('FLASH: tap [L] quickly 4 times', 10, 296); x.fillStyle = CRT.dim; for (let i = 0; i < 4; i++) { x.fillStyle = i < n ? CRT.cyan : 'rgba(125,255,154,0.15)'; x.fillRect(10 + i * 30, 306, 24, 12); } x.fillStyle = CRT.dim; x.fillText('(drives the Vigil away)', 140, 316); }
    } else {
      x.fillStyle = CRT.amber; x.font = `bold 15px ${FONT_UI}`; x.textAlign = 'left'; x.fillText(g.phase === 'show' ? 'WATCH THE PATTERN' : g.phase === 'input' ? 'REPEAT THE PATTERN' : g.phase === 'ok' ? 'FUSE SEATED' : 'WRONG - TRY AGAIN', 10, 126);
      for (let i = 0; i < 5; i++) { const bx = 10 + i * 56, lit = (g.phase === 'show' && g.lit === i) || g.press === i; x.fillStyle = lit ? CRT.amber : 'rgba(125,255,154,0.12)'; x.fillRect(bx, 150, 46, 70); x.strokeStyle = CRT.mid; x.lineWidth = 2; x.strokeRect(bx, 150, 46, 70); x.fillStyle = lit ? CRT.bg : CRT.fg; x.font = `bold 20px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(i + 1, bx + 23, 192); if (g.phase === 'input') P.btn.push({ id: 'brk' + i, x: bx, y: 150, w: 46, h: 70 }); }
      x.fillStyle = CRT.dim; x.font = `13px ${FONT_UI}`; x.textAlign = 'left'; x.fillText(`step ${Math.min(g.idx + 1, g.seq.length)} / ${g.seq.length}`, 10, 250);
    }
    this._scan(x, P.w, P.h);
  },
  _drawMaint() {
    const w = this.world, P = this.P.maint, x = P.ctx; P.btn = []; const S = w.S, r = this.repair;
    x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
    x.fillStyle = CRT.mid; x.font = `bold 17px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('MAINTENANCE', 10, 22);
    if (!r) {
      x.fillStyle = CRT.fg; x.font = `15px ${FONT_UI}`; x.fillText(`HORN INTEGRITY ${Math.round(w.hornInt)}%`, 10, 50);
      this._btn(P, 'repair', 10, 64, 340, 42, w.hornInt > 95 ? 'HORN OK' : 'REPAIR HORN', w.hornInt < 95 && Math.sin(this.t * 6) > 0 && w.hornInt < 40, CRT.amber);
      x.fillStyle = CRT.dim; x.font = `13px ${FONT_UI}`; x.fillText('Tighten the 4 bolts in the numbered', 10, 130); x.fillText('order. Strike when the needle is green.', 10, 148);
      if (S.hullHeal > 0) { x.fillStyle = CRT.fg; x.fillText(`PATCHES ACTIVE: hull +${S.hullHeal.toFixed(2)} %/s`, 10, 176); }
    } else {
      const cx = MAINT_DIAL.cx, cy = MAINT_DIAL.cy, R = MAINT_DIAL.R; x.strokeStyle = CRT.dim; x.lineWidth = 8; x.beginPath(); x.arc(cx, cy, R + 12, 0, TAU); x.stroke();
      for (let i = 0; i < 4; i++) { const bx = cx + BOLT_POS[i][0] * R, by = cy + BOLT_POS[i][1] * R, st = r.done[i], isNext = r.order[r.idx] === i; x.fillStyle = st >= r.need ? '#58c76a' : isNext ? CRT.amber : 'rgba(125,255,154,0.18)'; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + (st ? 0.3 * st : 0); x.lineTo(bx + Math.cos(a) * 15, by + Math.sin(a) * 15); } x.closePath(); x.fill(); x.strokeStyle = CRT.fg; x.lineWidth = 2; x.stroke(); x.fillStyle = '#000'; x.font = `bold 13px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(r.order.indexOf(i) + 1, bx, by + 5); P.btn.push({ id: 'bolt' + i, x: bx - 18, y: by - 18, w: 36, h: 36 }); }
      const gx = 190, gy = 52, gw = 160, gh = 24; x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(gx, gy, gw, gh); const zw = 0.26 * S.torqueWin, z0 = 0.5 - zw / 2; x.fillStyle = '#58c76a'; x.globalAlpha = 0.6; x.fillRect(gx + gw * z0, gy, gw * zw, gh); x.globalAlpha = 1;
      x.strokeStyle = CRT.dim; x.strokeRect(gx, gy, gw, gh); x.fillStyle = '#fff'; x.fillRect(gx + gw * r.needle - 2, gy - 6, 4, gh + 12);
      x.fillStyle = CRT.dim; x.font = `12px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('TORQUE', gx, gy - 10);
      x.fillStyle = r.msg && r.msgT > 0 ? (r.msgOk ? CRT.fg : CRT.red) : CRT.dim; x.font = `bold 13px ${FONT_UI}`; x.fillText(r.msg && r.msgT > 0 ? r.msg : `STRIKE BOLT ${r.order[r.idx] != null ? r.order.indexOf(r.order[r.idx]) + 1 : ''}`, 190, 108);
      x.fillStyle = CRT.dim; x.font = `12px ${FONT_UI}`; x.fillText(`strokes ${r.done[r.order[r.idx]] || 0}/${r.need}`, 190, 128);
      this._btn(P, 'cancel', 190, 148, 160, 28, 'CANCEL', false, CRT.dim);
    }
    this._scan(x, P.w, P.h);
  },

  // ================================================================ oxygen room
  _o2Idx() { return this.world.o2Step().idx; },
  _drawO2() {
    const w = this.world, c = w.comp, S = w.S, t = this.t, tt = Math.sin(t * 8) > 0, step = w.o2Step();
    // cylinder window (dynamic, drawn into the cut-out of the picture)
    { const P = this.P.o2cyl, x = P.ctx, W = P.w, H = P.h; x.clearRect(0, 0, W, H); x.fillStyle = '#02130a'; x.fillRect(0, 0, W, H);
      const cx = W / 2, cw = 150, top = 78, bot = H - 70, ch = bot - top, frac = (c.x - c.cfg.xmin) / (c.cfg.xmax - c.cfg.xmin), py = top + 14 + frac * (ch - 40);
      x.fillStyle = tempColor(c.T); x.globalAlpha = 0.5; x.fillRect(cx - cw / 2 + 3, top, cw - 6, py - top); x.globalAlpha = 1;
      x.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 26; i++) { const sp = 0.5 + (c.T - 280) / 180, a = (Math.sin(t * sp * (1.1 + (i % 5) * 0.3) + i * 2.3) * 0.5 + 0.5), b = (Math.sin(t * sp * (0.9 + (i % 7) * 0.27) + i * 1.7) * 0.5 + 0.5); x.fillRect(cx - cw / 2 + 6 + a * (cw - 14), top + 3 + b * Math.max(2, py - top - 8), 3, 3); }
      x.strokeStyle = CRT.fg; x.lineWidth = 4; x.strokeRect(cx - cw / 2, top, cw, ch);
      x.fillStyle = '#7ab98a'; x.fillRect(cx - cw / 2 + 3, py, cw - 6, 22); x.strokeStyle = '#0b3a1c'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx, py + 22); x.lineTo(cx, H - 12); x.stroke(); x.fillStyle = '#7ab98a'; x.fillRect(cx - 16, H - 28, 32, 16);
      // valves on the head: lit when open, with flow arrows
      for (const [side, name, on, col] of [[1, 'INTAKE', c.intake, CRT.cyan], [-1, 'DISCHARGE', c.discharge, CRT.amber]]) {
        const vx = cx + side * 46; x.fillStyle = on ? col : '#16301f'; x.fillRect(vx - 14, top - 30, 28, 30); x.strokeStyle = on ? col : CRT.dim; x.lineWidth = 2; x.strokeRect(vx - 14, top - 30, 28, 30);
        x.fillStyle = on ? col : CRT.dim; x.font = `bold 11px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(name, vx, top - 36);
        if (on && c.step) { const dir = side > 0 ? -1 : 1, f = (t * 2) % 1; x.fillStyle = col; x.beginPath(); const ay = top - 22 + dir * -1 * (f * 18 - 9) * -1; x.moveTo(vx, ay + 6 * dir); x.lineTo(vx - 6, ay - 4 * dir); x.lineTo(vx + 6, ay - 4 * dir); x.fill(); } }
      // pressure bar with the tank line
      const bx = 14, bw = 22, bt = top, bh = ch, pf = clamp(c.P / (c.cfg.Ptank * 1.5), 0, 1);
      x.strokeStyle = CRT.dim; x.lineWidth = 2; x.strokeRect(bx, bt, bw, bh); x.fillStyle = c.P >= c.cfg.Ptank ? CRT.amber : CRT.fg; x.fillRect(bx + 2, bt + bh - bh * pf, bw - 4, bh * pf - 2);
      const ly = bt + bh - bh / 1.5; x.strokeStyle = CRT.amber; x.lineWidth = 3; x.beginPath(); x.moveTo(bx - 6, ly); x.lineTo(bx + bw + 8, ly); x.stroke(); x.fillStyle = CRT.amber; x.font = `bold 11px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('TANK', bx - 2, ly - 6);
      x.fillStyle = CRT.fg; x.font = `bold 24px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(Math.round(c.P / 1000) + ' kPa', cx + 20, 30); x.font = `13px ${FONT_UI}`; x.fillStyle = tempColor(c.T); x.fillText(`GAS ${(c.T - 273.15).toFixed(0)} C`, cx + 20, 52);
      if (c.T > 440 || c.hot) { x.fillStyle = tt ? CRT.red : CRT.bg; x.font = `bold 13px ${FONT_UI}`; x.fillText(c.hot ? 'TOO HOT: LET GO TO COOL' : 'HOT: SLOW DOWN', cx + 20, 70); }
      if (c.waiting) { x.fillStyle = CRT.amber; x.font = `bold 12px ${FONT_UI}`; x.fillText('VALVE OPEN: WAITING FOR PRESSURE', cx, H - 46); }
      this._scan(x, W, H); }
    // info screen: read-only
    { const P = this.P.o2info, x = P.ctx; x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
      x.fillStyle = CRT.mid; x.font = `bold 17px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('OXYGEN SYSTEM', 10, 22); x.fillStyle = CRT.dim; x.font = `12px ${FONT_UI}`; x.textAlign = 'right'; x.fillText('INFO ONLY', P.w - 10, 22);
      const steps = ['OPEN blue INTAKE valve', 'HOLD flywheel: draw air', 'CLOSE the intake', 'HOLD flywheel: compress', 'OPEN amber DISCHARGE', 'CLOSE the discharge', 'OPEN green TANK valve'], cur = this._o2Idx(); x.textAlign = 'left';
      for (let i = 0; i < 7; i++) { const y = 46 + i * 21, on = i === cur; if (on) { x.fillStyle = 'rgba(255,184,74,0.18)'; x.fillRect(6, y - 14, 230, 19); } x.fillStyle = on ? CRT.amber : i < cur ? CRT.mid : CRT.dim; x.font = `${on ? 'bold ' : ''}12px ${FONT_UI}`; x.fillText(`${i < cur ? '[x]' : on ? '[>]' : '[ ]'} ${i + 1} ${steps[i]}`, 10, y); }
      this._bar(x, 'CABIN OXYGEN', 250, 52, 180, 16, w.o2 / S.o2Cap, w.o2 < 25 ? CRT.red : CRT.cyan, Math.round(w.o2) + '%'); this._bar(x, 'TANK STORE', 250, 98, 180, 16, w.store / 100, CRT.fg, Math.round(w.store) + '%');
      this._bar(x, 'CYL / TANK P', 250, 144, 180, 16, c.P / (c.cfg.Ptank * 1.5), c.P >= c.cfg.Ptank ? CRT.amber : CRT.fg, Math.round(100 * c.P / c.cfg.Ptank) + '%'); this._bar(x, 'BATTERY', 250, 190, 180, 16, w.batt / S.battery, CRT.fg, Math.round(100 * w.batt / S.battery) + '%');
      x.textAlign = 'left'; x.fillStyle = step.id ? CRT.amber : CRT.dim; x.font = `bold 12px ${FONT_UI}`; wrapText(x, step.msg, 10, 218, P.w - 20, 15);
      if (!w.F.o2) { x.fillStyle = CRT.dim; x.fillText('(practice: oxygen is not used up yet)', 10, 262); }
      this._scan(x, P.w, P.h); }
    // tank dials
    for (const [id, val, lab, col] of [['gauge1', w.store / 100, 'STORE', CRT.amber], ['gauge2', w.o2 / S.o2Cap, 'O2', CRT.cyan]]) {
      const g = this.P[id].ctx; g.clearRect(0, 0, 128, 128); g.fillStyle = 'rgba(2,16,8,0.92)'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill(); g.strokeStyle = CRT.dim; g.lineWidth = 3; g.stroke();
      const a = Math.PI * 0.8 + Math.PI * 1.4 * clamp(val, 0, 1); g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); g.stroke(); g.fillStyle = CRT.fg; g.font = `bold 13px ${FONT_UI}`; g.textAlign = 'center'; g.fillText(lab, 64, 100); }
  },

  // ================================================================ buoyancy room
  _drawBuoy() {
    const w = this.world, bs = w.bs, S = w.S, t = this.t, g = bs.gas, hint = w.buoyHint();
    { const P = this.P.bcyl, x = P.ctx, W = P.w, H = P.h; x.clearRect(0, 0, W, H); x.fillStyle = '#02130a'; x.fillRect(0, 0, W, H);
      const cx = W / 2 - 18, cw = 150, top = 70, bot = H - 70, ch = bot - top, Lmax = g.p.Lmax, fx = (xx) => bot - (xx / Lmax) * ch, py = fx(g.x), blink = Math.sin(t * 8) > 0;
      const tol = 0.05 * S.buoyTol, ok = w.buoyOk;
      if (w.F.buoy) { x.fillStyle = ok ? 'rgba(125,255,154,0.3)' : 'rgba(255,184,74,0.22)'; x.fillRect(cx - cw / 2 - 12, fx(w.buoyXreq + tol), cw + 24, fx(w.buoyXreq - tol) - fx(w.buoyXreq + tol)); x.fillStyle = ok ? CRT.fg : CRT.amber; x.font = `bold 12px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('TARGET', cx + cw / 2 + 14, fx(w.buoyXreq) + 4); }
      x.fillStyle = tempColor(g.T); x.globalAlpha = 0.55; x.fillRect(cx - cw / 2 + 3, py, cw - 6, bot - py); x.globalAlpha = 1;
      x.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 28; i++) { const sp = 0.4 + (g.T - 250) / 300, a = (Math.sin(t * sp * (1.1 + (i % 5) * 0.3) + i * 2.3) * 0.5 + 0.5), b = (Math.sin(t * sp * (0.9 + (i % 7) * 0.27) + i * 1.7) * 0.5 + 0.5); x.fillRect(cx - cw / 2 + 6 + a * (cw - 14), py + 4 + b * Math.max(2, bot - py - 10), 3, 3); }
      // stops
      x.lineWidth = 3; x.strokeStyle = CRT.amber; for (const [v, lab] of [[g.p.xHi, 'UPPER STOP'], [g.p.xLo, 'LOWER STOP']]) { x.beginPath(); x.moveTo(cx - cw / 2 - 12, fx(v)); x.lineTo(cx - cw / 2 + 4, fx(v)); x.moveTo(cx + cw / 2 - 4, fx(v)); x.lineTo(cx + cw / 2 + 12, fx(v)); x.stroke(); x.fillStyle = CRT.amber; x.font = `10px ${FONT_UI}`; x.textAlign = 'right'; x.fillText(lab, cx - cw / 2 - 14, fx(v) + 4); }
      x.strokeStyle = CRT.fg; x.lineWidth = 4; x.beginPath(); x.moveTo(cx - cw / 2, top - 6); x.lineTo(cx - cw / 2, bot); x.lineTo(cx + cw / 2, bot); x.lineTo(cx + cw / 2, top - 6); x.stroke();
      // piston and its weights
      x.fillStyle = '#7ab98a'; x.fillRect(cx - cw / 2 + 3, py - 14, cw - 6, 14); const nb = [0, 2, 4][bs.load]; x.fillStyle = '#c9a24a'; for (let i = 0; i < nb; i++) { x.fillRect(cx - cw / 2 + 16, py - 14 - (i + 1) * 15, cw - 32, 13); x.strokeStyle = '#6a5018'; x.lineWidth = 1; x.strokeRect(cx - cw / 2 + 16, py - 14 - (i + 1) * 15, cw - 32, 13); }
      // coils at the bottom
      const hf = BuoySystem.frac(bs.heat), cf = BuoySystem.frac(bs.cool);
      x.strokeStyle = hf ? `rgb(255,${90 + 80 * Math.sin(t * 10)},40)` : '#403030'; x.lineWidth = 6; x.beginPath(); for (let i = 0; i <= 12; i++) x.lineTo(cx - cw / 2 + 10 + i * (cw - 20) / 12, bot - 10 - (i % 2) * 10); x.stroke();
      if (cf) { x.strokeStyle = '#7ad0ff'; x.lineWidth = 3; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(cx - cw / 2 + 12 + i * 30, bot + 6); x.lineTo(cx - cw / 2 + 12 + i * 30, bot + 6 + 12 + Math.sin(t * 8 + i) * 4); x.stroke(); } }
      if (hf) { x.fillStyle = '#ff8a40'; for (let i = 0; i < 5; i++) { const f = (t * 1.6 + i / 5) % 1; x.globalAlpha = 1 - f; x.beginPath(); x.moveTo(cx - cw / 2 + 12 + i * 30, bot + 22 - f * 16); x.lineTo(cx - cw / 2 + 6 + i * 30, bot + 30 - f * 16); x.lineTo(cx - cw / 2 + 18 + i * 30, bot + 30 - f * 16); x.fill(); } x.globalAlpha = 1; }
      // pressure bar on the right
      const bx = W - 44, bh = ch, pf = clamp(g.P / (bs.cfg.Pmax * 1.15), 0, 1), lim = bot - bh * (bs.cfg.Pmax / (bs.cfg.Pmax * 1.15));
      x.strokeStyle = CRT.dim; x.lineWidth = 2; x.strokeRect(bx, top, 22, bh); x.fillStyle = g.P > bs.cfg.Pmax ? (blink ? CRT.red : CRT.bg) : g.P > 0.85 * bs.cfg.Pmax ? CRT.amber : CRT.fg; x.fillRect(bx + 2, bot - bh * pf, 18, bh * pf - 2);
      x.strokeStyle = CRT.red; x.lineWidth = 3; x.beginPath(); x.moveTo(bx - 8, lim); x.lineTo(bx + 30, lim); x.stroke(); x.fillStyle = CRT.red; x.font = `bold 11px ${FONT_UI}`; x.textAlign = 'right'; x.fillText('MAX', bx + 24, lim - 5);
      x.fillStyle = CRT.fg; x.font = `bold 20px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(Math.round(g.P / 1000) + ' kPa', cx, 28); x.font = `13px ${FONT_UI}`; x.fillStyle = tempColor(g.T); x.fillText(`T ${(g.T - 273.15).toFixed(0)} C   V ${(g.V * 1000).toFixed(0)} L`, cx, 48);
      if (bs.fault > 0) { x.fillStyle = blink ? CRT.red : '#300'; x.fillRect(0, H / 2 - 30, W, 60); x.fillStyle = blink ? '#000' : CRT.red; x.font = `bold 16px ${FONT_UI}`; x.textAlign = 'center'; x.fillText('OVERPRESSURE SHUTDOWN', W / 2, H / 2 - 4); x.fillText(Math.ceil(bs.fault) + ' s', W / 2, H / 2 + 18); }
      this._scan(x, W, H); }
    { const P = this.P.binfo, x = P.ctx; x.fillStyle = CRT.bg; x.fillRect(0, 0, P.w, P.h);
      x.fillStyle = CRT.mid; x.font = `bold 17px ${FONT_UI}`; x.textAlign = 'left'; x.fillText('BUOYANCY SYSTEM', 10, 22); x.fillStyle = CRT.dim; x.font = `12px ${FONT_UI}`; x.textAlign = 'right'; x.fillText('INFO ONLY', P.w - 10, 22); x.textAlign = 'left';
      const msg = w.panel.t > 0 && w.panel.msg ? w.panel.msg : hint.msg; x.fillStyle = hint.id || w.panel.t > 0 ? CRT.amber : CRT.fg; x.font = `bold 14px ${FONT_UI}`; wrapText(x, msg, 10, 46, P.w - 20, 17);
      x.textAlign = 'left'; x.font = `13px ${FONT_UI}`; const L = (s, y, c) => { x.fillStyle = c || CRT.dim; x.fillText(s, 10, y); };
      L(`HEATER ${LEVELS[bs.heat]}    COOLER ${LEVELS[bs.cool]}    LOAD ${['LOW', 'MED', 'HIGH'][bs.load]}`, 130); L(`PISTON ${(g.x * 100).toFixed(0)} cm   TARGET ${(w.buoyXreq * 100).toFixed(0)} cm`, 150, w.buoyOk ? CRT.fg : CRT.amber);
      L(`PRESSURE ${Math.round(g.P / 1000)} / ${Math.round(bs.cfg.Pmax / 1000)} kPa`, 170, g.P > 0.9 * bs.cfg.Pmax ? CRT.red : CRT.dim); L(g.reg === HI ? 'PISTON ON UPPER STOP: heat now raises PRESSURE' : g.reg === LO ? 'PISTON ON LOWER STOP' : 'PISTON FREE: heat now changes VOLUME', 190, g.reg === HI ? CRT.amber : CRT.dim);
      L(`DESCENT ${w.F.buoy ? (w.buoyF * 100).toFixed(0) + ' % of normal' : 'normal'}   FAULTS ${bs.faultCount}`, 210, w.buoyF > 1.15 ? CRT.red : CRT.dim); L(`BATTERY ${Math.round(100 * w.batt / S.battery)} %`, 230);
      this._scan(x, P.w, P.h); }
    { const g2 = this.P.bgauge.ctx; g2.clearRect(0, 0, 128, 128); g2.fillStyle = 'rgba(2,16,8,0.92)'; g2.beginPath(); g2.arc(64, 64, 62, 0, TAU); g2.fill(); g2.strokeStyle = CRT.dim; g2.lineWidth = 3; g2.stroke();
      const f = clamp(bs.P / bs.cfg.Pmax, 0, 1.2), a = Math.PI * 0.8 + Math.PI * 1.4 * f / 1.2; g2.strokeStyle = CRT.red; g2.lineWidth = 6; g2.beginPath(); g2.arc(64, 64, 52, Math.PI * 0.8 + Math.PI * 1.4 / 1.2, Math.PI * 2.2); g2.stroke();
      g2.strokeStyle = CRT.fg; g2.lineWidth = 4; g2.beginPath(); g2.moveTo(64, 64); g2.lineTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); g2.stroke(); g2.fillStyle = CRT.fg; g2.font = `bold 13px ${FONT_UI}`; g2.textAlign = 'center'; g2.fillText('GAS P', 64, 104); }
    // the relief valve (wall mounted) and the three load weights, drawn here because the baked picture has no matching objects
    { const x = this.P.brelief.ctx, venting = bs.venting > 0, hot = bs.P > 0.9 * bs.cfg.Pmax, t = this.t; x.clearRect(0, 0, 150, 150);
      x.fillStyle = '#3b2a22'; x.beginPath(); x.roundRect(52, 96, 46, 40, 6); x.fill(); x.fillStyle = '#6a5446'; x.fillRect(46, 92, 58, 10);
      x.strokeStyle = '#8a1f14'; x.lineWidth = 9; x.beginPath(); x.arc(75, 58, 40, 0, TAU); x.stroke(); x.lineWidth = 6; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + (venting ? t * 3 : 0); x.beginPath(); x.moveTo(75 - Math.cos(a) * 40, 58 - Math.sin(a) * 40); x.lineTo(75 + Math.cos(a) * 40, 58 + Math.sin(a) * 40); x.stroke(); }
      x.fillStyle = '#c9a44a'; x.beginPath(); x.arc(75, 58, 9, 0, TAU); x.fill();
      x.fillStyle = hot ? (Math.sin(t * 9) > 0 ? '#ff4a3a' : '#5a0c08') : (venting ? '#9fe6ff' : '#1d2a22'); x.beginPath(); x.arc(75, 118, 6, 0, TAU); x.fill();
      x.fillStyle = 'rgba(0,0,0,0.75)'; x.fillRect(26, 132, 98, 17); x.fillStyle = hot ? CRT.red : CRT.amber; x.font = `bold 13px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(venting ? 'VENTING' : 'RELIEF', 75, 145);
      if (venting) { x.fillStyle = 'rgba(220,240,255,0.5)'; for (let k = 0; k < 6; k++) { const ph = (t * 1.6 + k / 6) % 1; x.beginPath(); x.arc(75 + Math.sin(k * 2.4) * 22, 18 - ph * 14, 5 + ph * 8, 0, TAU); x.globalAlpha = 1 - ph; x.fill(); } x.globalAlpha = 1; } }
    // big, clear OFF / LOW / HIGH read-outs for the two levers (the lever models themselves cannot show the setting)
    for (const [id, lvl, name, hue] of [['ind_heat', bs.heat, 'HEATER', [255, 120, 50]], ['ind_cool', bs.cool, 'COOLER', [90, 200, 255]]]) {
      const P = this.P[id], x = P.ctx, W = P.w, H = P.h; x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#e8e8e0'; x.font = `bold 20px ${FONT_UI}`; x.textAlign = 'center'; x.fillText(name, W / 2, 24);
      for (let k = 0; k < 3; k++) { const on = lvl === k, y = 36 + k * 38, col = k === 0 ? [210, 220, 210] : k === 1 ? [255, 190, 60] : [255, 60, 40];
        x.fillStyle = on ? rgba(col, 0.95) : 'rgba(255,255,255,0.08)'; x.fillRect(14, y, W - 28, 32); x.strokeStyle = on ? '#fff' : 'rgba(255,255,255,0.35)'; x.lineWidth = on ? 3 : 1.5; x.strokeRect(14, y, W - 28, 32);
        x.fillStyle = on ? '#000' : 'rgba(255,255,255,0.55)'; x.font = `bold ${on ? 22 : 18}px ${FONT_UI}`; x.textAlign = 'left'; x.fillText((on ? '\u25B6 ' : '') + ['OFF', 'LOW', 'HIGH'][k], 24, y + 23);
        if (on) { x.textAlign = 'right'; x.font = `bold 14px ${FONT_UI}`; x.fillText(k === 0 ? 'NOT ACTIVE' : k === 1 ? 'GENTLE' : 'FULL POWER', W - 22, y + 21); } }
    }
    for (let i = 0; i < 3; i++) { const x = this.P['bw' + i].ctx, on = bs.load === i, names = ['LOW', 'MED', 'HIGH']; x.clearRect(0, 0, 130, 130);
      const plates = i + 1, h = 18 + plates * 11, y0 = 104 - h; x.strokeStyle = '#9a8a70'; x.lineWidth = 5; x.beginPath(); x.arc(65, y0 - 2, 11, Math.PI, 0); x.stroke();
      for (let k = 0; k < plates; k++) { const yy = 104 - (k + 1) * 22; x.fillStyle = on ? '#4c5a52' : '#2d3430'; x.beginPath(); x.roundRect(22 - k * 0, yy, 86, 20, 3); x.fill(); x.strokeStyle = on ? CRT.fg : '#6a7268'; x.lineWidth = 2; x.stroke(); x.fillStyle = on ? CRT.fg : '#6a7268'; x.fillRect(30, yy + 8, 70, 3); }
      x.fillStyle = on ? CRT.fg : '#10150f'; x.beginPath(); x.arc(110, 14, 7, 0, TAU); x.fill(); x.strokeStyle = on ? '#e6fff0' : '#5a6258'; x.lineWidth = 2; x.stroke();
      x.fillStyle = 'rgba(0,0,0,0.78)'; x.fillRect(26, 108, 78, 19); x.fillStyle = on ? CRT.fg : CRT.dim; x.font = `bold 13px ${FONT_UI}`; x.textAlign = 'center'; x.fillText((on ? '> ' : '') + names[i], 65, 122); }
  },
});
function rgba2(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function rgba(c, a) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function nearestZone(w, hotWanted) {
  let best = null, bd = 1e9; for (const z of w.zones) { if (hotWanted != null && z.hot !== hotWanted) continue; const dd = z.d - w.depth; if (dd < -z.ry * 0.5) continue; if (dd < bd) { bd = dd; best = z; } } return best;
}
