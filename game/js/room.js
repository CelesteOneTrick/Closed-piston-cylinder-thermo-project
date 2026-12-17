/* room.js - the three rooms (control room, oxygen room to the left, buoyancy room to the right): draws the prerendered pictures
   through the warp shader, runs the on-screen panels, and turns pointer / keyboard input into actions.
   The panels themselves are painted in panels.js, the ocean outside the window in art.js. */
'use strict';
const CRT = { bg: '#021008', fg: '#7dff9a', dim: '#2a7a48', mid: '#4fcf78', amber: '#ffb84a', red: '#ff5a4a', cyan: '#6ad8ff' };
const BOLT_POS = [[0, -1], [1, 0], [0, 1], [-1, 0]], MAINT_DIAL = { cx: 92, cy: 116, R: 42 };     // the four bolts around the maintenance dial (panels.js draws them, guide.js points at them)
const RW = 1600, RH = 900;                                   // internal render size (16:9)
const PANO_KEY = { front: 'control', o2: 'o2', buoy: 'buoy' };
const WRENCH = `url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='34' height='34' viewBox='0 0 34 34'><g transform='rotate(-35 17 17)'><path d='M12 2a6 6 0 0 0-1 11.9V30a3 3 0 0 0 6 0V13.9A6 6 0 0 0 22 2l-3.4 3.4a1.8 1.8 0 0 1-2.6 0L12.6 2z' fill='#ffc24a' stroke='#1a0e00' stroke-width='1.6' stroke-linejoin='round'/></g></svg>")}") 6 6, pointer`;

class Panel {
  constructor(id, w, h) { this.id = id; this.w = w; this.h = h; this.cv = mkCanvas(w, h); this.ctx = this.cv.getContext('2d'); this.tex = null; this.btn = []; }
}
// panels used by each view: [panel id, anchor name]
const VIEW_PANELS = {
  front: [['status', 'status'], ['depth', 'depth'], ['pdial', 'pdial'], ['dist', 'dist'], ['piston', 'piston'], ['horn_scr', 'horn_scr'], ['therm', 'therm'], ['fuse', 'fuse'], ['maint', 'maint']],
  o2: [['o2cyl', 'cyl'], ['o2info', 'info_scr']], buoy: [['bcyl', 'cyl'], ['binfo', 'info_scr']],
};
// clickable things per room: pt hotspots [anchor, radius in pano px]
const HOTS = {
  o2: [['valve_in', 95], ['valve_out', 95], ['valve_tank', 95], ['tank1', 120], ['tank2', 120], ['flywheel', 170]],
  buoy: [['heat', 135], ['cool', 135], ['relief', 100], ['load0', 85], ['load1', 85], ['load2', 85]],
};
const HOT_TIP = { wheel: 'STEERING WHEEL', lamp: 'EXTERIOR LIGHTS', fuse: 'FUSE PANEL', horn: 'HORN BUTTON', valve_in: 'INTAKE VALVE', valve_out: 'DISCHARGE VALVE', valve_tank: 'TANK VALVE', tank1: 'STORAGE TANK', tank2: 'STORAGE TANK', flywheel: 'FLYWHEEL (hold)', heat: 'HEAT LEVER', cool: 'COOL LEVER', relief: 'RELIEF VALVE', load0: 'LOAD: LOW', load1: 'LOAD: MED', load2: 'LOAD: HIGH' };

class Room {
  constructor(app) {
    this.app = app; this.warp = app.warp; this.A = app.assets; this.anch = this.A.anchors;
    this.yaw = 0; this.yawVel = 0; this.mouse = { x: 0.5, y: 0.5, down: false, in: false };
    this.world = null; this.view = 'front'; this.fade = 0; this.fadeDir = 0; this.pendingView = null;
    this.keys = {}; this.drag = null; this.shake = 0; this.flash = 0; this.glitch = 0;
    this.scratch = mkCanvas(512, 512); this.glowCv = makeGlowCanvas(128); this.ringCv = makeRingCanvas(128);
    Art.init(); this._buildTextures(); this._buildPanels(); this._buildOutside();
    this.repair = null; this.fuseGame = null; this.snow = []; for (let i = 0; i < 160; i++) this.snow.push({ x: Math.random() * 24 - 12, y: Math.random() * 6 - 3, z: Math.random() * 70 + 2 });
    this.t = 0; this.panelAcc = 0; this.lastHorn = -9; this.lastPing = 0; this.walletT = 0; this.warnBeep = 0; this.hover = null; this.tag = null; this.biomeName = ''; this.biomeT = 0;
  }
  // ------------------------------------------------------------------ textures & panels
  _buildTextures() {
    const W = this.warp, I = this.A.img;
    this.T = { control: W.makeTexture(I.control), o2: W.makeTexture(I.o2), buoy: W.makeTexture(I.buoy), glow: W.makeTexture(this.glowCv), ring: W.makeTexture(this.ringCv) };
    this.pano = {}; for (const k of ['control', 'o2', 'buoy']) this.pano[k] = { w: I[k].width, h: I[k].height };
    // find the window opening (transparent part of the control-room panorama) to place the outside layer exactly
    const c = mkCanvas(Math.round(I.control.width / 8), Math.round(I.control.height / 8)), x = c.getContext('2d');
    x.drawImage(I.control, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data;
    let u0 = 1e9, u1 = -1, v0 = 1e9, v1 = -1;
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j * c.width + i) * 4 + 3] < 12) { u0 = Math.min(u0, i); u1 = Math.max(u1, i); v0 = Math.min(v0, j); v1 = Math.max(v1, j); }
    this.win = u1 > 0 ? { u0: u0 * 8 - 8, u1: (u1 + 1) * 8 + 8, v0: v0 * 8 - 8, v1: (v1 + 1) * 8 + 8 } : { u0: 1000, u1: 3480, v0: 70, v1: 680 };
    this.wheelCv = mkCanvas(420, 420); this.wheelTex = W.makeTexture(this.wheelCv);
  }
  _buildOutside() {
    const w = this.win, Wc = 1536, Hc = Math.round(Wc * (w.v1 - w.v0) / (w.u1 - w.u0));
    this.out = { cv: mkCanvas(Wc, Hc), w: Wc, h: Hc, kx: Wc / (w.u1 - w.u0), ky: Hc / (w.v1 - w.v0) };
    this.out.ctx = this.out.cv.getContext('2d'); this.out.tex = this.warp.makeTexture(this.out.cv);
  }
  _buildPanels() {
    const P = {}, mk = (id, w, h) => { P[id] = new Panel(id, w, h); P[id].tex = this.warp.makeTexture(P[id].cv); return P[id]; };
    mk('status', 316, 246); mk('depth', 480, 300); mk('pdial', 360, 300); mk('dist', 130, 200); mk('piston', 810, 460);
    mk('horn_scr', 340, 190); mk('therm', 560, 244); mk('fuse', 300, 360); mk('maint', 360, 192);
    mk('o2cyl', 300, 620); mk('o2info', 440, 270); mk('gauge1', 128, 128); mk('gauge2', 128, 128);
    mk('bcyl', 340, 604); mk('binfo', 430, 260); mk('bgauge', 128, 128); mk('brelief', 150, 150); mk('bw0', 130, 130); mk('bw1', 130, 130); mk('bw2', 130, 130); mk('ind_heat', 300, 150); mk('ind_cool', 216, 150);
    this.P = P; this.pistonViz = new PistonDisplay('crt'); this.pistonViz.maxPts = 300;
  }
  enter(world) {
    this.world = world; this.view = 'front'; this.yaw = 0; this.fade = 1; this.fadeDir = -1; this.repair = null; this.fuseGame = null; this.t = 0; this.pendingView = null;
    this.flash = 0; this.shake = 0; this.glitch = 0; this.pistonViz.clear(); this.walletT = 0; this.warnBeep = 0; this.alarmUntil = 0; this.hissAt = 0; Wildlife.reset(); this.drag = null; this.keys = {}; this.biomeName = '';
    this.lastAlarm = 0; this.hl = null; this.hornIn = false; if (this.app.guide) this.app.guide.reset(); this.app.onView && this.app.onView('front');
  }
  // ------------------------------------------------------------------ view switching
  go(view) { if (this.view === view || this.pendingView || !this.world || this.world.done) return; this.pendingView = view; this.fadeDir = 1; this.drag = null; }
  toggleRoom(v) { if (v === 'o2' && !this.app.has('o2room')) return; this.go(this.view === v ? 'front' : v); }
  // ------------------------------------------------------------------ update
  update(dt) {
    this.dtLast = dt;
    const w = this.world; if (!w) return; this.t += dt;
    if (this.fadeDir !== 0) {
      this.fade = clamp(this.fade + this.fadeDir * dt * 2.6, 0, 1);
      if (this.fadeDir > 0 && this.fade >= 1) { this.view = this.pendingView; this.pendingView = null; this.yaw = this.view === 'o2' ? -0.2 : 0; this.fadeDir = -1; this.panelAcc = 1; this.app.onView && this.app.onView(this.view); }
      else if (this.fadeDir < 0 && this.fade <= 0) this.fadeDir = 0;
    }
    // pan: FNaF style - the edges of the screen turn the camera, the middle holds it
    const range = this.view === 'front' ? 1.03 : 0.53;
    if (!this.drag) {
      const nx = (this.mouse.x - 0.5) * 2; let v = 0; const k = Math.abs(nx);
      if (this.mouse.in && k > 0.45) v = Math.sign(nx) * smooth(0.45, 1.0, k) * 1.6;
      if (this.keys['ArrowLeft'] || this.keys['q'] || this.keys['Q']) v = -1.3; if (this.keys['ArrowRight'] || this.keys['e'] || this.keys['E']) v = 1.3;
      this.yawVel += (v - this.yawVel) * Math.min(1, dt * 7); this.yaw = clamp(this.yaw + this.yawVel * dt, -range, range);
    } else this.yawVel *= 0.8;
    if (this.app.world && this.app.world.tour && this.hl && this._hlP && this.view === 'front' && !this.drag && !(this.mouse.in && Math.abs(this.mouse.x - 0.5) > 0.22)) {   // the tour turns the camera to what it is pointing at
      const x = this._hlP[0]; if (x < 330) this.yaw = clamp(this.yaw - dt * 0.9, -range, range); else if (x > 950) this.yaw = clamp(this.yaw + dt * 0.9, -range, range); }
    if (!this.hl) this._hlP = null;
    // ---- input to the world: the sub moves only while the wheel is held (mouse on the wheel, or A / D / W)
    const front = this.view === 'front' && !this.pendingView; let wheel = 0, go = false;
    if (front) {
      if (this.drag && this.drag.type === 'wheel') { wheel = this.drag.val; go = true; }
      if (this.keys['a'] || this.keys['A']) { wheel = -1; go = true; } if (this.keys['d'] || this.keys['D']) { wheel = 1; go = true; }
      if (this.keys['w'] || this.keys['W'] || this.keys['ArrowUp']) go = true;
    }
    const horn = front && ((this.drag && this.drag.type === 'horn') || this.keys[' '] || this.keys['h'] || this.keys['H']);
    this.hornIn = !!horn;
    const gd = this.app.guide, vw = this.pendingView && this.fade > 0.5 ? this.pendingView : this.view;
    if (gd) gd.update(dt, this, w);
    w.guideLock = gd && gd.active ? gd.cur.id : null;                     // no fish or equipment failures while a guide is running
    if (gd && gd.frozen) w.view = vw; else w.update(dt, { wheel, go, horn, view: vw });          // a guide step that only needs reading stops the clock
    if (this.view === 'o2' || this.pendingView === 'o2') this._compressor(dt);
    this._events(w, dt);
    // effects
    const fx = this.warp.fx; fx.time = this.t;
    this.shake = Math.max(0, this.shake - dt * 2.2); this.flash = Math.max(0, this.flash - dt * 1.6); this.glitch = Math.max(0, this.glitch - dt * 1.5);
    const sc = w.creature.state === 'windup' || w.lev.state === 'windup';
    fx.damage = this.flash; fx.glitch = Math.max(this.glitch, sc ? 0.35 + 0.3 * Math.sin(this.t * 20) : 0, ['omen', 'approach', 'charge'].includes(this.world.gl.state) ? 0.12 + 0.12 * Math.abs(Math.sin(this.t * 9.3) * Math.sin(this.t * 2.1)) : 0, this.world.gl.state === 'swallowed' ? 0.3 : 0);
    fx.alarm = w.critical() ? 0.45 : 0; fx.flicker = (w.lightLevel < 0.5 && Math.random() < 0.05 ? 0.6 : 0) + (sc && Math.random() < 0.25 ? 0.7 : 0);
    fx.dark = w.cabinLamp ? 0.1 : 0.4;
    // audio loops
    const S = Sound; if (S.ready) {
      S.loop('hum', 0.35); S.loop('bubbles', 0.12);
      const hc = this.view === 'o2' && ((this.drag && this.drag.type === 'flywheel') || this.keys['w']); const cl = S.loop('compressor', 0); cl && cl.set(hc ? 0.5 : 0, 0.15);
      if (w.critical()) { this.lastAlarm -= dt; this.critT = (this.critT || 0) + dt; if (this.lastAlarm <= 0 && this.critT < 9) { this.playAlarm(0.35); this.lastAlarm = 4.2; } }   // the siren sounds for about 9 s, then falls silent until the danger clears and returns
      else this.critT = 0;
      if (w.warnZ != null) { this.warnBeep -= dt; if (this.warnBeep <= 0) { S.beep(1040, 0.08, 0.5); this.warnBeep = clamp(w.warnZ / 36 * 0.55, 0.1, 0.55); } } else this.warnBeep = 0;
      const lh = S.loop('lev_hum', 0); if (lh) lh.set(w.lev.state !== 'none' && w.lev.state !== 'flee' ? clamp(1 - w.lev.z / 110, 0.1, 0.9) * 0.6 : 0, 0.4);
    }
    this.pistonViz.record(w.bs.gas, dt);
    this.walletT = Math.max(0, this.walletT - dt);
    this.panelAcc += dt; this._panelDirty = this.panelAcc > 0.05; if (this._panelDirty) this.panelAcc = 0;
    this._repairTick(dt); this._fuseTick(dt);
    this.lastPing -= dt; if (this.lastPing <= 0 && S.ready) { S.play('sonar', { vol: 0.25, pan: Math.random() * 2 - 1 }); this.lastPing = 25 + Math.random() * 20; }
    this._updateHighlight();
  }
  _events(w, dt) {
    const S = Sound;
    for (const e of w.ev) {
      if (e.type === 'hit') { this.flash = 1; this.shake = 1; S.play('impact', { vol: 0.8, pan: e.x / 10 }); }
      else if (e.type === 'wreck') S.play('sonar', { vol: 0.5, rate: 0.7 });
      else if (e.type === 'env') { S.play('sonar', { vol: 0.45, rate: 0.55 }); S.play('popup', { vol: 0.5 }); }
      else if (e.type === 'glitch_omen') { S.glitch(0.7, 0.5); S.play('sonar', { vol: 0.5, rate: 0.4 }); this.glitch = 1; }
      else if (e.type === 'glitch_near') { S.glitch(0.8, 0.6); S.play('lev_spawn', { vol: 0.9, rate: 0.6 }); this.glitch = 1; }
      else if (e.type === 'glitch_roar') { S.glitch(1, 0.9); S.play('lev_roar', { vol: 1, rate: 0.7 }); S.play('roar', { vol: 0.8, rate: 0.5 }); this.glitch = 1; this.shake = 1; }
      else if (e.type === 'glitch_swallow') { S.glitch(1, 0.7); S.play('impact', { vol: 1, rate: 0.6 }); S.play('sting', { vol: 0.9 }); this.shake = 1.5; this.flash = 1; this.app.onView && this.app.onView(this.view); }
      else if (e.type === 'glitch_spit') { S.play('impact', { vol: 1 }); S.glitch(0.9, 0.5); this.shake = 1.5; this.flash = 0.8; this.app.onView && this.app.onView(this.view); }
      else if (e.type === 'glitch_gone') { S.glitch(0.5, 0.4); }
      else if (e.type === 'treasure') { S.play('cash', { vol: 0.9 }); S.play('pickup', { vol: 0.7 }); this.walletT = 3; this.app.walletPop && this.app.walletPop(e.v); }
      else if (e.type === 'sample') { S.play('pickup', { vol: 0.7 }); this.walletT = 3; this.app.walletPop && this.app.walletPop(e.v); }
      else if (e.type === 'roar') { S.play('fish_attack', { vol: 1 }); S.play('roar', { vol: 0.5, rate: 1.25 }); this.glitch = 1; }
      else if (e.type === 'lev_roar') { S.play('lev_roar', { vol: 1 }); S.play('lev_spawn', { vol: 0.8, rate: 0.8 }); this.glitch = 1; this.shake = 0.6; }
      else if (e.type === 'lev_near') { S.play('lev_spawn', { vol: 0.9 }); this.app.say && this.app.say('SOMETHING HUGE IS IN THE DARK...', 3); }
      else if (e.type === 'lev_scare') { S.play('lev_flee', { vol: 1 }); this.glitch = 0.6; }
      else if (e.type === 'creature_near') S.play('fish_spawn', { vol: 0.9 });
      else if (e.type === 'scare') { S.play('horn', { vol: 1 }); this.glitch = 0.5; }
      else if (e.type === 'fuse') { S.play('flicker', { vol: 0.7 }); this.glitch = 0.4; }
      else if (e.type === 'trip') { S.play('flicker', { vol: 0.8 }); this.flash = 0.7; }
      else if (e.type === 'creak') S.play('creak', { vol: 0.35 * e.v, rate: 0.8 + Math.random() * 0.4 });
      else if (e.type === 'o2add') { if (this.t >= (this.hissAt || 0)) { this.hissAt = this.t + 1.1; S.play('hiss', { vol: 0.35 }); } }      // ONE hiss at a time (it used to fire every frame while air flowed)
      else if (e.type === 'repair') S.play('click', { vol: 0.8 });
      else if (e.type === 'horn_break') S.play('impact', { vol: 0.5, rate: 1.4 });
      else if (e.type === 'overheat') this.playAlarm(0.5);
      else if (e.type === 'temp_event' || e.type === 'buoy_event') S.play('popup', { vol: 0.6 });
      else if (e.type === 'warn') S.beep(1040, 0.12, 0.6);
      else if (e.type === 'strike' || e.type === 'lev_strike') { S.play('sting', { vol: 1 }); }
      else if (e.type === 'fail') { if (e.reason === 'pressure') { S.play('implode', { vol: 1 }); this.flash = 1; this.shake = 1.5; } }
    }
    w.ev.length = 0;
    if (w.hornHeld && w.hornInt > 0 && this.t - this.lastHorn > 1.3) { Sound.play('horn', { vol: 0.9 }); this.lastHorn = this.t; }
  }
  _compressor(dt) {
    const w = this.world, c = w.comp; let dir = 0;
    if (this.drag && this.drag.type === 'flywheel') dir = (c.intake && !c.discharge) ? -1 : 1;
    if (this.keys['w'] || this.keys['W']) dir = (c.intake && !c.discharge) ? -1 : 1;
    w.compressorStep(dt, dir);
  }

  // ------------------------------------------------------------------ highlights (what to press next)
  // ONE alarm at a time: several alerts at once must not stack copies of the siren on top of each other
  playAlarm(vol) { if (this.t < (this.alarmUntil || 0)) return; this.alarmUntil = this.t + 4.2; Sound.play('alarm', { vol }); }
  _updateHighlight() {
    const w = this.world; this.hl = null;
    if (this.fade > 0.6 || (this.app.save && this.app.save.noHl)) return;
    const gd = this.app.guide;
    if (gd && gd.active) {                                          // a guided walkthrough decides what glows
      const t = gd.target;
      if (t && t.panel && this.view === 'front') this.hl = { panel: t.panel, lx: t.lx, ly: t.ly, tip: t.tip || '', hold: false, label: '' };
      else if (t && t.id && (t.id === 'horn' ? this.view === 'front' : !!(this.anch[PANO_KEY[this.view]] || {})[t.id])) this.hl = { id: t.id, hold: !!t.hold, label: '', tip: t.tip || '' };
      else this.hl = { id: null, label: '' };
      return;
    }
    if (this.view === 'o2') { const s = w.o2Step(); if (s.id) this.hl = { id: s.id, label: s.msg, hold: s.id === 'flywheel' }; else this.hl = { id: null, label: s.msg }; }
    else if (this.view === 'buoy') { const s = w.buoyHint(); this.hl = { id: s.id, label: s.msg, hold: false }; }
  }
  _drawHighlights() {
    const W = this.warp, gl = W.gl, hl = this.hl; if (!hl || (!hl.id && !hl.panel)) { this._setTag(null); return; }
    const key = PANO_KEY[this.view]; let pt, r0;
    if (hl.panel) {                                                    // a spot on a control-room panel: bilinear point inside its quad
      const q = (this.anch.control[hl.panel] || {}).p, P = this.P[hl.panel]; if (!q) { this._setTag(null); return; }
      const u = hl.lx == null ? 0.5 : hl.lx / P.w, v = hl.ly == null ? 0.5 : hl.ly / P.h, m = (i, k) => (1 - u) * (1 - v) * q[0][k] + u * (1 - v) * q[1][k] + u * v * q[2][k] + (1 - u) * v * q[3][k];
      pt = [m(0, 0), m(0, 1)]; r0 = hl.lx == null ? 170 : 52;
    } else {
      const a = this.anch[key][hl.id]; if (!a) { this._setTag(null); return; } pt = a.p; r0 = hl.id === 'flywheel' ? 190 : hl.id.startsWith('tank') ? 150 : hl.id === 'horn' ? 100 : 120;
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6), r = r0 * (0.9 + 0.12 * pulse);
    gl.blendFunc(gl.ONE, gl.ONE);
    W.glow(this.T.ring, pt[0], pt[1], r, [1.0, 0.8 * (0.7 + 0.3 * pulse), 0.2, 1]); W.glow(this.T.glow, pt[0], pt[1], r * 0.9, [0.55 * pulse, 0.4 * pulse, 0.05, 1]);
    const p = W.project(pt[0], pt[1]); this._hlP = p; this._setTag(p, hl);
  }
  _setTag(p, hl) {
    const el = this.app.tagEl; if (!el) return; if (!p && !hl) { el.style.display = 'none'; return; }
    const sx = 0.8; let x = p ? p[0] * sx : -100, y = p ? p[1] * sx : 360, arrow = '';
    if (!p || x < 40 || x > 1240) { const left = !p ? (this.yaw > 0 ? false : true) : x < 40; x = left ? 60 : 1220; arrow = left ? '&#9664; ' : ' &#9654;'; }
    el.style.display = 'block'; el.innerHTML = `${arrow && arrow.includes('9664') ? arrow : ''}${hl.hold ? 'HOLD: ' : 'CLICK: '}${hl.tip || (hl.id ? HOT_TIP[hl.id] : '')}${arrow && arrow.includes('9654') ? arrow : ''}`;
    el.style.left = Math.round(clamp(x, 70, 1210)) + 'px'; el.style.top = Math.round(clamp(y - 90, this.app.guide && this.app.guide.active ? 190 : 40, 650)) + 'px';
  }

  // ------------------------------------------------------------------ rendering
  render() {
    const w = this.world; if (!w) return; const W = this.warp, view = this.view, front = view === 'front', key = PANO_KEY[view];
    if (this._panelDirty) this._drawPanels();
    const pano = this.pano[key], sh = this.shake * (Math.random() - 0.5) * 0.012;
    W.begin(pano, this.yaw + sh);
    const gl = W.gl;
    if (front) {
      this._drawOutside(); W.update(this.out.tex);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const win = this.win; W.drawRect(this.out.tex, win.u0, win.v0, win.u1, win.v1, [1, 1, 1, 1], 0, 64, 12);
    }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    W.drawRect(this.T[key], 0, 0, pano.w, pano.h, [1, 1, 1, 1], 0, 112, 20);
    // screens: additive
    gl.blendFunc(gl.ONE, gl.ONE);
    const dim = w.batt <= 0 ? 0.12 : 0.78;
    for (const [id, an] of VIEW_PANELS[view]) {
      const P = this.P[id], q = this.anch[key][an]; if (!q) continue;
      if (this._panelDirty) W.update(P.tex);
      W.drawQuad(P.tex, q.p, [dim, dim, dim, 1], 1, 6);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (view === 'o2') for (const [id, an] of [['gauge1', 'gauge1'], ['gauge2', 'gauge2']]) { const a = this.anch.o2[an].p, r = 52; if (this._panelDirty) W.update(this.P[id].tex); W.drawQuad(this.P[id].tex, [[a[0] - r, a[1] - r], [a[0] + r, a[1] - r], [a[0] + r, a[1] + r], [a[0] - r, a[1] + r]], [1, 1, 1, 1], 1, 2); }
    if (view === 'buoy') { const a = this.anch.buoy.gauge.p, r = 56; if (this._panelDirty) W.update(this.P.bgauge.tex); W.drawQuad(this.P.bgauge.tex, [[a[0] - r, a[1] - r], [a[0] + r, a[1] - r], [a[0] + r, a[1] + r], [a[0] - r, a[1] + r]], [1, 1, 1, 1], 1, 2); }
    if (view === 'buoy') for (const [id, an, rr] of [['brelief', 'relief', 74], ['bw0', 'load0', 64], ['bw1', 'load1', 64], ['bw2', 'load2', 64]]) { const a = this.anch.buoy[an].p; if (this._panelDirty) W.update(this.P[id].tex); W.drawQuad(this.P[id].tex, [[a[0] - rr, a[1] - rr], [a[0] + rr, a[1] - rr], [a[0] + rr, a[1] + rr], [a[0] - rr, a[1] + rr]], [1, 1, 1, 1], 1, 2); }
    if (view === 'buoy') for (const id of ['ind_heat', 'ind_cool']) { if (this._panelDirty) W.update(this.P[id].tex); W.drawQuad(this.P[id].tex, this.anch.buoy[id].p, [1, 1, 1, 1], 1, 2); }
    if (front) { this._drawWheel(); W.update(this.wheelTex); W.drawQuad(this.wheelTex, this.anch.control.wheel.p, [1, 1, 1, 1], 1, 6); }
    gl.blendFunc(gl.ONE, gl.ONE);
    if (front) {
      const A = this.anch.control, blink = 0.5 + 0.5 * Math.sin(this.t * 6);
      const wl = A.warnlamp.p, crit = w.critical(), anyAlarm = Object.values(w.alarm).some((x) => x), coll = w.warnZ != null;
      const col = coll ? [1.0 * blink, 0.1, 0.05, 1] : crit ? [1.0 * blink, 0.1, 0.05, 1] : anyAlarm ? [1.0, 0.55 * blink, 0.05, 1] : [0.1, 0.8, 0.25, 1];
      W.glow(this.T.glow, wl[0], wl[1], 55, col.map((x, i) => (i < 3 ? x * 0.9 : 1)));
      if (crit || coll) W.glow(this.T.glow, 3310, 95, 140, [0.9 * blink, 0.05, 0.02, 1]);
      const hp = A.horn.p; const hh = w.hornHeld ? 0.9 : (w.hornBroken ? 0.1 + 0.3 * blink : 0.25);
      W.glow(this.T.glow, hp[0], hp[1], 90, [hh, 0.05 * hh, 0.02 * hh, 1]);
      if (!w.fuse) { const fl = 0.35 + 0.5 * blink, lp = A.lamp.p; W.glow(this.T.glow, lp[0], lp[1] + 60, 70, [fl, 0.05, 0.02, 1]); }
    }
    if (view === 'o2') { const c = w.comp, k = clamp((c.T - 300) / 250, 0, 1); if (k > 0.02) { const a = this.anch.o2.cyl.p; W.glow(this.T.glow, (a[0][0] + a[1][0]) / 2, (a[0][1] + a[3][1]) / 2, 260, [k, 0.35 * k, 0.12 * k, 1]); } }
    if (view === 'buoy') { const bs = w.bs, hf = BuoySystem.frac(bs.heat), cf = BuoySystem.frac(bs.cool), pu = 0.7 + 0.3 * Math.sin(this.t * 7);
      if (hf) { const a = this.anch.buoy.heat.p; W.glow(this.T.glow, a[0] - 40, a[1] - 20, 110 + 40 * hf, [0.9 * hf * pu, 0.2 * hf, 0.05, 1]); } if (cf) { const a = this.anch.buoy.cool.p; W.glow(this.T.glow, a[0] - 40, a[1] - 20, 110 + 40 * cf, [0.1, 0.45 * cf * pu, 0.9 * cf, 1]); } }
    this._drawHighlights();
    W.end(this.t);
  }
  _drawWheel() {
    const w = this.world, c = this.wheelCv, x = c.getContext('2d'), im = this.A.img.wheel;
    x.clearRect(0, 0, c.width, c.height); x.save(); x.translate(c.width / 2, c.height / 2); x.rotate(w.wheelAngle * 1.15); x.drawImage(im, -c.width / 2, -c.height / 2, c.width, c.height); x.restore();
  }

  // ------------------------------------------------------------------ the window (dynamic outside layer)
  _proj(X, Y, Z) {
    const pa = this.pano.control, w = this.win, o = this.out, th = Math.atan2(X, Z), h = Y / Math.hypot(X, Z);
    const u = pa.w / 2 + this.warp.R * th, v = pa.h / 2 - this.warp.R * h;
    return [(u - w.u0) * o.kx, (v - w.v0) * o.ky];
  }
  _sprite(ctx, key, X, Y, Z, rad, bright, rot, tintRGB) {
    const im = this.A.img[key]; if (!im) return;
    const p = this._proj(X, Y, Z), px = this.warp.R * (2 * rad / Math.max(Z, 1.2)) * this.out.kx;
    if (px < 2 || p[0] < -px || p[0] > this.out.w + px) return;
    const s = this.scratch, sx = s.getContext('2d'), S = 512;
    sx.clearRect(0, 0, S, S); sx.save(); sx.translate(S / 2, S / 2); sx.rotate(rot || 0); sx.drawImage(im, -S / 2, -S / 2, S, S); sx.restore();
    sx.globalCompositeOperation = 'source-atop';
    const t = tintRGB || [2, 10, 18]; sx.fillStyle = `rgba(${t[0]},${t[1]},${t[2]},${clamp(1 - bright, 0, 1)})`; sx.fillRect(0, 0, S, S); sx.globalCompositeOperation = 'source-over';
    ctx.drawImage(s, p[0] - px / 2, p[1] - px / 2, px, px);
  }
  _drawOutside() {
    const w = this.world, o = this.out, ctx = o.ctx; Art.scene(this);
    // collision warning drawn over the window: red border and text
    if (w.warnZ != null) { const b = 0.5 + 0.5 * Math.sin(this.t * 14); ctx.strokeStyle = `rgba(255,50,30,${0.3 + 0.5 * b})`; ctx.lineWidth = 14; ctx.strokeRect(7, 7, o.w - 14, o.h - 14); ctx.fillStyle = `rgba(255,70,50,${0.55 + 0.4 * b})`; ctx.font = `bold 40px ${FONT_UI}`; ctx.textAlign = 'center'; ctx.fillText('!! COLLISION !!', o.w / 2, 64); }
    if (!w.moving && w.t > 1 && this.view === 'front' && !w.done) { ctx.fillStyle = 'rgba(180,220,255,0.55)'; ctx.font = `bold 22px ${FONT_UI}`; ctx.textAlign = 'center'; if (!this._everMoved && w.depth < 1) ctx.fillText('HOLD THE WHEEL (or W) TO DIVE', o.w / 2, o.h - 26); }
    if (w.moving) this._everMoved = true;
  }

  // is the centre of a control-room panel comfortably on screen?
  panelOnScreen(name) {
    const q = this.anch.control[name]; if (!q || this.view !== 'front') return false; const pts = this._quadScreen(q.p); if (!pts) return false;
    const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4; return cx > 110 && cx < RW - 110 && cy > 100 && cy < RH - 40;
  }
  // ------------------------------------------------------------------ minigames
  _startRepair() { const S = this.world.S; this.repair = { order: [0, 2, 1, 3], idx: 0, done: [0, 0, 0, 0], need: S.boltClicks, needle: 0, dir: 1, msg: '', msgT: 0, msgOk: true, speed: 1.05 }; }
  _repairTick(dt) {
    const r = this.repair; if (!r) return; r.needle += r.dir * dt * r.speed * (0.9 + 0.07 * (this.world._tier ? this.world._tier() : 0)); if (r.needle > 1) { r.needle = 1; r.dir = -1; } if (r.needle < 0) { r.needle = 0; r.dir = 1; } r.msgT -= dt;
  }
  _strike(i) {
    const r = this.repair, S = this.world.S; if (!r) return; const zw = 0.26 * S.torqueWin;
    if (i !== r.order[r.idx]) { r.msg = 'WRONG BOLT: USE THE NUMBERED ORDER'; r.msgOk = false; r.msgT = 1.2; Sound.play('impact', { vol: 0.3, rate: 1.8 }); return; }
    if (Math.abs(r.needle - 0.5) <= zw / 2) { r.done[i]++; r.msg = 'GOOD'; r.msgOk = true; r.msgT = 0.6; Sound.play('wrench', { vol: 0.7 }); if (r.done[i] >= r.need) { r.idx++; if (r.idx >= 4) { this.world.repairHorn(); this.repair = null; } } }
    else { r.done[i] = Math.max(0, r.done[i] - 1); r.msg = 'OFF TARGET'; r.msgOk = false; r.msgT = 0.8; Sound.play('impact', { vol: 0.25, rate: 2 }); }
  }
  _startFuse() { const L = this.world.S.fuseSeq, seq = []; for (let k = 0; k < L; k++) seq.push(Math.floor(Math.random() * 5)); this.fuseGame = { seq, phase: 'show', t: 0, lit: -1, idx: 0, press: -1, pt: 0 }; }
  _fuseTick(dt) {
    const g = this.fuseGame; if (!g) return; g.t += dt; g.pt -= dt; if (g.pt <= 0) g.press = -1;
    if (g.phase === 'show') { const k = Math.floor(g.t / 0.65); if (k >= g.seq.length) { g.phase = 'input'; g.lit = -1; g.idx = 0; } else { g.lit = (g.t % 0.65) < 0.45 ? g.seq[k] : -1; } }
    else if (g.phase === 'ok' || g.phase === 'bad') { if (g.t > 0.8) { if (g.phase === 'ok') { this.world.fixFuse(); this.fuseGame = null; } else { g.phase = 'show'; g.t = 0; g.idx = 0; } } }
  }
  _brk(i) {
    const g = this.fuseGame; if (!g || g.phase !== 'input') return; g.press = i; g.pt = 0.15; Sound.play('click', { vol: 0.6 });
    if (g.seq[g.idx] === i) { g.idx++; if (g.idx >= g.seq.length) { g.phase = 'ok'; g.t = 0; } } else { g.phase = 'bad'; g.t = 0; Sound.play('impact', { vol: 0.3, rate: 1.8 }); }
  }

  // ------------------------------------------------------------------ pointer
  _screenPt(ev) { const r = this.app.stageRect(); return [(ev.clientX - r.left) / r.width * RW, (ev.clientY - r.top) / r.height * RH, (ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height]; }
  _quadScreen(q) { const pts = q.map((p) => this.warp.project(p[0], p[1])); return pts.every((p) => p) ? pts : null; }
  _hitPanel(name, sx, sy) {
    const q = this.anch.control[name]; if (!q) return null; const pts = this._quadScreen(q.p); if (!pts || !inPoly(pts, sx, sy)) return null;
    const l = quadLocal(pts, sx, sy); if (!l) return null; const P = this.P[name]; return [l[0] * P.w, l[1] * P.h];
  }
  _pt(name, rad, sx, sy) { const a = this.anch[PANO_KEY[this.view]][name]; if (!a) return false; const p = this.warp.project(a.p[0], a.p[1]); if (!p) return false; const s = this.warp.F / this.warp.R; return Math.hypot(p[0] - sx, p[1] - sy) < rad * s; }
  _panelBtn(name, lx, ly) { const P = this.P[name]; for (const b of P.btn) if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) return b; return null; }
  // what is under the pointer? {type, id}
  _pick(sx, sy) {
    if (this.world.done || this.fade > 0.5) return null;
    if (this.view === 'front') {
      if (this._pt('horn', 85, sx, sy)) return { type: 'horn' };
      const wq = this._quadScreen(this.anch.control.wheel.p); if (wq && inPoly(wq, sx, sy)) return { type: 'wheel', wq };
      const cp = this.warp.project(1600, 160); if (cp && Math.abs(sx - cp[0]) < 45 * this.warp.F / this.warp.R && sy < cp[1] + 150) return { type: 'chain' };
      for (const n of ['fuse', 'maint']) { const l = this._hitPanel(n, sx, sy); if (l) { const b = this._panelBtn(n, l[0], l[1]); if (b) return { type: 'panel', name: n, b }; } }
      return null;
    }
    for (const [id, rad] of HOTS[this.view]) if (this._pt(id, rad, sx, sy)) return { type: 'hot', id };
    return null;
  }
  move(ev) {
    const p = this._screenPt(ev); this.mouse.x = p[2]; this.mouse.y = p[3]; this.mouse.in = true; if (this.drag) this._dragMove(p[0], p[1]);
    if (this.world && !this.drag) { const h = this._pick(p[0], p[1]); this.hover = h; this.app.setCursor(h ? WRENCH : ''); } else if (this.drag) this.app.setCursor(WRENCH);
  }
  leave() { this.mouse.in = false; }
  down(ev) {
    Sound.unlock(); const [sx, sy] = this._screenPt(ev); this.mouse.down = true; const h = this._pick(sx, sy); if (!h) return;
    if (h.type === 'horn') { this.drag = { type: 'horn' }; return; }
    if (h.type === 'wheel') { const wq = h.wq; this.drag = { type: 'wheel', val: 0, cx: (wq[0][0] + wq[1][0] + wq[2][0] + wq[3][0]) / 4, rad: Math.abs(wq[1][0] - wq[0][0]) * 0.5 }; this._dragMove(sx, sy); return; }
    if (h.type === 'chain') { this.world.cabinLamp = !this.world.cabinLamp; Sound.play('click', { vol: 0.7 }); return; }
    if (h.type === 'panel') { this._panelDown(h.name, h.b); return; }
    if (h.type === 'hot') this._hotDown(h.id);
  }
  up() { this.mouse.down = false; if (this.drag) { if (this.drag.type === 'wheel') this.drag.val = 0; this.drag = null; } }
  _dragMove(sx, sy) { const d = this.drag; if (d && d.type === 'wheel') d.val = clamp((sx - d.cx) / (d.rad * 0.75), -1, 1); }
  _hotDown(id) {
    const w = this.world, c = w.comp, bs = w.bs;
    if (id === 'flywheel') { this.drag = { type: 'flywheel' }; return; }
    if (id === 'valve_in') { c.intake = !c.intake; if (c.intake) c.discharge = false; Sound.play('valve', { vol: 0.8 }); }
    else if (id === 'valve_out') { c.discharge = !c.discharge; if (c.discharge) c.intake = false; Sound.play('valve', { vol: 0.8 }); }
    else if (id === 'valve_tank' || id === 'tank1' || id === 'tank2') w.toggleFeed();
    else if (id === 'heat') { if (bs.cycleHeat()) Sound.play('click', { vol: 0.9 }); else Sound.play('impact', { vol: 0.3, rate: 2 }); }
    else if (id === 'cool') { if (bs.cycleCool()) Sound.play('click', { vol: 0.9 }); else Sound.play('impact', { vol: 0.3, rate: 2 }); }
    else if (id === 'relief') { if (bs.vent()) Sound.play('hiss', { vol: 0.9 }); }
    else if (id.startsWith('load')) { if (bs.setLoad(+id.slice(4))) Sound.play('wrench', { vol: 0.7 }); }
  }
  _panelDown(name, b) {
    const w = this.world; Sound.play('click', { vol: 0.7 });
    if (b.id === 'lamp') w.toggleLamp();
    else if (b.id === 'fuse' && !this.fuseGame) { if (!w.fuse) this._startFuse(); }
    else if (b.id.startsWith('brk')) this._brk(+b.id.slice(3));
    else if (b.id === 'repair') { if (w.hornInt < 95) this._startRepair(); }
    else if (b.id === 'cancel') this.repair = null;
    else if (b.id.startsWith('bolt')) this._strike(+b.id.slice(4));
  }
  key(k, down) {
    if (down && this.keys[k]) return;                                   // ignore auto-repeat
    this.keys[k] = down; if (!down || !this.world || this.world.done) return;
    if (k === 'l' || k === 'L') { this.world.toggleLamp(); Sound.play('click', { vol: 0.6 }); }
    else if (k === 'f' || k === 'F') this.toggleRoom('o2'); else if (k === 'b' || k === 'B') { if (this.app.has('buoyroom')) this.toggleRoom('buoy'); }
  }
}
function makeRingCanvas(s = 128) {
  const c = mkCanvas(s, s), x = c.getContext('2d'); const g = x.createRadialGradient(s / 2, s / 2, s * 0.34, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.62, 'rgba(255,255,255,0.95)'); g.addColorStop(0.8, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s); return c;
}
