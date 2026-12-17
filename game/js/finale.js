/* finale.js - the end of voyage 6: the encounter at the bottom, the radio, the choice, and the two endings.
   It is a self-contained 2D scene on its own canvas (#fin-cv), so it cannot disturb the main renderer.
   Phases: enc (the Null at the window) -> choice -> return (radio, radar, EMERGENCY BLOW chase to the surface)
                                               \-> discovery (the structure, the lights go out)  */
'use strict';
const FW = 1280, FH = 720;
const rnd = (a, b) => a + Math.random() * (b - a);

class Finale {
  constructor(app) {
    this.app = app; this.w = app.world; this.el = $('#fin'); this.cv = $('#fin-cv'); this.g = this.cv.getContext('2d');
    this.phase = 'enc'; this.t = 0; this.pt = 0; this.keys = {}; this.mx = null; this.hover = -1; this.active = false; this.shake = 0; this.flash = 0;
    this.snow = Array.from({ length: 90 }, () => ({ x: rnd(0, FW), y: rnd(0, FH), s: rnd(0.4, 1.6), v: rnd(20, 70) }));
    this.radio = null; this.fin = false; this.lastSnd = {};
  }
  start() {
    this.active = true; this.el.style.display = 'block'; $('#hud').style.display = 'none'; Sound.stopAll(); this.setPhase('enc');
    this._kd = (e) => { const k = e.key.toLowerCase(); if (['a', 'd', 's', 'arrowleft', 'arrowright', 'arrowdown', ' '].includes(k)) { this.keys[k] = true; this.mouseOn = false; e.stopImmediatePropagation(); e.preventDefault(); } };
    this._ku = (e) => { const k = e.key.toLowerCase(); if (this.keys[k]) { this.keys[k] = false; e.stopImmediatePropagation(); } };
    window.addEventListener('keydown', this._kd, true); window.addEventListener('keyup', this._ku, true);
    this._mm = (e) => { const r = this.cv.getBoundingClientRect(); this.mouseOn = true; this.mx = (e.clientX - r.left) / r.width * FW; this.my = (e.clientY - r.top) / r.height * FH; };
    this._mc = () => this.click(); this.cv.addEventListener('mousemove', this._mm); this.cv.addEventListener('click', this._mc);
  }
  stop() {
    this.active = false; this.el.style.display = 'none'; Sound.chase(false); Sound.stopAll();
    window.removeEventListener('keydown', this._kd, true); window.removeEventListener('keyup', this._ku, true);
    this.cv.removeEventListener('mousemove', this._mm); this.cv.removeEventListener('click', this._mc);
  }
  setPhase(p) { this.phase = p; this.pt = 0; this.said = {}; this.radio = null; if (p === 'chase') this.initChase(); }
  // ------------------------------------------------------------------ radio box (typed text)
  say(who, text, key, hold = 2.2) {
    if (this.said[key]) return; this.said[key] = 1; this.radio = { who, text, t: 0, hold };
    Sound.glitch(0.25, 0.3); Sound.beep(1400, 0.06, 0.3);
  }
  radioDone() { return !this.radio || this.radio.t > this.radio.text.length / 34 + this.radio.hold; }
  // ------------------------------------------------------------------ main update
  update(dt) {
    if (!this.active) return; dt = Math.min(dt, 0.05); this.t += dt; this.pt += dt; this.shake = Math.max(0, this.shake - dt * 2); this.flash = Math.max(0, this.flash - dt * 1.6);
    if (this.radio) this.radio.t += dt;
    for (const s of this.snow) { s.y += s.v * dt * (this.phase === 'chase' ? 6 + (this.boost > 0 ? 8 : 0) : 1); if (s.y > FH) { s.y = -4; s.x = rnd(0, FW); } }
    const f = this['u_' + this.phase]; if (f) f.call(this, dt);
    this.draw();
  }
  // ------------------------------------------------------------------ 1. the Null at the window
  u_enc(dt) {
    const t = this.pt;
    if (t > 4.5 && !this.said.alarm) { this.said.alarm = 1; this._al = 0; }
    if (this.said.alarm) { this._al -= dt; if (this._al <= 0) { Sound.play('alarm', { vol: 0.5 }); this._al = 2.2; } }
    if (t > 3 && t < 12 && Math.random() < dt * 3) { Sound.play('flicker', { vol: 0.5 }); }
    if (t > 2.5 && !this.said.roar) { this.said.roar = 1; Sound.play('lev_roar', { vol: 0.8, rate: 0.9 }); this.shake = 0.6; }
    if (t > 7.5) this.say('EXPEDITION CAPTAIN  //  SIGNAL AGE: UNKNOWN', 'If you are hearing this, you have reached the bottom. We thought we were exploring something undiscovered. We were wrong. It was waiting for us.', 'cap', 3.2);
    if (this.said.cap && this.radioDone() && t > 12) { this.said.alarm = 0; this._al = 99; this.setPhase('choice'); Sound.play('sonar', { vol: 0.7 }); }
  }
  // ------------------------------------------------------------------ 2. the choice
  u_lost(dt) { if (this.mx != null) { const bs = this.buttons(); this.hover = bs.findIndex((b) => this.mx > b.x && this.mx < b.x + b.w && this.my > b.y && this.my < b.y + b.h); } }
  u_choice(dt) {
    if (this.pt < 0.1) this.said.ping = 0;
    if (!this.said.ping && this.pt > 1) { this.said.ping = 1; Sound.play('sonar', { vol: 0.6 }); }
    if (this.mx != null) { const bs = this.buttons(); this.hover = bs.findIndex((b) => this.mx > b.x && this.mx < b.x + b.w && this.my > b.y && this.my < b.y + b.h); }
  }
  buttons() {
    if (this.phase === 'lost') return this.pt < 1.2 ? [] : [{ x: 150, y: 430, w: 450, h: 90, id: 'retry', a: 'TRY THE ASCENT AGAIN', b: 'Start the chase over.' }, { x: 680, y: 430, w: 450, h: 90, id: 'giveup', a: 'GIVE UP', b: 'The dive ends here.' }];
    return this.pt < 3 ? [] : [{ x: 150, y: 540, w: 450, h: 90, id: 'return', a: 'ASCEND TO THE SURFACE', b: 'Ignore the signal. Go home.' }, { x: 680, y: 540, w: 450, h: 90, id: 'discovery', a: 'FOLLOW THE SONAR SIGNAL', b: 'Investigate the object below.' }]; }
  click() {
    if (this.phase === 'choice') { const bs = this.buttons(), b = bs[this.hover]; if (b) { Sound.play('click', { vol: 0.8 }); this.setPhase(b.id === 'return' ? 'ret_radio' : 'disc'); } }
    else if (this.phase === 'lost') { const b = this.buttons()[this.hover]; if (b) { Sound.play('click', { vol: 0.8 }); if (b.id === 'retry') { this.keys = {}; this.setPhase('chase'); } else this.fail(this.lostReason); } }
    else if (this.phase === 'end') { this.finish('discovery'); }
    else if (this.phase === 'epi_end' && this.pt > 3) { this.finish('return'); }
  }
  // ------------------------------------------------------------------ 3a. THE RETURN: congratulations, then the radar
  u_ret_radio(dt) {
    const t = this.pt;
    if (t > 1.5) this.say('SURFACE CONTROL', 'We have confirmation. You have done it. You have officially reached Challenger Deep. This is the deepest recorded dive in history.', 'a', 2.2);
    if (this.said.a && this.radioDone() && !this.said.q) { if (!this.said.qt) this.said.qt = this.pt; if (this.pt - this.said.qt > 4) { this.said.q = 1; this.radio = null; this.said.b = 0; this.said.bt = this.pt; } }
    if (this.said.q) {
      this.say('SURFACE CONTROL', 'Hold on. We are detecting something underneath your position. Can you confirm what you are seeing?', 'b', 1.2);
      if (this.said.b && this.pt - this.said.bt > 2) { if (!this.said.gl) { this.said.gl = this.pt; Sound.play('sting', { vol: 0.8 }); } if (this.pt - this.said.gl > 5.2 && this.radioDone()) this.setPhase('chase'); }
      if (this.said.gl && Math.random() < dt * 5) Sound.glitch(0.35, 0.25);
    }
  }
  // ------------------------------------------------------------------ 4. the chase
  initChase() {
    this.p = 0; this.px = FW / 2; this.pvx = 0; this.hull = 100; this.inv = 0; this.boost = 0; this.ox = []; this.rings = []; this.forms = []; this.fx = [];
    this.spawnT = 0.6; this.ringT = 3; this.formT = 6; this.sway = 0; this.gap = 340; this.nx = FW / 2; this.ny = 0; this.nmode = 'chase'; this.nt = 0; this.hide = 0;
    this.lungeT = rnd(7, 10); this.aheadT = rnd(16, 22); this.roarT = 2; this.mouth = null; this.lunge = null; this.hits = 0; this.msg = null; this.go = 0; this.end = null; this.blow = 3;
    Sound.chase(true, 0.2); Sound.play('hiss', { vol: 1 }); Sound.play('implode', { vol: 0.25, rate: 1.4 });
    this.note('EMERGENCY MAIN BALLAST BLOW', 3);
  }
  note(t, d = 2.5) { this.msg = { t, d, a: 0 }; }
  u_chase(dt) {
    if (this.end) { this.endT += dt; if (this.endT > (this.end === 'win' ? 4.2 : 1.6)) { if (this.end === 'win') { Sound.stopAll(); this.setPhase('epi1'); } else { this.lostReason = this.end; this.setPhase('lost'); Sound.stopAll(); } } if (this.end !== 'win') return; }
    this.blow -= dt; this.nt += dt; this.go += dt; if (this.msg) { this.msg.a += dt; if (this.msg.a > this.msg.d) this.msg = null; }
    const k = this.keys, ctrl = ((k.d || k.arrowright) ? 1 : 0) - ((k.a || k.arrowleft) ? 1 : 0);
    // the player: keys, or the pointer; the swaying current pushes sideways and grows with time
    this.sway = Math.sin(this.go * 0.7) * (150 + 120 * this.p) + Math.sin(this.go * 1.9 + 1) * 70;
    let acc = ctrl * 1900; if (!ctrl && this.mx != null && this.mouseOn) acc = clamp((this.mx - this.px) * 8, -1500, 1500);
    this.pvx += (acc + this.sway) * dt; this.pvx *= Math.pow(0.04, dt); this.px += this.pvx * dt; if (this.px < 90) { this.px = 90; this.pvx = Math.abs(this.pvx) * 0.3; } if (this.px > FW - 110) { this.px = FW - 110; this.pvx = -Math.abs(this.pvx) * 0.3; }
    this.inv = Math.max(0, this.inv - dt); this.boost = Math.max(0, this.boost - dt);
    this.brake = !this.end && (k.s || k.arrowdown || k[' ']);
    const sp = (this.boost > 0 ? 1.65 : this.brake ? 0.4 : 1) * (this.hit > 0 ? 0.7 : 1); this.hit = Math.max(0, (this.hit || 0) - dt);
    if (!this.end) this.p += dt / 78 * sp;
    const vy = 300 * sp * (this.end === 'win' ? 0.5 : 1);
    // ---- spawn: debris rate is far above the normal dives; special forms of debris get more common as the surface nears
    this.spawnT -= dt; if (this.spawnT <= 0 && this.p < 0.96) { this.spawnT = rnd(0.22, 0.5) * (1.15 - this.p * 0.35); this.spawnDebris(); }
    this.ringT -= dt; if (this.ringT <= 0) { this.ringT = rnd(3.6, 5.4); this.rings.push({ x: rnd(140, FW - 140), y: -80, r: 64, used: false }); }
    this.formT -= dt; if (this.formT <= 0 && this.p < 0.9) { this.formT = rnd(7, 10); this.spawnForm(); }
    for (const o of this.ox) { o.y += (vy + (o.vy || 0)) * dt; o.x += (o.vx || 0) * dt; o.a += (o.spin || 0) * dt; }
    for (const r of this.rings) r.y += vy * dt * 0.9; for (const f of this.forms) f.y += vy * dt * 0.85;
    this.ox = this.ox.filter((o) => o.y < FH + 160 && o.x > -200 && o.x < FW + 200); this.rings = this.rings.filter((r) => r.y < FH + 120); this.forms = this.forms.filter((f) => f.y - f.h < FH + 60);
    // ---- collisions
    const py = 520;
    for (const o of this.ox) { if (o.dead) continue; const near = this.hitTest(o, this.px, py); if (near && !this.inv) { o.dead = true; this.damage(o.dmg, o.name); } }
    for (const r of this.rings) if (!r.used && Math.abs(r.y - py) < 26 && Math.abs(r.x - this.px) < r.r - 6) { r.used = true; this.boost = 3.2; this.gap = Math.min(560, this.gap + 90); Sound.play('pickup', { vol: 0.8, rate: 0.6 }); Sound.play('hiss', { vol: 0.5, rate: 1.3 }); this.note('CURRENT: +SPEED', 1.4); this.flash = 0.25; }
    this.ox = this.ox.filter((o) => !o.dead);
    // ---- THE NULL
    this.updateNull(dt, py, sp);
    Sound.chaseSet(clamp(1 - this.gap / 520, 0, 1) * 0.9 + (this.nmode === 'ahead' ? 0.3 : 0));
    // ---- the surface
    if (this.p >= 1 && !this.end) { this.end = 'win'; this.endT = 0; this.flash = 1; Sound.chase(false); Sound.play('cash', { vol: 0.7, rate: 0.7 }); Sound.play('hiss', { vol: 1 }); this.note('SURFACE.', 3); }
  }
  hitTest(o, x, y) {
    if (o.kind === 'beam') { const c = Math.cos(-o.a), s = Math.sin(-o.a), dx = x - o.x, dy = y - o.y, lx = dx * c - dy * s, ly = dx * s + dy * c; return Math.abs(lx) < o.w / 2 + 22 && Math.abs(ly) < o.h / 2 + 30; }
    return Math.hypot(o.x - x, o.y - y) < o.r + 26;
  }
  damage(n, what) {
    this.hull -= n; this.inv = 0.9; this.shake = 0.55; this.hit = 0.8; this.gap = Math.max(40, this.gap - 80); this.hits++; Sound.play('impact', { vol: 0.9 }); Sound.play('creak', { vol: 0.6 });
    this.note('HULL IMPACT: ' + what, 1.5);
    if (this.hull <= 0 && !this.end) { this.end = 'hull'; this.endT = 0; this.flash = 1; Sound.chase(false); }
  }
  spawnDebris() {
    const roll = Math.random(), x = rnd(70, FW - 70), p = this.p;
    if (roll < 0.34) this.ox.push({ kind: 'rock', name: 'ROCK', x, y: -60, r: rnd(24, 44), dmg: 14, a: 0, spin: rnd(-2, 2), seed: Math.random() * 9 });
    else if (roll < 0.52) this.ox.push({ kind: 'plank', name: 'WRECKAGE', x, y: -60, r: 28, dmg: 12, a: 0, spin: rnd(-3, 3), seed: Math.random() });
    else if (roll < 0.66) { const w = rnd(260, 420), gx = rnd(w / 2 + 40, FW - w / 2 - 40); this.ox.push({ kind: 'beam', name: 'STEEL BEAM', x: gx, y: -50, w, h: 30, a: rnd(-0.25, 0.25), spin: 0, dmg: 22, r: 0 }); }
    else if (roll < 0.8) { for (let i = 0; i < 4; i++) this.ox.push({ kind: 'shard', name: 'SHARDS', x: x + rnd(-80, 80), y: -60 - i * 40, r: 14, dmg: 9, a: 0, spin: rnd(-6, 6), vy: rnd(0, 90) }); }
    else if (roll < 0.9) this.ox.push({ kind: 'mine', name: 'CORRODED MINE', x, y: -60, r: 32, dmg: 26, a: 0, spin: 0.8, vx: rnd(-90, 90) });
    else this.ox.push({ kind: 'rock', name: 'BOULDER', x, y: -80, r: rnd(52, 70), dmg: 20, a: 0, spin: rnd(-1, 1), seed: Math.random() * 9, vx: rnd(-60, 60) });
    if (p > 0.55 && Math.random() < 0.3) this.ox.push({ kind: 'plank', name: 'WRECKAGE', x: rnd(70, FW - 70), y: -120, r: 28, dmg: 12, a: 0, spin: rnd(-3, 3), seed: Math.random() });
  }
  spawnForm() {
    const left = Math.random() < 0.5, w = rnd(230, 360), h = rnd(300, 460); this.forms.push({ left, w, h, y: -40, seed: Math.random() * 99, smashed: false });
  }
  // ---- the Null interacts with the world: hides behind formations and smashes into them, lunges, goes ahead
  updateNull(dt, py, sp) {
    const N = this; let cl = 14 + 10 * N.p + (N.hit > 0 ? 30 : 0) + (N.brake ? 34 : 0);
    if (N.boost > 0) cl = -60; N.gap = clamp(N.gap - cl * dt, 20, 560);
    N.hide = Math.max(0, N.hide - dt); const yN = py + 90 + N.gap * 0.9;
    // formations the Null can hide behind and smash into
    for (const f of N.forms) {
      const fx = f.left ? f.w / 2 : FW - f.w / 2, fy = f.y - f.h / 2;
      if (!f.smashed && N.nmode === 'chase' && fy + f.h / 2 > yN - 40) { f.smashed = true; N.nmode = 'smash'; N.nt = 0; N.sx = fx; f.ref = true; N.roarT = 0; }
    }
    if (N.nmode === 'smash') {
      N.nx += (N.sx - N.nx) * Math.min(1, dt * 3.2); N.hide = 1.1;
      if (N.nt > 1.0 && !N.smashDone) {
        N.smashDone = true; N.shake = 1; N.flash = 0.5; Sound.play('impact', { vol: 1, rate: 0.6 }); Sound.play('lev_roar', { vol: 1 });
        for (let i = 0; i < 8; i++) { const a = Math.atan2(py - yN, N.px - N.nx), sp2 = rnd(130, 230), aa = a + rnd(-0.55, 0.55); N.ox.push({ kind: 'rock', name: 'FLYING DEBRIS', x: N.sx, y: yN - 40, r: rnd(14, 28), dmg: 11, a: 0, spin: rnd(-6, 6), seed: Math.random() * 9, vx: Math.cos(aa) * sp2 * 0.9, vy: Math.sin(aa) * sp2 - 110 }); }
        N.note('IT IS SMASHING THROUGH THE ROCK!', 2);
      }
      if (N.nt > 1.9) { N.nmode = 'chase'; N.smashDone = false; N.gap = Math.max(40, N.gap - 70); N.hide = 0; N.flash = 0.4; N.nt = 0; Sound.play('lev_roar', { vol: 1, rate: 1.1 }); }
    } else if (N.nmode === 'chase') {
      N.nx += (N.px - N.nx) * Math.min(1, dt * (1.2 + N.p));
      // telegraphed lunge: it winds up, then dives at the x it chose; steering away in time makes it miss
      N.lungeT -= dt;
      if (N.lungeT <= 0 && !N.lunge) { N.lunge = { t: 0 }; N.note('IT IS LUNGING: MOVE!', 1.4); Sound.play('lev_roar', { vol: 1, rate: 1.2 }); }
      if (N.lunge) {
        N.lunge.t += dt; if (N.lunge.t < 0.9) N.lunge.x = N.nx; else { N.nx += (N.lunge.x - N.nx) * Math.min(1, dt * 8); }
        if (N.lunge.t > 0.9 && !N.lunge.done) { N.lunge.done = true; if (Math.abs(N.px - N.lunge.x) < 120) { N.gap = Math.max(10, N.gap - 190); N.shake = 0.8; Sound.play('impact', { vol: 0.8, rate: 0.7 }); } else { N.gap = Math.max(40, N.gap - 30); } }
        if (N.lunge.t > 1.5) { N.lunge = null; N.lungeT = rnd(8, 13); }
      }
      N.aheadT -= dt; if (N.aheadT <= 0 && N.p > 0.18 && N.p < 0.82) { N.nmode = 'pass'; N.nt = 0; N.aheadT = rnd(17, 24); N.note('IT IS PASSING YOU...', 2.2); Sound.play('lev_roar', { vol: 1, rate: 0.8 }); N.pside = N.px > FW / 2 ? -1 : 1; }
    } else if (N.nmode === 'pass') {                                   // it swims up past the side of the sub and out of sight
      N.nx += ((N.pside < 0 ? 40 : FW - 40) - N.nx) * Math.min(1, dt * 2.5); N.gap = clamp(N.gap - 400 * dt, -520, 560);
      N.ny = py + 90 + N.gap * 0.9;
      if (N.gap < -440) { N.nmode = 'ahead'; N.nt = 0; N.mouth = { x: N.pside < 0 ? FW * 0.75 : FW * 0.25, y: -240, dir: 1 }; N.note('IT IS AHEAD OF YOU: AVOID ITS MOUTH!', 2.6); Sound.play('roar', { vol: 1, rate: 0.6 }); }
    } else if (N.nmode === 'ahead') {                                  // the open mouth sweeps down the screen: stay out of it
      const m = N.mouth; m.y += (190 + 90 * N.p) * dt; m.x += Math.sin(N.nt * 1.4) * 190 * dt + (N.px - m.x) * 0.35 * dt;
      m.x = clamp(m.x, 150, FW - 150);
      if (!N.end && Math.abs(m.y - py) < 90 && Math.abs(m.x - N.px) < 175) { N.end = 'glitch'; N.endT = 0; N.flash = 1; Sound.chase(false); Sound.play('fish_attack', { vol: 1 }); N.shake = 1.5; }
      if (m.y > FH + 260) { N.nmode = 'chase'; N.mouth = null; N.gap = 300; N.nt = 0; N.lungeT = rnd(6, 9); }
    }
    // swallowed from behind
    if (!N.end && N.nmode === 'chase' && N.gap <= 22 && Math.abs(N.nx - N.px) < 150) { N.end = 'glitch'; N.endT = 0; N.flash = 1; Sound.chase(false); Sound.play('fish_attack', { vol: 1 }); N.shake = 1.5; }
    if (!N.end && N.nmode === 'chase' && N.gap <= 22) N.gap = 60;      // it missed sideways: it must circle for another try
    // roars get louder and more frequent the closer it is
    const near = clamp(1 - N.gap / 520, 0, 1); N.roarT -= dt;
    if (N.roarT <= 0 && !N.end) { N.roarT = 5.5 - near * 4; Sound.play(Math.random() < 0.5 ? 'lev_roar' : 'roar', { vol: 0.2 + 0.8 * near, rate: 0.75 + 0.3 * near, pan: clamp((N.nx - FW / 2) / 640, -1, 1) }); if (near > 0.6) Sound.glitch(0.15 + near * 0.3, 0.2); }
  }
  fail(reason) { const a = this.app, w = this.w; this.stop(); w.fin = null; w.done = true; w.win = false; w.reason = reason; w.push('fail', { reason }); a.finale = null; }
  finish(ending) {
    const a = this.app, w = this.w; a.save.endings = a.save.endings || {}; a.save.endings[ending] = 1; a.persist(); this.stop(); w.fin = null; w.ending = ending; w.done = true; w.win = true; w.push('win'); a.finale = null;
  }
  // ------------------------------------------------------------------ 3b. THE DISCOVERY: sonar, the structure, the lights go out
  u_disc(dt) {
    const t = this.pt;
    if (t < 0.1) { this.said.d1 = 0; }
    if (t > 0.5 && !this.said.s1) { this.said.s1 = 1; Sound.play('sonar', { vol: 0.8 }); }
    if (t > 9 && !this.said.s2) { this.said.s2 = 1; Sound.play('hum', { vol: 0.8, rate: 0.5 }); this.note('OBJECT: ARTIFICIAL. ENORMOUS. IT IS NOT ON ANY CHART.', 4); }
    if (t > 15.5 && !this.said.lt) { this.said.lt = 1; this.flash = 1; this.shake = 0.7; Sound.play('flicker', { vol: 1 }); }
    if (t > 16.5 && !this.said.off) { this.said.off = 1; Sound.stopAll(); Sound.play('implode', { vol: 0.5, rate: 0.5 }); this.dark = true; this._al = 0; }
    if (this.said.off && t > 18.5 && t < 25) { this._al -= dt; if (this._al <= 0) { Sound.play('alarm', { vol: 0.8 }); this._al = 1.6; } }
    if (t > 22.5 && !this.said.imp) { this.said.imp = 1; Sound.play('impact', { vol: 1, rate: 0.5 }); Sound.play('impact', { vol: 1, rate: 0.8 }); Sound.thump(1, 45); this.shake = 2; this.flash = 0.6; }
    if (t > 23.6 && !this.said.imp2) { this.said.imp2 = 1; Sound.play('creak', { vol: 1, rate: 0.6 }); }
    if (t > 26 && !this.said.black) { this.said.black = 1; Sound.stopAll(); }
    if (t > 31) { this.setPhase('end'); }
  }
  u_end(dt) { }
  // ------------------------------------------------------------------ the aftermath of THE RETURN: surface, the logs, and the cliffhanger
  u_epi1(dt) {
    const t = this.pt; if (t > 1.5) this.say('SURFACE CONTROL', 'Visual contact. We have you. The recovery team is on the way. You did it, Captain. You are the deepest person alive.', 'a', 2.5);
    if (t > 1 && !this.said.hs) { this.said.hs = 1; Sound.play('hum', { vol: 0.35, rate: 1.4 }); }
    if (t > 15) this.setPhase('epi2');
  }
  u_epi2(dt) {
    const t = this.pt; if (t === dt || t < 0.1) this.said.s0 = this.said.s0 || 0;
    if (t > 1.5) this.say('SURFACE CONTROL', 'We pulled your sonar log. The ascent is clean. Nothing followed you past two thousand metres.', 'a', 2.2);
    if (t > 9) this.say('SURFACE CONTROL', 'That is what bothers me. Something that was hunting you does not simply stop.', 'b', 2);
    if (t > 11.5 && !this.said.pg) { this.said.pg = 1; Sound.play('sonar', { vol: 0.6 }); }
    if (t > 12.5 && !this.said.ris) { this.said.ris = 1; Sound.play('sting', { vol: 0.6, rate: 0.7 }); }
    if (t > 19) this.setPhase('epi3');
  }
  u_epi3(dt) {
    const t = this.pt; if (t > 0.5 && !this.said.w) { this.said.w = 1; Sound.play('bubbles', { vol: 0.4, rate: 0.6 }); }
    if (t > 3) this.say('SURFACE CONTROL', 'Sonar contact. Directly under the ship. It is rising.', 'a', 1.6);
    if (t > 10.5) this.say('SURFACE CONTROL', 'It was never chasing you. It was waiting to see where you came from.', 'b', 1.8);
    if (t > 7 && !this.said.hum) { this.said.hum = 1; Sound.play('lev_hum', { vol: 0.8 }); }
    if (t > 15 && !this.said.fl) { this.said.fl = 1; Sound.play('flicker', { vol: 1 }); this.shake = 0.5; }
    if (t > 17.2 && !this.said.bo) { this.said.bo = 1; this.radio = null; Sound.stopAll(); Sound.play('implode', { vol: 0.9, rate: 0.5 }); Sound.play('lev_roar', { vol: 1, rate: 0.7 }); this.shake = 1.4; }
    if (t > 19.2 && !this.said.st) { this.said.st = 1; Sound.glitch(0.8, 0.5); }
    if (t > 22) this.setPhase('epi_end');
  }
  u_epi_end(dt) { }
  // ================================================================== drawing
  draw() {
    const g = this.g; g.save(); g.clearRect(0, 0, FW, FH);
    if (this.shake > 0) g.translate(rnd(-1, 1) * this.shake * 14, rnd(-1, 1) * this.shake * 14);
    const f = this['d_' + this.phase]; if (f) f.call(this, g);
    g.restore();
    if (this.flash > 0 && !(this.phase === 'disc' && this.dark)) { g.fillStyle = `rgba(255,255,255,${Math.min(1, this.flash) * 0.7})`; g.fillRect(0, 0, FW, FH); }
    this.drawRadio(g);
  }
  water(g, top = '#031018', bot = '#010508') { const gr = g.createLinearGradient(0, 0, 0, FH); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, FW, FH); }
  drawSnow(g, a = 0.5) { g.fillStyle = `rgba(190,220,230,${a})`; for (const s of this.snow) g.fillRect(s.x, s.y, s.s * 1.6, s.s * 1.6 + (this.phase === 'chase' ? 9 : 0)); }
  drawRadio(g) {
    const r = this.radio; if (!r) return; const n = Math.min(r.text.length, Math.floor(r.t * 34));
    g.fillStyle = 'rgba(4,10,8,.88)'; g.fillRect(140, 590, 1000, 100); g.strokeStyle = '#2f6a4a'; g.lineWidth = 2; g.strokeRect(140, 590, 1000, 100);
    g.font = 'bold 16px "Courier New", monospace'; g.fillStyle = '#7dff9a'; g.fillText('\u25CF RADIO  //  ' + r.who, 160, 616);
    g.font = '21px "Courier New", monospace'; g.fillStyle = '#d8f5df';
    const words = r.text.slice(0, n).split(' '); let line = '', y = 646; for (const w of words) { if (g.measureText(line + w).width > 960) { g.fillText(line, 160, y); y += 26; line = ''; } line += w + ' '; } g.fillText(line, 160, y);
  }
  // ---------------------------------------------------------------- THE NULL: a glitch-sliced body, a human mouth with teeth, and many mismatched eyes that look around and blink
  eyeSet() {
    return this._eyes || (this._eyes = [
      { x: 0, y: -112, s: 0.78, r: 0, k: 'img', per: 4.1, ph: 0.3 }, { x: -200, y: -66, s: 0.56, r: -0.22, k: 'img', per: 5.3, ph: 2.1 }, { x: 200, y: -62, s: 0.6, r: 0.2, k: 'img', per: 3.7, ph: 1.2 },
      { x: -105, y: -98, s: 0.4, r: -0.1, k: 'amber', per: 2.9, ph: 0.8 }, { x: 108, y: -96, s: 0.42, r: 0.12, k: 'pale', per: 4.6, ph: 3.3 },
      { x: -150, y: -12, s: 0.3, r: -0.3, k: 'red', per: 3.3, ph: 2.6 }, { x: 150, y: -6, s: 0.32, r: 0.3, k: 'green', per: 6.1, ph: 0.1 },
      { x: -52, y: -40, s: 0.22, r: 0, k: 'slit', per: 2.4, ph: 1.7 }, { x: 56, y: -34, s: 0.24, r: 0.1, k: 'amber', per: 3.9, ph: 4.4 }, { x: 0, y: -28, s: 0.18, r: 0, k: 'red', per: 5.0, ph: 2.9 },
    ]);
  }
  blinkAmt(e, t) { const u = (t + e.ph * 3.7) % e.per, d = 0.26; if (u < d) return Math.sin(u / d * Math.PI); const u2 = u - 0.38; if (e.per < 4 && u2 > 0 && u2 < d) return Math.sin(u2 / d * Math.PI); return 0; }
  drawEye(g, e, t, tx, ty) {
    const W = 190 * e.s, H = 124 * e.s, ph = e.ph, am = this.blinkAmt(e, t);
    // each eye wanders on its own and is drawn towards the sub now and then
    const lk = 0.5 + 0.5 * Math.sin(t * 0.37 + ph * 5), lx = Math.cos(t * 0.8 + ph * 3) * 0.55 * (1 - lk) + tx * lk, ly = Math.sin(t * 0.6 + ph * 2) * 0.4 * (1 - lk) + ty * lk;
    g.save(); g.translate(e.x, e.y); g.rotate(e.r);
    g.beginPath(); g.ellipse(0, 0, W / 2, H / 2, 0, 0, 7); g.clip();
    if (e.k === 'img' && this.app.assets.img.n_eye) {
      const im = this.app.assets.img.n_eye; g.drawImage(im, -W * 0.56 + lx * W * 0.07, -H * 0.56 + ly * H * 0.08, W * 1.12, H * 1.12);
      g.fillStyle = 'rgba(255,255,255,.85)'; for (const [qx, qy, r] of [[-0.2, -0.17, 0.045], [-0.03, -0.14, 0.025], [0.16, -0.16, 0.025]]) { g.beginPath(); g.arc(qx * W + lx * W * 0.1, qy * H + ly * H * 0.1, r * W, 0, 7); g.fill(); }
    } else {
      const sc = g.createRadialGradient(0, 0, W * 0.1, 0, 0, W * 0.55); sc.addColorStop(0, '#c9c6bc'); sc.addColorStop(1, '#6d6a66'); g.fillStyle = sc; g.fillRect(-W, -H, W * 2, H * 2);
      g.strokeStyle = 'rgba(150,40,40,.35)'; g.lineWidth = 1; for (let i = 0; i < 7; i++) { const a = i * 0.9 + ph; g.beginPath(); g.moveTo(Math.cos(a) * W * 0.5, Math.sin(a) * H * 0.5); g.quadraticCurveTo(Math.cos(a + 0.3) * W * 0.3, Math.sin(a + 0.3) * H * 0.3, Math.cos(a) * W * 0.17, Math.sin(a) * H * 0.17); g.stroke(); }
      const COL = { amber: ['#f2b13a', '#7a3b05'], pale: ['#d6ecf5', '#4a6a7a'], red: ['#ff5a40', '#4a0805'], green: ['#8ee06a', '#173a0c'], slit: ['#e8d640', '#4a4208'] }[e.k] || ['#f2b13a', '#7a3b05'];
      const ix = lx * W * 0.16, iy = ly * H * 0.18, ir = H * 0.4; const ig = g.createRadialGradient(ix, iy, ir * 0.2, ix, iy, ir); ig.addColorStop(0, COL[0]); ig.addColorStop(1, COL[1]); g.fillStyle = ig; g.beginPath(); g.arc(ix, iy, ir, 0, 7); g.fill();
      g.fillStyle = '#000'; g.beginPath(); if (e.k === 'slit') g.ellipse(ix, iy, ir * 0.14, ir * 0.95, 0, 0, 7); else if (e.k === 'pale') g.rect(ix - ir * 0.7, iy - ir * 0.14, ir * 1.4, ir * 0.28); else g.arc(ix, iy, ir * (0.38 + 0.08 * Math.sin(t * 1.3 + ph)), 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(ix - ir * 0.35, iy - ir * 0.35, ir * 0.12, 0, 7); g.fill(); g.beginPath(); g.arc(ix + ir * 0.25, iy - ir * 0.4, ir * 0.06, 0, 7); g.fill(); g.beginPath(); g.arc(ix + ir * 0.4, iy + ir * 0.1, ir * 0.05, 0, 7); g.fill();
    }
    // eyelids: grey-black skin that closes from above and below
    if (am > 0.01) { const c = am * H * 0.52; g.fillStyle = '#0a0c0e'; g.fillRect(-W, -H, W * 2, H / 2 + c); g.fillRect(-W, H / 2 - c, W * 2, c + H); g.fillStyle = 'rgba(120,125,130,.55)'; g.fillRect(-W / 2, -H / 2 + c - 1.5, W, 2.5); g.fillRect(-W / 2, H / 2 - c - 1, W, 2); }
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-W, -H, W * 2, H * 0.18);
    g.restore();
    g.save(); g.translate(e.x, e.y); g.rotate(e.r); g.strokeStyle = 'rgba(70,74,78,.9)'; g.lineWidth = Math.max(2, 6 * e.s); g.beginPath(); g.ellipse(0, 0, W / 2, H / 2, 0, 0, 7); g.stroke(); g.restore();
  }
  // a human mouth: the upper and lower halves part to show the teeth; open = 0 (a faint smile) .. 1 (agape)
  drawMouth(g, cx, cy, w, open) {
    const im = this.app.assets.img.n_mouth; if (!im) return; const iw = im.width, ih = im.height, h = w * ih / iw, sy = ih * 0.6, gap = open * h * 0.9;
    g.save(); g.translate(cx - w / 2, cy - h / 2 - gap * 0.4);
    if (gap > 1) { const gr = g.createRadialGradient(w / 2, h * 0.6 + gap / 2, 4, w / 2, h * 0.6 + gap / 2, w * 0.5); gr.addColorStop(0, '#2a0306'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h * 0.6 + gap / 2, w * 0.43, gap / 2 + h * 0.06, 0, 0, 7); g.fill(); }
    // lower teeth: the upper row turned upside down
    if (gap > 4) { g.save(); g.beginPath(); g.ellipse(w / 2, h * 0.6 + gap * 0.5, w * 0.4, gap / 2 + h * 0.05, 0, 0, 7); g.clip(); g.translate(0, h * 0.6 + gap); g.scale(1, -1); g.drawImage(im, iw * 0.14, ih * 0.36, iw * 0.72, ih * 0.24, w * 0.14, 0, w * 0.72, h * 0.24 * 0.85); g.restore(); }
    g.drawImage(im, 0, sy, iw, ih - sy, 0, h * 0.6 + gap, w, h * 0.4);                              // lower lip
    g.drawImage(im, 0, 0, iw, sy, 0, 0, w, h * 0.6);                                                   // upper lip and teeth
    g.restore();
  }
  // the Null: huge, dark, glitch-sliced body; (cx, cy) centre, sc scale, a alpha, mo mouth open, (tx, ty) where the eyes look (-1..1)
  drawNullBody(g, cx, cy, sc, a, t, mo = 0.06, tx = 0, ty = 0.6) {
    g.save(); g.globalAlpha = a; g.translate(cx, cy); g.scale(sc, sc);
    const sl = 14; for (let i = 0; i < sl; i++) {
      const y0 = -160 + i * 24, off = (Math.sin(t * 9 + i * 1.7) > 0.8 ? rnd(-26, 26) : Math.sin(t * 2 + i) * 4);
      g.save(); g.beginPath(); g.rect(-400, y0, 800, 24); g.clip(); g.translate(off, 0);
      g.fillStyle = '#05070a'; g.beginPath(); g.ellipse(0, 0, 330, 150, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(180,20,30,.12)'; g.beginPath(); g.ellipse(-12, 3, 330, 150, 0, 0, 7); g.fill(); g.restore();
    }
    const gl = Math.sin(t * 7) > 0.93 ? rnd(-9, 9) : 0; g.translate(gl, 0);
    for (const e of this.eyeSet()) this.drawEye(g, e, t, tx, ty);
    this.drawMouth(g, 0, 78, 330 + 30 * Math.sin(t * 0.9), mo + 0.03 * Math.sin(t * 1.7));
    g.restore();
  }
  d_enc(g) {
    const t = this.pt; this.water(g); this.drawSnow(g, 0.45);
    // approach, hold, then fade back into the dark
    let sc = 0.15 + clamp(t / 7, 0, 1) * 1.1, a = clamp((t - 1) / 3, 0, 0.95); if (t > 12) { sc += (t - 12) * 0.05; a = Math.max(0, a - (t - 12) * 0.5); }
    this.drawNullBody(g, FW / 2 + Math.sin(t * 0.5) * 30, 300, sc, a, t);
    // the lights flicker and the pressure alarm pulses
    let dark = 0; if (t > 3 && t < 13) dark = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.2 ? 0.85 : 0.1; g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, FW, FH);
    if (this.said.alarm && this._al < 90) { const pr = (Math.sin(t * 5.5) + 1) / 2; g.fillStyle = `rgba(190,20,10,${0.12 + pr * 0.2})`; g.fillRect(0, 0, FW, FH); g.font = 'bold 30px "Courier New", monospace'; g.fillStyle = `rgba(255,70,50,${0.4 + pr * 0.6})`; g.textAlign = 'center'; g.fillText('PRESSURE ALARM', FW / 2, 70); g.textAlign = 'left'; }
    this.porthole(g); g.font = '16px "Courier New", monospace'; g.fillStyle = '#9b8e72'; g.fillText(`DEPTH ${fmt(this.w.depth)} m`, 40, 40);
    if (t < 1) { g.fillStyle = `rgba(0,0,0,${1 - t})`; g.fillRect(0, 0, FW, FH); }
  }
  porthole(g) { g.save(); g.fillStyle = '#0a0705'; g.beginPath(); g.rect(0, 0, FW, FH); g.moveTo(FW / 2 + 560, 330); g.ellipse(FW / 2, 330, 560, 330, 0, 0, 7, true); g.fill('evenodd'); g.strokeStyle = '#4a2f1b'; g.lineWidth = 14; g.beginPath(); g.ellipse(FW / 2, 330, 560, 330, 0, 0, 7); g.stroke(); g.restore(); }
  d_lost(g) {
    const t = this.pt; this.water(g, '#0a0204', '#000'); this.drawSnow(g, 0.2); g.textAlign = 'center'; g.globalAlpha = clamp(t, 0, 1);
    g.font = '60px Anton, Impact, sans-serif'; g.fillStyle = '#b3261e'; g.fillText(this.lostReason === 'glitch' ? 'THE NULL GOT YOU' : 'THE HULL FAILED', FW / 2, 200);
    g.font = '22px "Courier New", monospace'; g.fillStyle = '#d8c9a8'; g.fillText('You were ' + Math.round(this.p * 100) + '% of the way to the surface.', FW / 2, 260); g.fillStyle = '#9b8e72'; g.fillText('Your sub is back at the bottom. The ascent can be started again.', FW / 2, 300); g.globalAlpha = 1;
    this.drawButtons(g, 1.2); g.textAlign = 'left';
  }
  drawButtons(g, t0) { for (let i = 0; i < this.buttons().length; i++) { const b = this.buttons()[i], hv = i === this.hover; g.globalAlpha = clamp(this.pt - t0, 0, 1); g.fillStyle = hv ? 'rgba(200,116,42,.35)' : 'rgba(20,12,6,.85)'; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = hv ? '#e8923c' : '#7a3d17'; g.lineWidth = 2; g.strokeRect(b.x, b.y, b.w, b.h); g.font = '30px Anton, Impact, sans-serif'; g.fillStyle = '#e8c9a0'; g.fillText(b.a, b.x + b.w / 2, b.y + 40); g.font = '17px "Courier New", monospace'; g.fillStyle = '#9b8e72'; g.fillText(b.b, b.x + b.w / 2, b.y + 70); } g.globalAlpha = 1; }
  d_choice(g) {
    const t = this.pt; this.water(g, '#02070a', '#000'); this.drawSnow(g, 0.25); g.textAlign = 'center';
    g.font = '64px Anton, Impact, sans-serif'; g.fillStyle = '#c8742a'; g.globalAlpha = clamp(t, 0, 1); g.fillText('CHALLENGER DEEP', FW / 2, 150);
    g.font = '24px "Courier New", monospace'; g.fillStyle = '#d8c9a8'; g.fillText(`${fmt(this.w.depth)} m  -  THE DEPTH RECORD IS YOURS`, FW / 2, 200);
    g.globalAlpha = clamp(t - 1.2, 0, 1); g.fillStyle = '#7dff9a'; g.fillText('SONAR: A LARGE OBJECT ON THE SEABED, 400 m BELOW. NOT NATURAL.', FW / 2, 300);
    g.fillStyle = '#9b8e72'; g.font = '20px "Courier New", monospace'; g.fillText('Your oxygen will not last forever. Decide.', FW / 2, 340);
    // sonar scope
    g.globalAlpha = clamp(t - 1.2, 0, 1); g.strokeStyle = 'rgba(80,255,150,.35)'; g.lineWidth = 2; for (let r = 40; r <= 120; r += 40) { g.beginPath(); g.arc(FW / 2, 440, r, 0, 7); g.stroke(); }
    const sw = t * 2.2; g.strokeStyle = 'rgba(80,255,150,.7)'; g.beginPath(); g.moveTo(FW / 2, 440); g.lineTo(FW / 2 + Math.cos(sw) * 120, 440 + Math.sin(sw) * 120); g.stroke(); g.fillStyle = 'rgba(120,255,170,.9)'; g.beginPath(); g.arc(FW / 2 + 30, 478, 6 + Math.sin(t * 4) * 2, 0, 7); g.fill();
    g.globalAlpha = 1;
    for (let i = 0; i < this.buttons().length; i++) { const b = this.buttons()[i], hv = i === this.hover; g.globalAlpha = clamp(t - 3, 0, 1); g.fillStyle = hv ? 'rgba(200,116,42,.35)' : 'rgba(20,12,6,.85)'; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = hv ? '#e8923c' : '#7a3d17'; g.lineWidth = 2; g.strokeRect(b.x, b.y, b.w, b.h); g.font = '30px Anton, Impact, sans-serif'; g.fillStyle = '#e8c9a0'; g.fillText(b.a, b.x + b.w / 2, b.y + 40); g.font = '17px "Courier New", monospace'; g.fillStyle = '#9b8e72'; g.fillText(b.b, b.x + b.w / 2, b.y + 70); }
    g.globalAlpha = 1; g.textAlign = 'left';
  }
  radar(g, cx, cy, R, glitchK) {
    const t = this.pt; g.save(); g.fillStyle = 'rgba(2,14,8,.95)'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = 'rgba(80,255,150,.5)'; g.lineWidth = 2; for (let r = R / 4; r <= R; r += R / 4) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
    const sw = t * 2.4; g.strokeStyle = 'rgba(100,255,170,.8)'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(sw) * R, cy + Math.sin(sw) * R); g.stroke();
    if (glitchK > 0) {
      for (let i = 0; i < 12; i++) { const a = i * 2.4 + t * 0.7, d = R * (0.3 + 0.6 * ((i * 37) % 10) / 10); g.fillStyle = `rgba(255,50,40,${0.4 + 0.5 * Math.sin(t * 8 + i)})`; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 5, 0, 7); g.fill(); }
      if (glitchK > 0.6) { g.fillStyle = `rgba(255,40,30,${clamp((glitchK - 0.6) * 2.5, 0, 1)})`; g.beginPath(); g.ellipse(cx + 20, cy + R * 0.45, R * 0.42, R * 0.22, 0, 0, 7); g.fill(); }
      for (let i = 0; i < 6; i++) { const y = cy - R + Math.random() * R * 2, off = rnd(-40, 40) * glitchK; g.drawImage(this.cv, cx - R, y, R * 2, 6, cx - R + off, y, R * 2, 6); }
    } else { g.fillStyle = 'rgba(120,255,170,.9)'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill(); }
    g.restore(); g.strokeStyle = '#2f6a4a'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
  }
  d_ret_radio(g) {
    const t = this.pt; this.water(g, '#041620', '#010609'); this.drawSnow(g, 0.3);
    const gl = this.said.gl ? clamp((this.pt - this.said.gl) / 4, 0.05, 1) : 0; this.radar(g, FW / 2, 280, 190, gl);
    g.textAlign = 'center'; g.font = '20px "Courier New", monospace'; g.fillStyle = '#7dff9a'; g.fillText(this.said.gl ? 'S I G N A L   C O R R U P T' : 'ASCENT PREPARATION: SYSTEMS NOMINAL', FW / 2, 520); g.textAlign = 'left';
    if (t < 1) { g.fillStyle = `rgba(0,0,0,${1 - t})`; g.fillRect(0, 0, FW, FH); }
  }
  // ---- the chase
  d_chase(g) {
    const p = this.p, py = 520; const gr = g.createLinearGradient(0, 0, 0, FH);
    gr.addColorStop(0, `rgb(${Math.round(3 + p * 14)},${Math.round(14 + p * 70)},${Math.round(22 + p * 110)})`); gr.addColorStop(1, `rgb(${Math.round(1 + p * 6)},${Math.round(5 + p * 34)},${Math.round(10 + p * 60)})`); g.fillStyle = gr; g.fillRect(0, 0, FW, FH);
    if (p > 0.8) { g.fillStyle = `rgba(190,235,255,${(p - 0.8) * 1.6})`; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(180 + i * 220, 0); g.lineTo(240 + i * 220, 0); g.lineTo(100 + i * 260 - 80, FH); g.lineTo(i * 260 - 40, FH); g.fill(); } }
    this.drawSnow(g, 0.45);
    // the Null, drawn BEFORE the rock formations so that they can hide it
    const N = this, yN = py + 90 + N.gap * 0.9, near = clamp(1 - N.gap / 520, 0, 1);
    if (N.nmode !== 'ahead' && N.nmode !== 'pass' && !(N.end === 'win')) this.drawNullBody(g, N.nx, yN + 60, 0.6 + near * 0.55 + (N.lunge ? 0.12 : 0), (N.hide > 0 ? 0.35 : 0.95), this.t, N.lunge ? clamp(N.lunge.t / 0.9, 0, 1) * 0.75 : 0.06 + near * 0.25, clamp((this.px - N.nx) / 500, -1, 1), -0.8);
    if (N.nmode === 'pass') this.drawNullBody(g, N.nx, py + 90 + N.gap * 0.9 + 60, 0.9, 0.95, this.t, 0.2, 0, -0.5);
    // formations
    for (const f of this.forms) this.drawForm(g, f);
    // rings (currents)
    for (const r of this.rings) { g.save(); g.lineWidth = 10; g.strokeStyle = r.used ? 'rgba(120,200,255,.18)' : `rgba(110,255,220,${0.55 + 0.35 * Math.sin(this.t * 6)})`; g.beginPath(); g.arc(r.x, r.y, r.r, 0, 7); g.stroke(); g.lineWidth = 3; g.strokeStyle = 'rgba(200,255,250,.6)'; g.beginPath(); g.arc(r.x, r.y, r.r - 12, 0, 7); g.stroke();
      if (!r.used) { g.fillStyle = 'rgba(160,255,230,.25)'; for (let i = 0; i < 6; i++) { g.fillRect(r.x - 40 + i * 16, r.y - 8 - ((this.t * 120 + i * 30) % 60), 3, 18); } } g.restore(); }
    for (const o of this.ox) this.drawDebris(g, o);
    // the mouth ahead
    if (N.nmode === 'ahead' && N.mouth) { const m = N.mouth; g.save(); g.fillStyle = '#000'; g.beginPath(); g.ellipse(m.x, m.y + 6, 190, 104, 0, 0, 7); g.fill(); this.drawMouth(g, m.x, m.y, 440, 0.62 + 0.1 * Math.sin(this.t * 6)); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(m.x - 600, m.y - 400, 1200, 270); g.restore(); }
    // bubbles of the emergency blow
    for (let i = 0; i < 8; i++) { const bx = this.px + (i % 2 ? 30 : -30) + Math.sin(this.t * 7 + i) * 8, by = py + 40 + ((this.t * 220 + i * 53) % 220); g.fillStyle = 'rgba(220,245,255,.5)'; g.beginPath(); g.arc(bx, by, 3 + (i % 3), 0, 7); g.fill(); }
    this.drawSub(g, this.px, py, this.inv > 0 && Math.floor(this.t * 14) % 2 === 0);
    if (this.boost > 0) { g.strokeStyle = 'rgba(180,255,240,.5)'; g.lineWidth = 2; for (let i = 0; i < 14; i++) { const sx = (i * 97 + 30) % FW, sy = (this.t * 900 + i * 71) % FH; g.beginPath(); g.moveTo(sx, sy - 70); g.lineTo(sx, sy); g.stroke(); } }
    this.hud(g, near);
    if (this.end === 'hull' || this.end === 'glitch') { g.fillStyle = `rgba(0,0,0,${clamp(this.endT / 1.4, 0, 1)})`; g.fillRect(0, 0, FW, FH); }
    if (this.end === 'win') { g.fillStyle = `rgba(255,255,255,${clamp(this.endT / 3.6, 0, 1)})`; g.fillRect(0, 0, FW, FH); }
    if (this.go < 1) { g.fillStyle = `rgba(0,0,0,${1 - this.go})`; g.fillRect(0, 0, FW, FH); }
  }
  hud(g, near) {
    g.textAlign = 'center'; g.font = '44px Anton, Impact, sans-serif'; g.fillStyle = '#e8c9a0'; g.fillText(`${fmt(Math.max(0, Math.round(this.w.cfg.depth * (1 - this.p))))} m`, FW / 2, 56);
    g.font = '15px "Courier New", monospace'; g.fillStyle = '#9b8e72'; g.fillText('DEPTH', FW / 2, 76);
    // progress bar to the surface (left), hull (right top), proximity indicator (right)
    g.textAlign = 'left'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(24, 110, 20, 440); g.fillStyle = '#7dff9a'; g.fillRect(24, 110 + 440 * (1 - this.p), 20, 440 * this.p); g.fillStyle = '#d8c9a8'; g.font = '13px "Courier New", monospace'; g.fillText('SURFACE', 14, 100); g.fillText('0 m', 30, 568);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(FW - 244, 24, 220, 22); g.fillStyle = this.hull > 40 ? '#c8742a' : '#b3261e'; g.fillRect(FW - 244, 24, 220 * clamp(this.hull / 100, 0, 1), 22); g.fillStyle = '#fff'; g.fillText('HULL ' + Math.max(0, Math.round(this.hull)) + '%', FW - 238, 41);
    // proximity indicator: a vertical gauge, the Null marker slides up as it closes in; it pulses red when it is near
    const gx = FW - 46, gy = 110, gh = 440; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(gx, gy, 22, gh);
    const gg = g.createLinearGradient(0, gy, 0, gy + gh); gg.addColorStop(0, 'rgba(179,38,30,.9)'); gg.addColorStop(0.5, 'rgba(200,150,40,.6)'); gg.addColorStop(1, 'rgba(60,160,90,.5)'); g.fillStyle = gg; g.fillRect(gx, gy, 22, gh);
    const my = this.nmode === 'ahead' || this.nmode === 'pass' ? gy + 6 : gy + gh * (1 - clamp(this.gap / 560, 0, 1)) + 4; const pul = near > 0.6 ? 0.5 + 0.5 * Math.sin(this.t * 14) : 1;
    g.fillStyle = `rgba(255,${near > 0.6 ? 40 : 230},${near > 0.6 ? 30 : 210},${pul})`; g.beginPath(); g.moveTo(gx - 12, my); g.lineTo(gx - 2, my - 8); g.lineTo(gx - 2, my + 8); g.fill(); g.fillRect(gx - 2, my - 2, 26, 4);
    g.fillStyle = '#d8c9a8'; g.font = '13px "Courier New", monospace'; g.fillText('THE NULL', gx - 22, gy - 10); g.fillText('YOU', gx - 2, gy + gh + 18);
    const dist = this.nmode === 'ahead' ? 'AHEAD' : this.nmode === 'pass' ? 'BESIDE YOU' : this.hide > 0 ? 'HIDDEN' : Math.round(this.gap * 0.6) + ' m';
    g.fillStyle = near > 0.6 ? '#ff5a4a' : '#d8c9a8'; g.font = 'bold 15px "Courier New", monospace'; g.fillText(dist, gx - 60, gy + gh + 38);
    // edge warning where the Null is (hidden / lunging)
    if (near > 0.55 || this.hide > 0) { g.fillStyle = `rgba(190,20,10,${(near - 0.5) * 0.5 * (0.6 + 0.4 * Math.sin(this.t * 12))})`; g.fillRect(0, FH - 40, FW, 40); }
    if (this.brake) { g.textAlign = 'center'; g.font = '22px Anton, Impact, sans-serif'; g.fillStyle = '#ffd24a'; g.fillText('SLOWING DOWN: THE NULL IS GAINING', FW / 2, 120); g.textAlign = 'left'; }
    if (this.msg) { g.textAlign = 'center'; g.globalAlpha = clamp(Math.min(this.msg.a * 4, (this.msg.d - this.msg.a) * 4), 0, 1); g.font = '34px Anton, Impact, sans-serif'; g.fillStyle = this.msg.t.startsWith('CURRENT') ? '#7dffd8' : '#ff7a5a'; g.fillText(this.msg.t, FW / 2, 150); g.globalAlpha = 1; g.textAlign = 'left'; }
    if (this.go < 8) { g.textAlign = 'center'; g.font = '15px "Courier New", monospace'; g.fillStyle = 'rgba(216,201,168,.9)'; g.fillText('STEER: A / D or arrows   |   HOLD S / DOWN / SPACE TO SLOW DOWN (THE NULL GAINS ON YOU)', FW / 2, 680); g.fillText('FLY THROUGH THE GLOWING CURRENTS FOR SPEED   |   DODGE THE DEBRIS', FW / 2, 702); g.textAlign = 'left'; }
  }
  drawSub(g, x, y, blink) {
    if (blink) return; g.save(); g.translate(x, y); g.rotate(clamp(this.pvx / 2400, -0.25, 0.25));
    g.fillStyle = '#7a3d17'; g.fillRect(-44, 26, 18, 40); g.fillRect(26, 26, 18, 40); g.fillStyle = '#3a3a3a'; g.fillRect(-14, 62, 28, 14);
    const gr = g.createLinearGradient(-34, 0, 34, 0); gr.addColorStop(0, '#8a4a1c'); gr.addColorStop(0.5, '#e08a3c'); gr.addColorStop(1, '#7a3d17'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 4, 34, 58, 0, 0, 7); g.fill(); g.strokeStyle = '#2a170a'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#071a24'; g.beginPath(); g.arc(0, -16, 15, 0, 7); g.fill(); g.strokeStyle = '#d8c9a8'; g.lineWidth = 3; g.stroke(); g.fillStyle = 'rgba(160,230,255,.35)'; g.beginPath(); g.arc(-4, -20, 5, 0, 7); g.fill();
    g.fillStyle = '#ffe9b0'; g.fillRect(-8, 38, 16, 5); g.restore();
  }
  drawDebris(g, o) {
    g.save(); g.translate(o.x, o.y); g.rotate(o.a);
    if (o.kind === 'rock') { g.fillStyle = '#2a2724'; g.strokeStyle = '#0c0b0a'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, rr = o.r * (0.78 + 0.3 * Math.sin(o.seed + i * 2.3)); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(-o.r * 0.25, -o.r * 0.3, o.r * 0.3, 0, 7); g.fill(); }
    else if (o.kind === 'plank') { g.fillStyle = '#5a3a20'; g.fillRect(-46, -9, 92, 18); g.fillStyle = '#3a2412'; g.fillRect(-46, -2, 92, 3); g.fillStyle = '#9a9a9a'; g.fillRect(-36, -4, 4, 8); g.fillRect(30, -4, 4, 8); }
    else if (o.kind === 'beam') { g.rotate(0); g.fillStyle = '#6a6e72'; g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); g.fillStyle = '#b3261e'; for (let i = -o.w / 2; i < o.w / 2 - 10; i += 50) g.fillRect(i, -o.h / 2, 24, o.h); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h); }
    else if (o.kind === 'shard') { g.fillStyle = '#9fb4bd'; g.beginPath(); g.moveTo(0, -18); g.lineTo(9, 10); g.lineTo(-8, 14); g.closePath(); g.fill(); }
    else if (o.kind === 'mine') { g.fillStyle = '#3a2c24'; g.beginPath(); g.arc(0, 0, o.r, 0, 7); g.fill(); g.strokeStyle = '#1a1410'; g.lineWidth = 4; g.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; g.fillStyle = '#6a5040'; g.beginPath(); g.arc(Math.cos(a) * o.r, Math.sin(a) * o.r, 5, 0, 7); g.fill(); } g.fillStyle = Math.sin(this.t * 6) > 0 ? '#ff3a2a' : '#601410'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); }
    g.restore();
  }
  drawForm(g, f) {
    g.save(); g.fillStyle = '#14120f'; g.strokeStyle = '#050403'; g.lineWidth = 4; const x0 = f.left ? 0 : FW, dir = f.left ? 1 : -1; g.beginPath(); g.moveTo(x0, f.y - f.h);
    const n = 8; for (let i = 0; i <= n; i++) { const yy = f.y - f.h + f.h * i / n, ww = f.w * (0.6 + 0.4 * Math.sin(f.seed + i * 1.7) * Math.sin(i / n * 3.14)); g.lineTo(x0 + dir * ww, yy); } g.lineTo(x0, f.y); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(f.left ? 0 : FW - f.w * 0.5, f.y - f.h, f.w * 0.5, f.h); g.restore();
  }
  // ---- the discovery
  d_disc(g) {
    const t = this.pt; this.water(g, '#020a10', '#000'); this.drawSnow(g, 0.3);
    if (this.dark) { g.fillStyle = '#000'; g.fillRect(0, 0, FW, FH); if (this.said.black) return; const pr = this.pt > 18.5 && this.pt < 25 ? (Math.sin(this.t * 5) + 1) / 2 : 0; if (pr) { g.fillStyle = `rgba(190,20,10,${pr * 0.3})`; g.fillRect(0, 0, FW, FH); g.font = 'bold 34px "Courier New", monospace'; g.textAlign = 'center'; g.fillStyle = `rgba(255,70,50,${0.3 + pr * 0.7})`; g.fillText('OXYGEN ALARM', FW / 2, 360); g.textAlign = 'left'; } return; }
    const k = clamp(t / 14, 0, 1);                                    // the structure rises out of the dark as you approach
    // seabed
    g.fillStyle = '#0b0d0c'; g.beginPath(); g.moveTo(0, 600); for (let x = 0; x <= FW; x += 40) g.lineTo(x, 600 + Math.sin(x * 0.02) * 14 + (x % 80) * 0.1); g.lineTo(FW, FH); g.lineTo(0, FH); g.fill();
    // the structure: far too regular, far too large
    const sc = 0.5 + k * 1.3, bx = FW / 2, by = 610; g.save(); g.translate(bx, by); g.scale(sc, sc); g.globalAlpha = 0.25 + k * 0.7;
    g.fillStyle = '#090b0d'; g.strokeStyle = '#1b2a2e'; g.lineWidth = 2;
    const tiers = [[-420, 70, 840, 70], [-340, -20, 680, 90], [-250, -120, 500, 100], [-170, -230, 340, 110], [-90, -360, 180, 130]];
    for (const [x, y, w, h] of tiers) { g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); }
    for (let i = -4; i <= 4; i++) { g.fillStyle = '#0d1114'; g.fillRect(i * 100 - 8, -350, 16, 420); }
    g.fillStyle = `rgba(90,255,200,${0.12 + 0.12 * Math.sin(t * 2)})`; for (let i = -4; i <= 4; i++) g.fillRect(i * 100 - 2, -300 + (i * 31 % 5) * 40, 4, 60);
    g.restore(); g.globalAlpha = 1;
    // sub lights cone + HUD
    const cone = g.createRadialGradient(FW / 2, 700, 10, FW / 2, 420, 420); cone.addColorStop(0, 'rgba(255,240,200,.22)'); cone.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = cone; g.fillRect(0, 0, FW, FH);
    g.font = '18px "Courier New", monospace'; g.fillStyle = '#7dff9a'; g.fillText(`DEPTH ${fmt(this.w.depth + Math.round(k * 400))} m   |   OBJECT RANGE ${Math.round(400 * (1 - k))} m`, 40, 44);
    if (this.msg) { this.msg.a += 0.016; g.textAlign = 'center'; g.font = '26px Anton, Impact, sans-serif'; g.fillStyle = '#ffcf7a'; g.fillText(this.msg.t, FW / 2, 120); g.textAlign = 'left'; }
    if (this.said.lt && !this.dark) { g.fillStyle = `rgba(0,0,0,${Math.sin(t * 40) > 0 ? 0.9 : 0.2})`; g.fillRect(0, 0, FW, FH); }
    if (t < 1) { g.fillStyle = `rgba(0,0,0,${1 - t})`; g.fillRect(0, 0, FW, FH); }
  }
  d_epi1(g) {
    const t = this.pt, hz = 400;
    const sk = g.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, '#16213a'); sk.addColorStop(0.6, '#a85f4a'); sk.addColorStop(1, '#f0b070'); g.fillStyle = sk; g.fillRect(0, 0, FW, hz);
    g.fillStyle = 'rgba(255,220,160,.9)'; g.beginPath(); g.arc(900, hz - 6, 46, 0, 7); g.fill();
    const sea = g.createLinearGradient(0, hz, 0, FH); sea.addColorStop(0, '#4a5a68'); sea.addColorStop(1, '#0b1a26'); g.fillStyle = sea; g.fillRect(0, hz, FW, FH - hz);
    g.fillStyle = 'rgba(255,200,140,.25)'; for (let i = 0; i < 18; i++) { const y = hz + 6 + i * i * 1.4; g.fillRect(900 - 160 + Math.sin(t * 1.2 + i) * 20, y, 320 - i * 8, 3); }
    // the support ship far away
    g.fillStyle = '#10141a'; g.fillRect(150, hz - 34, 190, 30); g.fillRect(220, hz - 66, 60, 34); g.fillRect(250, hz - 96, 6, 30); g.fillStyle = '#ffd88a'; for (let i = 0; i < 6; i++) g.fillRect(166 + i * 28, hz - 24, 8, 6);
    // the sub bobbing on the swell, trailing foam
    const bob = Math.sin(t * 1.3) * 8, tilt = Math.sin(t * 0.9) * 0.04; g.save(); g.translate(640, hz + 120 + bob); g.rotate(tilt);
    const gr = g.createLinearGradient(0, -34, 0, 34); gr.addColorStop(0, '#f0a050'); gr.addColorStop(1, '#6a3410'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 190, 52, 0, 0, 7); g.fill(); g.strokeStyle = '#2a170a'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#0a1a22'; g.beginPath(); g.arc(-70, -6, 22, 0, 7); g.fill(); g.strokeStyle = '#d8c9a8'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#3a3a3a'; g.fillRect(50, -64, 26, 26); g.strokeStyle = '#d8c9a8'; g.beginPath(); g.moveTo(63, -64); g.lineTo(63, -110); g.stroke(); g.fillStyle = '#ff3a2a'; g.fillRect(63, -110, 24, 12);
    g.restore(); g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 14; i++) g.fillRect(440 + i * 28 + Math.sin(t * 2 + i) * 8, hz + 150 + bob + (i % 3) * 5, 22, 3);
    if (t > 9.5) { g.fillStyle = `rgba(0,0,0,${clamp((t - 9.5) / 3, 0, 1)})`; g.fillRect(0, 0, FW, FH); g.textAlign = 'center'; g.font = '56px Anton, Impact, sans-serif'; g.fillStyle = `rgba(216,201,168,${clamp((t - 11) / 1.5, 0, 1) * clamp((15 - t) / 1, 0, 1)})`; g.fillText('SIX HOURS LATER', FW / 2, 370); g.textAlign = 'left'; }
    if (t < 1.2) { g.fillStyle = `rgba(255,255,255,${1 - t / 1.2})`; g.fillRect(0, 0, FW, FH); }
  }
  d_epi2(g) {
    const t = this.pt; g.fillStyle = '#05080a'; g.fillRect(0, 0, FW, FH);
    // the ship's sonar room: a big monitor with the recorded dive
    g.fillStyle = '#101418'; g.fillRect(90, 60, 1100, 500); g.strokeStyle = '#2a3238'; g.lineWidth = 6; g.strokeRect(90, 60, 1100, 500); g.fillStyle = '#021208'; g.fillRect(110, 80, 1060, 460);
    g.font = '16px "Courier New", monospace'; g.fillStyle = '#7dff9a'; g.fillText('DIVE LOG  //  CHALLENGER DEEP  //  PLAYBACK', 130, 108); g.strokeStyle = 'rgba(80,255,150,.25)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(130, 140 + i * 68); g.lineTo(1150, 140 + i * 68); g.stroke(); g.fillStyle = 'rgba(125,255,154,.6)'; g.fillText((i * 2200) + ' m', 134, 156 + i * 68 - 16 + 12); }
    // the sub's ascent line and the contact that stops at 2,000 m
    const ct = clamp(t / 8, 0, 1), sx = 300 + ct * 700, sy = 480 - ct * 330; g.strokeStyle = '#7dff9a'; g.lineWidth = 3; g.beginPath(); g.moveTo(300, 480); g.lineTo(sx, sy); g.stroke(); g.fillStyle = '#7dff9a'; g.beginPath(); g.arc(sx, sy, 6, 0, 7); g.fill();
    const yStop = 202, xAt = (y) => 300 + (480 - y) / 330 * 700; g.strokeStyle = '#ff5a4a'; g.lineWidth = 3; g.beginPath(); g.moveTo(250, 480); const yEnd = Math.max(yStop, 480 - ct * 330 + 0); for (let y = 480; y >= yEnd; y -= 6) g.lineTo(xAt(y) - 50, y); g.stroke();
    const hx = xAt(yStop) - 50; g.fillStyle = '#ff5a4a'; g.beginPath(); g.arc(ct >= 0.84 ? hx : xAt(yEnd) - 50, ct >= 0.84 ? yStop : yEnd, 7, 0, 7); g.fill(); g.font = '15px "Courier New", monospace'; if (ct >= 0.84) g.fillText(t > 12.5 ? 'CONTACT: ASCENDING' : 'CONTACT: STOPPED AT 2,000 m', hx - 250, yStop + 24);
    if (t > 12.5) { const rise = Math.min(60, (t - 12.5) * 14); g.fillStyle = `rgba(255,60,50,${0.6 + 0.4 * Math.sin(t * 9)})`; g.beginPath(); g.arc(hx, yStop - rise, 9, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(0,255,120,.04)'; for (let y = 80; y < 540; y += 4) g.fillRect(110, y, 1060, 1);
    if (t < 1) { g.fillStyle = `rgba(0,0,0,${1 - t})`; g.fillRect(0, 0, FW, FH); } if (t > 17.5) { g.fillStyle = `rgba(0,0,0,${clamp((t - 17.5) / 1.5, 0, 1)})`; g.fillRect(0, 0, FW, FH); }
  }
  d_epi3(g) {
    const t = this.pt, hz = 330; const sk = g.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, '#02040a'); sk.addColorStop(1, '#0c1626'); g.fillStyle = sk; g.fillRect(0, 0, FW, hz);
    g.fillStyle = 'rgba(220,230,255,.7)'; for (let i = 0; i < 60; i++) g.fillRect((i * 211) % FW, (i * 97) % (hz - 20), 2, 2);
    const sea = g.createLinearGradient(0, hz, 0, FH); sea.addColorStop(0, '#0a1624'); sea.addColorStop(1, '#010306'); g.fillStyle = sea; g.fillRect(0, hz, FW, FH - hz);
    // the ship at night, lit deck
    const lit = !(this.said.fl && (Math.sin(t * 40) > 0.1 || this.said.bo)); g.fillStyle = '#0a0d12'; g.fillRect(380, hz - 50, 520, 60); g.fillRect(560, hz - 110, 170, 62); g.fillRect(630, hz - 160, 8, 52);
    if (lit) { g.fillStyle = '#ffd88a'; for (let i = 0; i < 9; i++) g.fillRect(400 + i * 54, hz - 30, 18, 10); g.fillStyle = '#fff2c0'; g.fillRect(580, hz - 92, 26, 18); g.fillRect(620, hz - 92, 26, 18); g.fillRect(660, hz - 92, 26, 18); const lg = g.createLinearGradient(0, hz, 0, hz + 120); lg.addColorStop(0, 'rgba(255,216,138,.3)'); lg.addColorStop(1, 'rgba(255,216,138,0)'); g.fillStyle = lg; g.fillRect(380, hz + 10, 520, 120); }
    g.strokeStyle = 'rgba(120,150,200,.25)'; g.lineWidth = 2; for (let i = 0; i < 14; i++) { g.beginPath(); const y = hz + 10 + i * i * 1.8; for (let x = 0; x <= FW; x += 40) g.lineTo(x, y + Math.sin(t * 1.2 + x * 0.02 + i) * 3); g.stroke(); }
    // eyes opening far below the surface, all of them, none matching, then they blink together
    const ek = clamp((t - 6.5) / 6, 0, 1); if (ek > 0) {
      g.save(); g.beginPath(); g.rect(0, hz + 4, FW, FH); g.clip(); const sc = 0.4 + ek * 0.9; g.translate(640, hz + 90 + (1 - ek) * 250); g.scale(sc, sc);
      g.globalAlpha = ek * 0.9; this.drawNullBodyEyesOnly(g, t); g.restore();
    }
    // the surface shivers and bulges over it
    if (ek > 0.5) { g.fillStyle = `rgba(0,0,0,${(ek - 0.5) * 0.3})`; g.fillRect(0, hz, FW, FH - hz); }
    if (this.said.bo) { g.fillStyle = '#000'; g.fillRect(0, 0, FW, FH); }
    if (t < 1) { g.fillStyle = `rgba(0,0,0,${1 - t})`; g.fillRect(0, 0, FW, FH); }
  }
  drawNullBodyEyesOnly(g, t) { const sync = this.said.fl && t > 16.2; for (const e of this.eyeSet()) { const ee = sync ? Object.assign({}, e, { per: 1.6, ph: 0 }) : e; this.drawEye(g, ee, t, 0, -0.9); } if (t > 14) this.drawMouth(g, 0, 78, 330, clamp((t - 14) / 3, 0, 0.8)); }
  d_epi_end(g) {
    g.fillStyle = '#000'; g.fillRect(0, 0, FW, FH); const a = clamp(this.pt / 2, 0, 1); g.globalAlpha = a; g.textAlign = 'center';
    g.font = '58px Anton, Impact, sans-serif'; g.fillStyle = '#c8742a'; g.fillText('IT FOLLOWED YOU HOME', FW / 2, 320); g.font = '22px "Courier New", monospace'; g.fillStyle = '#9b8e72'; g.fillText('TO BE CONTINUED', FW / 2, 375);
    if (this.pt > 3) { g.fillStyle = '#d8c9a8'; g.font = '20px "Courier New", monospace'; g.fillText('[ click to continue ]', FW / 2, 470); } g.globalAlpha = 1; g.textAlign = 'left';
  }
  d_end(g) {
    g.fillStyle = '#000'; g.fillRect(0, 0, FW, FH); const a = clamp(this.pt / 2, 0, 1); g.globalAlpha = a; g.textAlign = 'center';
    g.font = '58px Anton, Impact, sans-serif'; g.fillStyle = '#c8742a'; g.fillText('SIGNAL LOST', FW / 2, 320); g.font = '20px "Courier New", monospace'; g.fillStyle = '#9b8e72';
    g.fillText('The surface never heard what happened next.', FW / 2, 370); if (this.pt > 3) { g.fillStyle = '#d8c9a8'; g.fillText('[ click to continue ]', FW / 2, 470); } g.globalAlpha = 1; g.textAlign = 'left';
  }
}
