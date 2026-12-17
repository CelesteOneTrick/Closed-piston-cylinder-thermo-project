/* world.js - the simulation behind a voyage (no drawing). Everything physical is computed here:
   depth and pressure, hull fatigue, oxygen compressor + storage tank, the buoyancy gas chamber (closed piston-cylinder) that sets the
   descent rate, the cabin temperature and hot/cold zones, the single light fuse, horn wear, debris, samples and the two creatures.
   The sub only moves while the player holds the wheel; everything else (air, monsters, temperature, ballast) keeps running.        */
'use strict';
const VC = 14;                                                   // closing speed of objects while the sub is moving [m/s]
const SAMPLE_KINDS = ['canister', 'core', 'geode', 'jar', 'dish'];
const SAMPLE_MULT = { canister: 1, core: 0.9, geode: 1.5, jar: 1.25, dish: 0.8 };
const RADIO = {
  1: [[0.12, "Continue collecting samples. Everything looks good from our end."], [0.6, "Good depth. Telemetry is nominal. Keep to the planned descent."]],
  2: [[0.2, "Descent profile confirmed. Keep logging your readings."], [0.65, "Sonar contacts are being logged on our side. No action required."]],
  3: [[0.15, "Ignore the unidentified sonar readings. They are likely geological formations."], [0.6, "Maintain your descent schedule. Do not stop to investigate."]],
  4: [[0.15, "Why did you slow down? Maintain your descent schedule."], [0.55, "We are not receiving your last transmission. Disregard anything on the lower frequencies."]],
  5: [[0.15, "Do not investigate the previous expedition's equipment. Your objective remains unchanged."], [0.6, "If you see lights below you, they are not ours. Do not signal them."]],
  6: [[0.1, "We need you to reach the bottom. Do not abort the mission."], [0.5, "Whatever you see down there, you will not report it until you are on the surface."], [0.85, "Go deeper. We are right behind you. Do not turn back."]],
};
class World {
  constructor(o) {
    this.mode = o.mode || 'voyage';                      // 'voyage' | 'free'
    this.vi = o.vi || 1;
    this.S = o.stats || baseStats();
    this.free = this.mode === 'free';
    this.seed = o.seed || (Date.now() & 0xffffff); this.rng = makeRng(this.seed);
    this.F = this.free ? ALL_FEATURES : VOYAGES[this.vi - 1].f;       // which systems exist in this voyage
    this.t = 0; this.depth = 0; this.shipX = 0; this.shipVx = 0; this.wheel = 0; this.wheelAngle = 0; this.moving = false; this.travel = 0;
    this.hull = 100; this.o2 = this.S.o2Cap; this.batt = this.S.battery;
    this.cfg = this._cfg(0);
    // buoyancy gas chamber and its target
    this.bs = new BuoySystem({ Pheat: this.S.Pheat, Pcool: this.S.Pcool, Pmax: this.S.Pmax, grace: this.S.overGrace });
    this.buoyDelta = 0; this.buoyTarget = 0; this.buoyTimer = 18; this.buoyMsg = ''; this.buoyF = 1; this.surge = 0; this.hullStress = 0;
    // cabin temperature
    this.Tcab = 19.5; this.bias = 0; this.biasTarget = 0; this.biasTimer = 22; this.tempMsg = ''; this.zones = []; this.zoneCursor = 0; this.zoneHeat = 0; this.zoneNear = null; this.dangerT = 0;
    // oxygen compressor + storage tank
    this.comp = new Compressor({ D: 0.34 * Math.sqrt(this.S.compVol), UA: this.S.compUA, Ptank: this.cfg.tank * this.S.tankP });
    this.compYield = 32 / (101325 * (Math.PI * 0.34 * 0.34 / 4) * this.comp.cfg.xmax / (this.comp.R * this.comp.cfg.Tin));   // % of tank per kg delivered (a full stroke of the base cylinder = 32 %)
    this.store = 0; this.feed = false;
    // lights: one fuse
    this.lamp = { on: true }; this.fuse = true; this.fuseTimer = this._nextFuse(); this.flashLog = [];
    this.wrecks = []; this.wTimer = this.rng.range(60, 110); this.wreckNear = false; this.haunt = 0; this.treasure = 0;
    this.hornInt = 100; this.hornProg = 0; this.hornHeld = false; this.hornBroken = false;
    this.cabinLamp = true;
    this.debris = []; this.samples = []; this.dTimer = 2.5; this.sTimer = 4; this.warnZ = null; this._warned = new Set();
    this.creature = { state: 'none', z: 70, x: 0, windup: 0, t: 0, fleeing: 0 };
    this.lev = { state: 'none', z: 90, x: 0, windup: 0, t: 0, fleeing: 0 };
    this.creatureIdx = 0; this.nextCreature = this.F.fish ? this._creatureTime(0) : 1e9;
    this.levIdx = 0; this.nextLev = this.F.lev ? this._levTime(0) : 1e9;
    this.earned = 0; this.sampleCount = 0; this.hits = 0; this.scares = 0;
    this.ev = []; this.done = false; this.win = false; this.reason = ''; this.view = 'front';
    this.alarm = { hull: false, o2: false, temp: false, press: false, horn: false, light: false, batt: false, buoy: false };
    this.panel = { msg: '', t: 0 };
    // ---- random sea conditions (vents, rock fields, currents, sediment, narrow passages): any number per voyage, never the same twice
    this.envW = { vent: this.rng.range(0.4, 1.6), rocks: this.rng.range(0.4, 1.6), current: this.rng.range(0.4, 1.6), silt: this.rng.range(0.4, 1.6), narrow: this.rng.range(0.4, 1.6) };
    this.envTimer = this.rng.range(40, 80); this.envCount = 0; this.envNow = ''; this.envLog = [];
    this.curV = 0; this.curTarget = 0; this.curT = 0; this.silt = 0; this.siltT = 0; this.ventHeat = 0; this.ventT = 0; this.envHits = 0;
    // ---- THE NULL: a huge corrupted fish, very rare, can turn up in any voyage
    this.gl = { state: 'none', z: 120, x: 0, t: 0, heavyT: 0, hold: false, acid: 0 }; this.gTimer = 45; this.glCount = 0; this.glBallast = false; this.F0 = this.F;
    // ---- statistics for the voyage report
    this.minO2 = 1; this.tOkT = 0; this.tAllT = 0; this.samplesSeen = 0; this.treasures = 0; this.o2Low = 0;
  }
  _tier() { return this.free ? Math.min(5, Math.floor(this.t / 80)) : this.vi - 1; }
  _cfg(t) {
    if (!this.free) return VOYAGES[this.vi - 1];
    const a = VOYAGES[Math.min(5, Math.floor(t / 80))], b = VOYAGES[Math.min(5, Math.floor(t / 80) + 1)], f = (t % 80) / 80;
    const m = (k) => lerp(a[k], b[k], f);
    return { n: 0, name: 'Free Play', depth: 1e9, time: 1, bonus: 0, debris: m('debris'), sample: m('sample'), o2: m('o2'), tank: m('tank'), lampFail: m('lampFail'), windup: m('windup'), ambientUA: m('ambientUA'), sampleValue: 0, creature: [], lev: [], f: ALL_FEATURES };
  }
  _nextFuse() { return this.cfg.lampFail * this.S.fuseLife * this.rng.range(0.6, 1.4); }
  _creatureTime(i) {
    if (this.free) return this.t + Math.max(28, 75 - this.t * 0.08) * this.rng.range(0.8, 1.2);
    const arr = this.cfg.creature; if (i < arr.length) return arr[i] + this.rng.range(-4, 4);
    return this.t + this._tailGap(arr) * this.rng.range(0.85, 1.15);                        // the scripted list is over: they keep coming for as long as the dive lasts
  }
  _tailGap(arr) { return arr.length > 1 ? Math.max(40, (arr[arr.length - 1] - arr[0]) / (arr.length - 1)) : 65; }
  _levTime(i) {
    if (this.free) return Math.max(this.t + 40, 70) + Math.max(35, 95 - this.t * 0.08) * this.rng.range(0.8, 1.2);
    const arr = this.cfg.lev; if (i < arr.length) return arr[i] + this.rng.range(-5, 5);
    return this.t + this._tailGap(arr) * this.rng.range(0.85, 1.15);
  }
  get speed() {                                         // descent speed [m/s] before the buoyancy factor
    if (this.free) return 14 * this.S.speed;
    return (this.cfg.depth / this.cfg.time) * this.S.speed;
  }
  get pressure() { return pExt(this.depth); }
  get hullRatio() { return this.free ? 0 : this.pressure / (this.S.hullMax * 1e6); }
  _pRate(load) { return 0.04 * this.S.hullDecay * Math.max(0, load - 0.8); }        // hull integrity lost per second [%/s]
  // seconds until the hull is crushed if you keep descending at the current rate (Infinity if you reach the target first)
  crushForecast() {
    if (this.free) return Infinity;
    const sp = this.speed * (this.F.buoy ? this.buoyF : 1); let d = this.depth, h = this.hull, t = 0;
    while (t < 900) {
      if (d >= this.cfg.depth) return Infinity;
      h -= this._pRate(pExt(d) / (this.S.hullMax * 1e6) * (1 + this.surge)) * 1.5 - this.S.hullHeal * 1.5; if (h <= 0) return t;
      d += sp * 1.5; t += 1.5;
    }
    return Infinity;
  }
  get hullLoad() { return this.hullRatio * (1 + this.surge); }          // what the hull really feels: a bad ballast adds pressure surges
  get lightLevel() { if (!this.lamp.on || this.batt <= 0) return 0; return this.fuse ? 1 : (this.S.backupLamp ? 0.35 : 0); }
  get visRange() { return (8 + 42 * this.lightLevel * this.S.lightRange) * (1 - 0.72 * this.silt); }     // metres at which debris become visible
  get tank() { return this.comp.cfg.Ptank; }
  get buoyS() { return (this.bs.x - 0.7) / 0.3 - this.buoyDelta * 0.8333; }   // signed error: + too buoyant (slow), - too heavy (fast)
  push(type, o) { this.ev.push(Object.assign({ type }, o || {})); }
  say(msg, t = 6) { this.panel.msg = msg; this.panel.t = t; }

  // ---------------------------------------------------------------------------------- player actions
  repairHorn() { this.hornInt = 100; this.hornBroken = false; this.push('repair', { what: 'horn' }); }
  fixFuse() { this.fuse = true; this.push('repair', { what: 'fuse' }); }
  setLamp(on) {
    if (on === this.lamp.on) return; this.lamp.on = on; this.push('lamp', { on });
    const now = this.t; this.flashLog.push(now); this.flashLog = this.flashLog.filter((x) => now - x < 2.6);
    if (this.fuse && this.batt > 0 && this.flashLog.length >= 4 && this._levFlashable()) this._scareLev();
  }
  toggleLamp() { this.setLamp(!this.lamp.on); }
  creatureThere() { return this.creature.state === 'approach' || this.creature.state === 'windup'; }
  levThere() { return this.lev.state === 'approach' || this.lev.state === 'windup'; }
  _levFlashable() { return this.levThere() && this.lev.z < 70; }

  // ---------------------------------------------------------------------------------- main update
  update(dt, inp) {
    if (this.fin) return;                                           // the finale (a separate scene) owns the dive
    if (this.done) return;
    inp = inp || {};
    this.t += dt; this.view = inp.view || this.view;
    if (this.free) this.cfg = this._cfg(this.t);
    const F = this.F, S = this.S;
    if (this.tour) { this.hull = 100; this.o2 = Math.max(this.o2, 0.4 * S.o2Cap); this.batt = S.battery; this.dangerT = 0; }
    // ---- steering and movement: only while the wheel is held
    const swallowed = this.gl.state === 'swallowed' || this.gl.state === 'spit';
    const go = !!inp.go && !swallowed; this.moving = go;
    this.wheel = clamp(inp.wheel || 0, -1, 1);
    this.wheelAngle += (this.wheel - this.wheelAngle) * Math.min(1, dt * 7);
    this.shipVx += ((go ? this.wheelAngle * 7.5 * S.steer : 0) - this.shipVx) * Math.min(1, dt * 2.4);
    this.shipX += this.shipVx * dt;                                           // no steering limit
    // ---- buoyancy chamber: sets the descent factor
    this._buoyancy(dt);
    const f = F.buoy ? this.buoyF : 1;
    if (go) { const d = this.speed * f * dt; this.depth = Math.min(this.free ? 10900 : this.cfg.depth, this.depth + d); this.travel += VC * dt; }
    // ---- pressure and hull
    const ratio = this.hullRatio;
    this.surge = F.buoy && go ? 0.30 * clamp((f - 1.1) / 0.6, 0, 1) : 0;       // descending too fast adds pressure surges on the hull
    if (!this.free) {
      // the pressure rating is a TIME LIMIT, not a gate: past the rating the hull slowly crushes, faster the deeper you are
      const dmg = this.pRate = this._pRate(this.hullLoad);
      this.hull -= dmg * dt; this.hull = Math.min(100, this.hull + S.hullHeal * dt);
      if (dmg > 0.12 && this.rng() < dt * 0.9) this.push('creak', { v: clamp(dmg / 1.5, 0.2, 1) });
    }
    if (this.hull <= 0) return this._fail(!this.free && (this.pRate || 0) > 0.25 ? 'pressure' : 'hull');
    // ---- oxygen (only from voyage 2)
    if (F.o2) { this.o2 -= 0.7 * this.cfg.o2 * S.o2Use * dt; if (this.o2 <= 0) { this.o2 = 0; return this._fail('oxygen'); } }
    this._feed(dt);
    if (F.o2) { const fr = this.o2 / S.o2Cap; this.minO2 = Math.min(this.minO2, fr); if (fr < 0.2) this.o2Low += dt; }
    // ---- cabin temperature
    if (this._cabin(dt)) return;
    if (F.zones) { this.tAllT += dt; if (this.Tcab >= 13 && this.Tcab <= 26) this.tOkT += dt; }
    // ---- battery
    const lightKW = (this.lamp.on ? 0.45 * S.lightPower : 0) + S.extraKW;
    const e0 = this.bs.energy; this.bs.step(dt, waterTemp(this.depth, this.cfg.vents));
    this.batt = clamp(this.batt - (this.bs.energy - e0) / 1000 - lightKW * dt + 1.0 * dt, 0, S.battery);
    if (this.bs.tripped) { this.bs.tripped = false; this.push('trip'); this.say('BUOYANCY SYSTEM OVERPRESSURE - SHUT DOWN FOR 14 s', 8); }
    // ---- lights: the single fuse blows now and then
    if (this.fuse && !this.guideLock) { this.fuseTimer -= dt * (this.lamp.on ? 1 : 0.25);      // lights switched off: the fuse is under far less strain
      if (this.fuseTimer <= 0) { this.fuse = false; this.fuseTimer = this._nextFuse(); this.push('fuse'); } }
    // ---- horn (front view only)
    this.hornHeld = !!inp.horn && this.view === 'front';
    if (this.hornHeld && this.hornInt > 0 && this.batt > 0) {
      this.hornProg += dt; const drain = 20 * S.hornCost / S.hornHold;
      this.hornInt = Math.max(0, this.hornInt - (this.guideLock && this.guideLock !== 'horn' && this.guideLock !== 'repair' ? 0 : drain * dt));
      const need = S.hornHold * (this.hornInt < 25 ? 1.5 : 1);
      if (this.hornProg >= need && this.creatureThere()) this._scare();
      if (this.hornInt <= 0) { this.hornBroken = true; this.hornProg = 0; this.push('horn_break'); }
    } else { this.hornProg = Math.max(0, this.hornProg - dt * 2); if (this.hornInt <= 0) this.hornBroken = true; }
    // ---- creatures
    if (!this.guideLock || this.guideLock === 'horn' || this.tour) this._creature(dt);
    if (!this.guideLock || this.guideLock === 'lev' || this.tour) this._leviathan(dt);
    if (this.done) return;
    // ---- debris & samples (they only approach while the sub moves)
    this._objects(dt, go);
    this._env(dt, go); this._glitch(dt); this._radio(dt);
    if (this.done) return;
    if (this.panel.t > 0) this.panel.t -= dt;
    // ---- alarms
    const A = this.alarm, Tc = this.Tcab;
    A.hull = this.hull < 35; A.o2 = F.o2 && this.o2 < 25; A.temp = F.zones && (Tc < 12 || Tc > 28); A.press = this.hullLoad > (S.pMon ? 0.7 : 0.95); A.horn = this.hornInt < 25;
    A.light = !this.fuse || this.lightLevel <= 0.01; A.batt = this.batt < 0.15 * S.battery; A.buoy = F.buoy && Math.abs(this.buoyS) > 0.45;
    if (!this.free && this.depth >= this.cfg.depth - 0.01) { if (this.vi === 6 && !this.tour) { this.fin = { t: 0 }; this.push('finale'); return; } this.done = true; this.win = true; this.push('win'); }
  }
  // ---- radio transmissions from the surface organisation: ordinary at first, then increasingly wrong
  _radio(dt) {
    if (this.free || this.tour || this.guideLock || this.fin) return;
    const list = RADIO[this.vi]; if (!list) return;
    if (this.radio && this.radio.t > 0) { this.radio.t -= dt; return; }
    this._rdI = this._rdI || 0; const nx = list[this._rdI]; if (!nx) return;
    if (this.gl.state !== 'none' || this.creature.state !== 'none' || this.lev.state !== 'none') return;
    if (this.depth / this.cfg.depth >= nx[0] && this.t > 14) { this._rdI++; this.radio = { txt: nx[1], t: 11, id: this._rdI }; this.push('radio'); }
  }
  critical() { const A = this.alarm; return A.hull || A.o2 || (A.temp && (this.Tcab < 11 || this.Tcab > 29)) || A.press; }

  // ---------------------------------------------------------------------------------- buoyancy
  _buoyancy(dt) {
    if (!this.F.buoy) { this.buoyF = 1; return; }
    this.buoyTimer -= dt;
    if (this.buoyTimer <= 0) {
      this.buoyTimer = this.rng.range(38, 62) / (this.free ? 1 + this._tier() * 0.08 : 1);
      const sign = this.rng() < 0.5 ? 1 : -1, mag = this.rng.range(0.55, 0.95);
      this.buoyTarget = clamp(sign * mag, -1, 1); this._buoyAnnounce();
    }
    this.buoyDelta += (this.buoyTarget - this.buoyDelta) * Math.min(1, dt * 0.8);
    const s = this.buoyS;                                       // (x - x_required) / half-range
    this.buoyF = clamp(1 - 0.9 * s, 0.25, 1.9);
    this.hullStress = this.buoyF;
  }
  _buoyAnnounce() {
    const x0 = 0.7 + 0.25 * this.buoyTarget, cur = this.bs.x;
    if (x0 > cur + 0.05) this.say('THE SUBMERSIBLE IS DESCENDING TOO QUICKLY. EXPAND THE GAS TO SLOW DOWN: HEAT IT OR LIGHTEN THE LOAD.', 9);
    else if (x0 < cur - 0.05) this.say('THE SUBMERSIBLE IS RISING TOO SLOWLY. SHRINK THE GAS TO DESCEND FASTER: COOL IT OR ADD LOAD.', 9);
    this.push('buoy_event');
  }
  // what the player should do next in the buoyancy room (used for highlights and the info screen)
  buoyHint() {
    const b = this.bs, need = this.buoyXreq - b.x, P = b.P / b.cfg.Pmax;
    if (this.gl.state === 'swallowed') return P > 0.9 ? { id: b.heat ? 'heat' : 'relief', msg: 'PRESSURE NEAR THE LIMIT! VENT OR SWITCH THE HEATER OFF.' } : { id: b.cool ? null : 'cool', msg: b.cool ? 'COOLING: THE GAS SHRINKS, THE SUB GROWS HEAVY... KEEP IT UP UNTIL IT SPITS YOU OUT.' : 'SWALLOWED BY THE NULL! MAKE THE SUB HEAVY: CLICK THE BLUE COOL LEVER (OR ADD LOAD).' };
    if (b.fault > 0) return { id: null, msg: `SAFETY SHUTDOWN: CONTROLS LOCKED FOR ${Math.ceil(b.fault)} s` };
    if (P > 0.9) return { id: b.heat ? 'heat' : 'relief', msg: b.heat ? 'PRESSURE NEAR THE LIMIT! SWITCH THE HEATER OFF.' : 'PRESSURE NEAR THE LIMIT! COOL THE GAS OR VENT WITH THE RELIEF VALVE.' };
    if (!this.F.buoy) return { id: null, msg: 'BALLAST CHAMBER IDLE.' };
    if (Math.abs(need) <= 0.05 * this.S.buoyTol) return { id: null, msg: 'ON TARGET: THE DESCENT RATE IS CORRECT. LEAVE THE CONTROLS.' };
    if (need > 0) return b.heat ? { id: null, msg: 'HEATING: THE GAS EXPANDS AND THE PISTON RISES...' } : { id: 'heat', msg: 'PISTON TOO LOW: THE SUB IS TOO HEAVY. CLICK THE RED HEAT LEVER TO EXPAND THE GAS.' };
    return b.cool ? { id: null, msg: 'COOLING: THE GAS SHRINKS AND THE PISTON SINKS...' } : { id: 'cool', msg: 'PISTON TOO HIGH: THE SUB IS TOO LIGHT. CLICK THE BLUE COOL LEVER TO SHRINK THE GAS.' };
  }
  get buoyXreq() { return 0.7 + 0.25 * this.buoyDelta; }
  get buoyOk() { return Math.abs(this.buoyS) <= 0.17 * this.S.buoyTol; }

  // ---------------------------------------------------------------------------------- temperature
  _ensureZones() {
    const gap = this.free ? 470 : this.cfg.depth / (6.2 + 0.8 * Math.max(0, this.cfg.n - 4));      // a bit more hot/cold water each voyage
    while (this.zoneCursor < this.depth + 900 && this.zoneCursor < (this.free ? 1e9 : this.cfg.depth)) {
      this.zoneCursor += gap * this.rng.range(0.8, 1.2);
      const hot = this.zones.length % 2 === (this.rng() < 0.5 ? 0 : 1);
      this.zones.push({ d: this.zoneCursor, x: this.shipX + this.rng.range(-85, 85), hot, rx: 24, ry: 80 });
    }
    this.zones = this.zones.filter((z) => z.d > this.depth - 220);
  }
  _cabin(dt) {
    const F = this.F, S = this.S;
    if (!F.zones) { this.Tcab = 19.5; this.zoneHeat = 0; this.dangerT = 0; return false; }
    this._ensureZones();
    this.biasTimer -= dt;
    if (this.biasTimer <= 0) {
      this.biasTimer = this.rng.range(45, 75);
      const r = this.rng(); const cold = this.biasTarget > 0 ? r < 0.7 : r < 0.3, mag = this.rng.range(7, 11);
      this.biasTarget = cold ? -Math.max(2, mag - S.coldFloor) : mag; this.biasTarget *= S.biasMul; this.push('temp_event');
      this.tempMsg = cold ? 'THE CABIN IS COOLING. FIND A HOT ZONE ON THE RADAR.' : 'THE CABIN IS OVERHEATING. FIND A COLD ZONE ON THE RADAR.'; this.say(this.tempMsg, 9);
    }
    this.bias += (this.biasTarget - this.bias) * Math.min(1, dt / 25);
    let heat = 0, near = null, nd = 1e9;
    for (const z of this.zones) {
      const dx = (z.x - this.shipX) / (z.rx), dd = (z.d - this.depth) / z.ry, k = Math.hypot(dx, dd);
      if (k < 1) heat += (z.hot ? 1 : -1) * 28 * (1 - k) * S.zoneGain;     // strong pull: a short stay in a zone is enough
      if (k < nd) { nd = k; near = z; }
    }
    this.zoneHeat = heat; this.zoneNear = nd < 1 ? near : null;
    const Teq = 19.5 + this.bias * (1 - S.autoBias) + heat + this.ventHeat * (1 - 0.5 * S.autoBias), tau = (Math.abs(heat) > 1 ? 11 : 26) * S.tauMul;      // inside a zone the cabin responds fast
    this.Tcab += (Teq - this.Tcab) * Math.min(1, dt / tau);
    const Tc = this.Tcab, bad = Tc < 10 || Tc > 30;
    this.dangerT = bad ? this.dangerT + dt : Math.max(0, this.dangerT - 2 * dt);
    if (this.dangerT >= 15) { this._fail(Tc > 25 ? 'heat' : 'cold'); return true; }
    return false;
  }

  // ---------------------------------------------------------------------------------- creatures
  _scare() {
    const c = this.creature; c.state = 'flee'; c.fleeing = 0; this.scares++; this.hornProg = 0;
    this.nextCreature = this.free ? this.t + Math.max(25, 70 - this.t * 0.08) * this.S.creatureAway * this.rng.range(0.9, 1.2) : this._creatureTime(++this.creatureIdx) + (this.S.creatureAway - 1) * 10;
    this.push('scare');
  }
  _scareLev() {
    const c = this.lev; c.state = 'flee'; c.fleeing = 0; this.scares++; this.flashLog = [];
    this.nextLev = this.free ? this.t + Math.max(35, 90 - this.t * 0.08) * this.rng.range(0.9, 1.2) : this._levTime(++this.levIdx);
    this.push('lev_scare');
  }
  _creature(dt) {
    const c = this.creature;
    if (c.state === 'none') {
      if (this.t >= this.nextCreature) { if (this.lev.state !== 'none' || this.gl.state !== 'none') { this.nextCreature = this.t + 12; return; } c.state = 'approach'; c.z = 75; c.x = this.rng.range(-2.5, 2.5); c.dir = this.rng() < 0.5 ? -1 : 1; c.t = 0; this.push('creature_near'); }
    } else if (c.state === 'approach') {
      c.z -= 7 * dt; c.t += dt; c.x += Math.sin(this.t * 0.8) * dt * 0.8;
      if (this.tour) c.z = Math.max(c.z, 22);
      if (c.z <= 16) { c.state = 'windup'; c.windup = this.cfg.windup; this.push('roar'); }
    } else if (c.state === 'windup') {
      c.windup -= dt; c.z = 16 - (1 - Math.max(0, c.windup) / this.cfg.windup) * 12;
      if (c.windup <= 0) { c.state = 'strike'; this.push('strike'); this._fail('creature'); }
    } else if (c.state === 'flee') {
      c.fleeing += dt; c.z += 26 * dt; if (c.z > 90) c.state = 'none';
    }
  }
  _leviathan(dt) {
    const c = this.lev, wl = this.cfg.windup + 1.2;
    if (c.state === 'none') {
      if (this.t >= this.nextLev) { if (this.creature.state !== 'none' || this.gl.state !== 'none') { this.nextLev = this.t + 12; return; } c.state = 'approach'; c.z = 95; c.x = this.rng.range(-3, 3); c.t = 0; this.push('lev_near'); }
    } else if (c.state === 'approach') {
      c.z -= 6 * dt; c.t += dt; c.x += Math.sin(this.t * 0.5) * dt * 0.6;
      if (this.guideLock === 'lev' || this.tour) c.z = Math.max(c.z, 46);                    // during the guide it waits at a safe distance
      if (c.z <= 22) { c.state = 'windup'; c.windup = wl; this.push('lev_roar'); }
    } else if (c.state === 'windup') {
      c.windup -= dt; c.z = 22 - (1 - Math.max(0, c.windup) / wl) * 17;
      if (c.windup <= 0) { c.state = 'strike'; this.push('lev_strike'); this._fail('leviathan'); }
    } else if (c.state === 'flee') {
      c.fleeing += dt; c.z += 30 * dt; if (c.z > 110) c.state = 'none';
    }
  }

  // ---------------------------------------------------------------------------------- debris, samples
  _objects(dt, go) {
    const cfg = this.cfg;
    if (go) this.dTimer -= dt;
    if (this.dTimer <= 0) {
      this.dTimer = cfg.debris * this.rng.range(0.6, 1.4);
      const k = this.rng.pick(['rock', 'rock', 'barrel', 'beam', 'crate']), lead = this.shipX + this.shipVx * (80 / VC) * 0.85;   // aim where the sub will be: steering away cannot escape
      const x = this.rng() < 0.65 ? lead + this.rng.range(-3.4, 3.4) : this.shipX + this.rng.range(-12, 12);
      this.debris.push({ kind: k, x, y: this.rng.range(-1.4, 1.2), z: 80, r: k === 'rock' ? this.rng.range(1.5, 2.4) : k === 'beam' ? 2.2 : 1.1, rot: this.rng() * TAU, spin: this.rng.range(-1, 1), hit: false });
    }
    // ---- shipwrecks: rare. Treasure inside, but the monsters like them: while you are near one they turn up more often
    if (go && !this.guideLock) this.wTimer -= dt;
    if (this.wTimer <= 0) {
      this.wTimer = this.rng.range(100, 180);
      if (this.rng() < 0.5) this.wrecks.push({ x: this.shipX + this.shipVx * (80 / VC) * 0.6 + this.rng.range(-5, 5), z: 90, r: 3.4, got: false, told: false });
    }
    this.wreckNear = false;
    for (const wr of this.wrecks) {
      if (go) wr.z -= VC * dt;
      if (!wr.told && wr.z < 72) { wr.told = true; this.push('wreck'); this.say('SHIPWRECK AHEAD: TREASURE INSIDE. BUT MONSTERS ARE DRAWN TO IT.', 6); }
      if (wr.z > -22 && wr.z < 70) this.wreckNear = true;
      if (!wr.got && wr.z < 2.5 && wr.z > -2 && Math.abs(wr.x - this.shipX) < wr.r) {
        wr.got = true; const v = Math.round(this.cfg.sampleValue * this.S.sampleMul * 9); this.earned += v; this.treasure += v; this.treasures++; this.push('treasure', { v }); this.say('TREASURE! +$' + v, 5);
      }
    }
    this.wrecks = this.wrecks.filter((wr) => wr.z > -30);
    // near a wreck: a few percent per second that a monster is called, so it is more likely, never certain
    if (this.wreckNear && !this.guideLock && this.creature.state === 'none' && this.lev.state === 'none') {
      this.haunt += dt;
      if (this.haunt >= 1) { this.haunt -= 1; if (this.rng() < 0.09) { if (this.F.lev && this.rng() < 0.35) this.nextLev = Math.min(this.nextLev, this.t); else if (this.F.fish) this.nextCreature = Math.min(this.nextCreature, this.t); } }
    } else if (!this.wreckNear) this.haunt = 0;
    if (go) this.sTimer -= dt;
    if (this.sTimer <= 0) {
      this.sTimer = cfg.sample * this.rng.range(0.7, 1.3);
      const kind = this.rng.pick(SAMPLE_KINDS);
      this.samplesSeen++; this.samples.push({ kind, x: this.shipX + this.shipVx * (80 / VC) * 0.6 + this.rng.range(-5, 5), y: this.rng.range(-0.8, 0.6), z: 80, r: 0.9, got: false, rot: this.rng() * TAU });
    }
    let warn = null;
    for (const d of this.debris) {
      if (go) { d.z -= VC * dt; d.rot += d.spin * dt; }
      const xAt = this.shipX + this.shipVx * Math.max(0, d.z) / VC, reach = d.r * 0.8 + 1.9;
      if (!d.hit && d.z > 0 && d.z < 36 && Math.abs(d.x - xAt) < reach) { warn = warn == null ? d.z : Math.min(warn, d.z); if (!d.warned) { d.warned = true; this.push('warn', { z: d.z }); } }
      if (!d.hit && d.z < 1.6 && d.z > -1.5 && Math.abs(d.x - this.shipX) < d.r * 0.8 + 1.5) {
        d.hit = true;
        const base = { rock: 24, barrel: 14, beam: 19, crate: 11 }[d.kind] * (0.85 + this.rng() * 0.3);
        const dmg = base * this.S.armor * (d.env ? 0.6 : 1); this.hull -= dmg; this.hits++; if (d.env) this.envHits++; this.push('hit', { dmg, x: d.x });
        if (this.hull <= 0) return this._fail('hull');
      }
    }
    this.warnZ = warn;
    this.debris = this.debris.filter((d) => d.z > -4);
    for (const s of this.samples) {
      if (go) { s.z -= VC * dt; s.rot += dt * 0.6; }
      if (!s.got && s.z < 1.8 && s.z > -1.5 && Math.abs(s.x - this.shipX) < 1.9 * this.S.pickup) {
        s.got = true; this.sampleCount++; const v = Math.round(cfg.sampleValue * this.S.sampleMul * SAMPLE_MULT[s.kind]); this.earned += v; this.push('sample', { v, kind: s.kind });
      }
    }
    this.samples = this.samples.filter((s) => s.z > -4 && !(s.got && s.z < 0));
  }

  // ---------------------------------------------------------------------------------- oxygen room
  compressorStep(dt, dir) {
    const c = this.comp; c.cfg.Ptank = this.cfg.tank * this.S.tankP;
    const before = c.delivered;
    if (this.batt <= 0 && dir > 0) return 0;
    const W = c.step(dt, dir);
    if (c.delivered > before) { this.store = Math.min(100, this.store + (c.delivered - before) * this.compYield); this.push('o2add'); }
    this.batt = Math.max(0, this.batt - W / c.cfg.eta / 1000);
    if (c.hotEvent) { c.hotEvent = false; this.push('overheat'); this.say('COMPRESSOR TOO HOT: LET GO OF THE FLYWHEEL UNTIL THE GAS COOLS DOWN.', 5); }
    return W;
  }
  // opening the green tank valve with stored air tops the cabin oxygen up to its MAXIMUM, all at once
  toggleFeed() {
    if (this.store < 0.5 && !this.feed) { this.push('feed_empty'); return; }
    if (this.store > 2 && this.o2 < this.S.o2Cap - 0.01) { this.o2 = this.S.o2Cap; this.store = 0; this.feed = false; this.fedCount = (this.fedCount || 0) + 1; this.push('valve', { which: 'tank' }); this.push('o2feed'); this.say('CABIN OXYGEN FULL', 3); return; }
    this.feed = !this.feed; this.push('valve', { which: 'tank' });
  }
  _feed(dt) {
    if (!this.feed) return;
    const room = this.S.o2Cap - this.o2, mv = Math.min(this.store, 35 * dt, room);
    this.store -= mv; this.o2 += mv; if (mv > 0) this.push('o2feed');
    if (this.store <= 0.05 || room <= 0.05) { if (this.store <= 0.05) { this.feed = false; this.store = 0; this.push('valve', { which: 'tank', auto: true }); } }
  }
  // the next thing the player should touch in the oxygen room (used for the highlights, the info screen and the guided walkthrough)
  // returns { id: what to click/hold, key: which step, idx: 0..6 position in the 7-step list, msg }
  o2Step() {
    const c = this.comp, full = c.x >= c.cfg.xmax - 1e-3, empty = c.x <= c.cfg.xmin + 1e-3, ready = c.P >= c.cfg.Ptank * 0.995;
    const st = (id, key, idx, msg) => { if (idx >= 3) this.o2Hi = Math.max(this.o2Hi || 0, idx); if (empty && idx === 0 || this.fedCount !== this._o2Fed) { this._o2Fed = this.fedCount; if (idx <= 1) this.o2Hi = 0; } return { id, key, idx, msg }; };
    if (c.intake && (this.o2Hi || 0) >= 3 && !full && !empty) return st('valve_in', 'close_in', 2, 'CLOSE THE BLUE INTAKE VALVE AGAIN, THEN KEEP COMPRESSING.');   // never point back at an earlier step
    if (c.intake) return full ? st('valve_in', 'close_in', 2, 'CYLINDER FULL. CLOSE THE BLUE INTAKE VALVE.') : st('flywheel', 'draw', 1, 'HOLD THE FLYWHEEL TO DRAW FRESH AIR INTO THE CYLINDER.');
    if (c.discharge) {
      if (empty) return c.cycleDelivered > 0 ? st('valve_out', 'close_out', 5, 'DONE. CLOSE THE AMBER DISCHARGE VALVE.') : st('valve_out', 'close_out', 5, 'NOT ENOUGH AIR WAS TRAPPED. CLOSE THE AMBER VALVE, THEN FILL THE CYLINDER COMPLETELY.');
      return st('flywheel', 'push', 4, ready ? 'KEEP HOLDING THE FLYWHEEL: THE AIR IS FLOWING INTO THE TANK.' : 'DISCHARGE IS OPEN. KEEP HOLDING: THE AIR ENTERS THE TANK WHEN THE PRESSURE REACHES THE TANK LINE.');
    }
    if (this.store > 2 && !this.feed && this.o2 < this.S.o2Cap - 1 && (empty || full)) return st('valve_tank', 'feed', 6, 'AIR IS STORED IN THE TANK. OPEN THE GREEN TANK VALVE TO FEED THE CABIN.');
    if (empty) return st('valve_in', 'open_in', 0, 'START A NEW CYCLE: OPEN THE BLUE INTAKE VALVE.');             // an empty cylinder always means: begin again at step 1
    if (ready) return st('valve_out', 'open_out', 4, 'PRESSURE IS AT THE TANK LINE. OPEN THE AMBER DISCHARGE VALVE, THEN HOLD THE FLYWHEEL.');
    if (!ready) return st('flywheel', 'compress', 3, c.hot ? 'TOO HOT: LET GO FOR A MOMENT. THE GAS COOLS DOWN.' : 'HOLD THE FLYWHEEL TO COMPRESS THE AIR UNTIL THE PRESSURE REACHES THE TANK LINE.');
    return st('valve_out', 'open_out', 4, 'PRESSURE IS AT THE TANK LINE. OPEN THE AMBER DISCHARGE VALVE, THEN HOLD THE FLYWHEEL.');
  }


  // ---------------------------------------------------------------------------------- sea conditions
  _env(dt, go) {
    // currents push the whole sub sideways, sediment blinds you, vents heat the cabin; rock fields and passages are made of obstacles
    if (this.curT > 0) { this.curT -= dt; if (this.curT <= 0) this.curTarget = 0; }
    this.curV += (this.curTarget - this.curV) * Math.min(1, dt * 1.2); this.shipX += this.curV * dt;
    if (this.siltT > 0) this.siltT -= dt; this.silt += ((this.siltT > 0 ? 1 : 0) - this.silt) * Math.min(1, dt * 0.7);
    if (this.ventT > 0) this.ventT -= dt; this.ventHeat += ((this.ventT > 0 ? 11 : 0) - this.ventHeat) * Math.min(1, dt * 0.5);
    this.envNow = this.ventT > 0 ? 'vent' : this.curT > 0 ? 'current' : this.siltT > 0 ? 'silt' : '';
    if (this.guideLock || this.gl.state !== 'none' || this.creature.state !== 'none' || this.lev.state !== 'none') return;
    if (go) this.envTimer -= dt;
    if (this.envTimer > 0) return;
    this.envTimer = this.rng.range(80, 160);
    if (this.rng() > 0.7) return;                                          // rare: not every timer gives one
    const kinds = ['rocks', 'current', 'silt', 'narrow']; if (this.F.zones) kinds.push('vent');
    let tot = 0; for (const k of kinds) tot += this.envW[k]; let r = this.rng() * tot, kind = kinds[0]; for (const k of kinds) { r -= this.envW[k]; if (r <= 0) { kind = k; break; } }
    this.spawnEnv(kind);
  }
  spawnEnv(kind) {
    this.envCount++; this.envLog.push(kind);
    const lead = this.shipX + this.shipVx * (80 / VC) * 0.85;
    if (kind === 'vent') { this.ventT = this.rng.range(24, 36); this.say('HYDROTHERMAL VENTS: THE WATER IS GETTING HOT. WATCH THE CABIN TEMPERATURE AND FIND COLD WATER IF IT CLIMBS.', 8); }
    else if (kind === 'current') { const sgn = this.rng() < 0.5 ? -1 : 1; this.curT = this.rng.range(16, 26); this.curTarget = sgn * this.rng.range(3.6, 5.8); this.say('STRONG CURRENT FROM THE ' + (sgn > 0 ? 'LEFT' : 'RIGHT') + ': THE SUB IS BEING PUSHED SIDEWAYS. STEER AGAINST IT.', 8); }
    else if (kind === 'silt') { this.siltT = this.rng.range(20, 32); this.say('SEDIMENT CLOUD: VISIBILITY IS DROPPING. WATCH THE RADAR.', 8); }
    else if (kind === 'rocks') {
      this.say('ROCK FORMATION AHEAD: FIND THE GAPS AND STEER CAREFULLY.', 8);
      for (let row = 0; row < 2; row++) { const gap = Math.floor(this.rng.range(0, 5)); for (let i = 0; i < 5; i++) { if (i === gap) continue;
        const r = this.rng.range(3.0, 3.6); this.debris.push({ kind: 'rock', x: lead + (i - 2) * 7.5 + this.rng.range(-0.6, 0.6), y: this.rng.range(-0.8, 0.8), z: 84 + row * 34 + this.rng.range(-3, 3), r, rot: this.rng() * TAU, spin: this.rng.range(-0.3, 0.3), hit: false, env: 'rocks' }); } }
    } else if (kind === 'narrow') {
      this.say('NARROW PASSAGE AHEAD: THE WALLS CLOSE IN. STEER CAREFULLY THROUGH THE MIDDLE.', 8);
      const ph = this.rng() * TAU; for (let i = 0; i < 9; i++) { const c = lead + 3.4 * Math.sin(ph + i * 0.5); for (const sd of [-1, 1]) this.debris.push({ kind: 'rock', x: c + sd * 7.4, y: this.rng.range(-0.5, 0.5), z: 84 + i * 9.5, r: 3.4, rot: this.rng() * TAU, spin: 0, hit: false, env: 'wall' }); }
    }
    this.push('env', { kind });
  }

  // ---------------------------------------------------------------------------------- THE NULL
  forceGlitch() { if (this.gl.state === 'none') this._glStart(); }
  _glStart() { const g = this.gl; g.state = 'omen'; g.t = 0; g.z = 120; g.heavyT = 0; g.hold = false; this.glCount++; this.push('glitch_omen'); this.say('THE RADAR IS CORRUPTING. SEVERAL CONTACTS ALL AROUND THE SUB. SOMETHING IS WRONG.', 9); }
  _glitch(dt) {
    const g = this.gl;
    if (g.state === 'none') {
      if (this.guideLock || this.t < 40 || this.creature.state !== 'none' || this.lev.state !== 'none') return;
      this.gTimer -= dt;
      if (this.gTimer <= 0) { this.gTimer = 20; if (this.rng() < 0.0065) this._glStart(); }       // about one chance in ten per voyage, so it may never show up at all
      return;
    }
    g.t += dt;
    if (g.state === 'omen') { if (this.tour) g.t = Math.min(g.t, 12); if (g.t > 13) { g.state = 'approach'; g.x = this.shipX + this.rng.range(-2, 2); g.t = 0; this.push('glitch_near'); } }
    else if (g.state === 'approach') {
      g.z -= 9 * dt; g.x += (this.shipX - g.x) * Math.min(1, dt * 0.8);
      if (g.hold) g.z = Math.max(g.z, 48);
      if (g.z <= 34) { g.state = 'charge'; g.t = 0; this.push('glitch_roar'); }
    } else if (g.state === 'charge') {
      g.z -= 26 * dt; g.x += (this.shipX - g.x) * Math.min(1, dt * 3);
      if (g.z <= 2) {
        g.state = 'swallowed'; g.t = 0; g.z = 0; g.heavyT = 0; this.hull = Math.max(1, this.hull - 6); this.push('glitch_swallow');
        this.buoyTarget = 0; this.buoyDelta = 0; this.buoyTimer = 1e6; this.shipVx = 0;
        if (!this.F.buoy) { this.F = Object.assign({}, this.F, { buoy: 1 }); this.glBallast = true; }
        this.say('SWALLOWED. THE BALLAST CHAMBER IS YOUR ONLY WAY OUT: MAKE THE SUB HEAVY.', 10);
      }
    } else if (g.state === 'swallowed') {
      this.hull -= 1.7 * this.S.armor * dt;
      if (this.hull <= 0) return this._fail('glitch');
      if (this.buoyS <= -0.4) g.heavyT += dt; else g.heavyT = Math.max(0, g.heavyT - dt * 0.6);
      if (g.heavyT >= 2.2) { g.state = 'spit'; g.t = 0; this.hull = Math.max(1, this.hull - 4); this.push('glitch_spit'); this.say('IT SPAT YOU OUT.', 6); }
    } else if (g.state === 'spit') {
      if (g.t > 2.2) { g.state = 'flee'; g.t = 0; g.z = 6; this.buoyTimer = 20; this.buoyTarget = 0; if (this.glBallast) { this.F = this.F0; this.glBallast = false; } this.gTimer = 150; this.push('glitch_gone'); }
    } else if (g.state === 'flee') {
      g.z += 34 * dt; if (g.z > 130) g.state = 'none';
    }
  }
  // the report card at the end of a voyage
  grade() {
    const V = this.cfg, F = this.F0 || this.F, parts = [];
    const lvl = (v, hi, mid, lo) => v >= hi ? ['Excellent', 1] : v >= mid ? ['Good', 0.8] : v >= lo ? ['Fair', 0.55] : ['Poor', 0.3];
    const hull = this.hull / 100; parts.push({ k: 'hull', label: 'Hull integrity remaining', val: Math.round(this.hull) + '%', sc: clamp(hull, 0, 1), w: 0.3 });
    if (F.o2) { const [t, sc] = lvl(this.minO2, 0.35, 0.2, 0.1); parts.push({ k: 'o2', label: 'Oxygen management', val: t, sc, w: 0.15 }); }
    if (F.zones) { const f = this.tAllT > 0 ? this.tOkT / this.tAllT : 1, [t, sc] = lvl(f, 0.9, 0.75, 0.55); parts.push({ k: 'temp', label: 'Temperature control', val: t, sc, w: 0.15 }); }
    parts.push({ k: 'hits', label: 'Collisions', val: String(this.hits), sc: clamp(1 - 0.12 * this.hits, 0, 1), w: 0.15 });
    const disc = this.sampleCount + this.treasures, seen = this.samplesSeen + (this.wrecks.length + this.treasures); parts.push({ k: 'disc', label: 'Discoveries', val: String(disc), sc: this.samplesSeen > 0 ? clamp(this.sampleCount / this.samplesSeen / 0.8, 0, 1) : 1, w: 0.15 });
    const ratio = this.t / V.time, ts = ratio <= 1.1 ? 1 : ratio <= 1.5 ? 0.7 : 0.4; parts.push({ k: 'time', label: 'Dive time', val: Math.round(this.t) + ' s (target ' + V.time + ' s)', sc: ts, w: 0.1 });
    let sw = 0, sc = 0; for (const q of parts) { sw += q.w; sc += q.w * q.sc; } sc /= sw;
    const G = [[0.96, 'A+'], [0.9, 'A'], [0.85, 'A-'], [0.8, 'B+'], [0.74, 'B'], [0.68, 'B-'], [0.62, 'C+'], [0.56, 'C'], [0.5, 'C-'], [0.4, 'D']]; let letter = 'F'; for (const [th, l] of G) if (sc >= th) { letter = l; break; }
    const bonus = Math.round(V.bonus * 0.4 * sc * sc / 10) * 10;
    return { score: sc, letter, parts, bonus };
  }
  _fail(reason) {
    if (this.done) return;
    this.done = true; this.win = false; this.reason = reason; this.push('fail', { reason });
  }
  // what the player is paid at the end: living pays well, dying pays almost nothing
  payout() {
    if (this.free) return { total: 0, bonus: 0, samples: 0 };
    if (this.win) { const g = this.grade(); return { total: this.cfg.bonus + this.earned + g.bonus, bonus: this.cfg.bonus, perf: g.bonus, samples: this.earned, grade: g }; }
    const part = Math.floor(this.earned * 0.1); return { total: part, bonus: 0, samples: part };
  }
}

// text for the game-over screen
const FAIL_TEXT = {
  hull: ['HULL BREACH', 'The pressure hull cracked. Steer around the debris when the COLLISION alarm sounds.'],
  oxygen: ['OUT OF OXYGEN', 'The crew ran out of air. Run back to the compressor before the supply is empty.'],
  heat: ['HEAT STROKE', 'The cabin stayed far too hot for too long. Steer into a cold zone on the thermal radar.'],
  cold: ['HYPOTHERMIA', 'The cabin stayed far too cold for too long. Steer into a hot zone on the thermal radar.'],
  pressure: ['CRUSHED BY THE DEEP', 'You stayed too long below the hull rating and the pressure crushed it. Upgrade the Pressure Hull for more time at depth, dive efficiently, and keep the descent on target.'],
  creature: ['THE GAUNT GOT YOU', 'You did not sound the horn in time. Hold the horn until the signal bar is full.'],
  glitch: ['DIGESTED BY THE NULL', 'You did not make the sub heavy in time. When the Null swallows you, go to the buoyancy room [B] and cool the gas (or add load) until it spits you out.'],
  leviathan: ['TAKEN BY THE VIGIL', 'The Vigil reached the window. Flash the exterior lights quickly (tap L) when it gets close.'],
};
