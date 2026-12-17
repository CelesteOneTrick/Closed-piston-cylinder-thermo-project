/* thermo.js - closed-system piston-cylinder physics for the game.
   A direct JavaScript port of thermolab/piston_dynamics.py (same equations, same regimes LO/FREE/SPR/HI,
   same ideal-gas table) so the game and the Python lab agree; tools/check_js_vs_python.py verifies this.

   Quasi-equilibrium piston, state = gas temperature T:
       P A = P_atm A + m_p g + F_ext + k_s (x - x_s)+            (force balance)
       m c_v dT/dt = Qdot + UA (T_amb - T) - P A dx/dt            (first law, closed system)            */
'use strict';
const RU = 8314.462618;
const GASES = {
  'air': ['Air', 287.0, 718.0], 'nitrogen': ['Nitrogen', 296.8, 743.0], 'oxygen': ['Oxygen', 259.8, 658.0],
  'helium': ['Helium', 2076.9, 3115.6], 'argon': ['Argon', 208.1, 312.2], 'carbon dioxide': ['Carbon dioxide', 188.9, 657.0],
  'hydrogen': ['Hydrogen', 4124.0, 10183.0], 'ammonia': ['Ammonia', 488.2, 1605.0],
};
function getGas(name) {
  const g = GASES[String(name).trim().toLowerCase()];
  if (!g) throw new Error('unknown gas ' + name);
  const [nm, R, cv] = g, cp = cv + R;
  return { name: nm, R, cv, cp, k: cp / cv, M: RU / R };
}
const LO = -1, FREE = 0, SPR = 1, HI = 2;

function pistonParams(o) {
  const p = Object.assign({
    gas: 'Air', D: 0.12, Lmin: 0.02, Lmax: 1.2, P0: 200e3, T0: 300, V0: 5e-3, mp: 10, Patm: 101325, g: 9.81,
    Tamb: 300, Qdot: 0, UA: 0, Fext: NaN, stopLo: false, xlo: NaN, stopHi: false, xhi: NaN, springOn: false, ks: 20e3, xs: NaN,
  }, o || {});
  const gp = getGas(p.gas);
  p.R = gp.R; p.cv = gp.cv; p.cp = gp.cp; p.k = gp.k;
  p.A = Math.PI * p.D * p.D / 4; p.x0 = p.V0 / p.A;
  p.xLo = (p.stopLo && isFinite(p.xlo)) ? Math.max(p.Lmin, p.xlo) : p.Lmin;
  p.xHi = (p.stopHi && isFinite(p.xhi)) ? Math.min(p.Lmax, p.xhi) : p.Lmax;
  if (!isFinite(p.xs)) p.xs = p.x0;
  p.m = p.P0 * p.V0 / (p.R * p.T0);
  if (!isFinite(p.Fext)) p.Fext = (p.P0 - p.Patm) * p.A - p.mp * p.g;   // balance the starting pressure
  return p;
}

class Piston {
  constructor(params) {
    this.p = pistonParams(params);
    this.reset();
  }
  reset() {
    const p = this.p;
    this.t = 0; this.T = p.T0; this.F = p.Fext; this.Fdot = 0; this.Wb = 0; this.Qh = 0; this.Qw = 0; this.Wl = 0;
    this.reg = this.classify(this.T, this.F, null);
  }
  loadBase(F) { const p = this.p; return p.Patm * p.A + p.mp * p.g + F; }
  springForce(x) { const p = this.p; return p.springOn ? p.ks * Math.max(x - p.xs, 0) : 0; }
  freePos(T, F) {
    const p = this.p, C = this.loadBase(F);
    if (C <= 0) return [Infinity, Infinity];
    const mRT = p.m * p.R * T, u = mRT / C;
    if (p.springOn && u > p.xs) {
      const b = C - p.ks * p.xs, disc = Math.sqrt(b * b + 4 * p.ks * mRT);
      const xf = b <= 0 ? (-b + disc) / (2 * p.ks) : 2 * mRT / (b + disc);
      return [xf, u];
    }
    return [u, u];
  }
  position(T, F) { const xf = this.freePos(T, F)[0]; return Math.min(Math.max(xf, this.p.xLo), this.p.xHi); }
  classify(T, F, prev) {
    const p = this.p, xf = this.freePos(T, F)[0], tol = 1e-12;
    if (prev == null) {
      if (xf <= p.xLo) return LO; if (xf >= p.xHi) return HI;
      return (p.springOn && xf > p.xs) ? SPR : FREE;
    }
    if (xf <= p.xLo + (prev === LO ? tol : -tol)) return LO;
    if (xf >= p.xHi + (prev === HI ? -tol : tol)) return HI;
    if (p.springOn && xf > p.xs + (prev === SPR ? -tol : tol)) return SPR;
    return FREE;
  }
  // dT/dt (+ dWb, dQh, dQw) for regime reg at temperature T, load F (changing at Fdot), heater Q, wall UA
  rhs(T, F, Fdot, Q, reg) {
    const p = this.p, Qw = p.UA * (p.Tamb - T);
    if (reg === LO || reg === HI) return [(Q + Qw) / (p.m * p.cv), 0, Q, Qw, 0];
    const C = this.loadBase(F); let x, Dn;
    if (reg === SPR) { x = this.freePos(T, F)[0]; Dn = C + p.ks * (2 * x - p.xs); } else { x = p.m * p.R * T / C; Dn = C; }
    const XT = p.m * p.R / Dn, XF = -x / Dn, PA = p.m * p.R * T / x;
    const Td = (Q + Qw - PA * XF * Fdot) / (p.m * p.cv + PA * XT), xd = XT * Td + XF * Fdot;
    return [Td, PA * xd, Q, Qw, F * xd];
  }
  _rk4(T, F, Fdot, Q, reg, h) {
    const k1 = this.rhs(T, F, Fdot, Q, reg);
    const k2 = this.rhs(T + 0.5 * h * k1[0], F + 0.5 * h * Fdot, Fdot, Q, reg);
    const k3 = this.rhs(T + 0.5 * h * k2[0], F + 0.5 * h * Fdot, Fdot, Q, reg);
    const k4 = this.rhs(T + h * k3[0], F + h * Fdot, Fdot, Q, reg);
    const o = [];
    for (let i = 0; i < 5; i++) o.push((k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6);
    return o;
  }
  // advance by dt seconds with heater power Q [W]; locates regime changes by bisection
  step(dt, Q) {
    const p = this.p; let left = dt, guard = 0;
    const hmax = 0.01;
    while (left > 1e-12 && guard++ < 400) {
      const h = Math.min(left, hmax);
      const d = this._rk4(this.T, this.F, this.Fdot, Q, this.reg, h);
      let Tn = this.T + h * d[0], Fn = this.F + h * this.Fdot;
      let reg2 = this.classify(Tn, Fn, this.reg);
      if (reg2 !== this.reg) {                  // bisect for the instant the regime boundary is crossed
        let lo = 0, hi = h;
        for (let i = 0; i < 45; i++) {
          const mid = 0.5 * (lo + hi), dd = this._rk4(this.T, this.F, this.Fdot, Q, this.reg, mid);
          const r = this.classify(this.T + mid * dd[0], this.F + mid * this.Fdot, this.reg);
          if (r === this.reg) lo = mid; else hi = mid;
        }
        const hh = Math.max(lo, 1e-12), dd = this._rk4(this.T, this.F, this.Fdot, Q, this.reg, hh);
        this._accum(dd, hh); this.T += hh * dd[0]; this.F += hh * this.Fdot; this.t += hh; left -= hh;
        this.reg = reg2;                                   // the regime the step was heading into
        continue;
      }
      this._accum(d, h); this.T = Tn; this.F = Fn; this.t += h; left -= h;
      if (this.T < 50 || this.T > 3000) this.T = Math.min(3000, Math.max(50, this.T));   // model validity range
    }
  }
  _accum(d, h) { this.Wb += h * d[1]; this.Qh += h * d[2]; this.Qw += h * d[3]; this.Wl += h * d[4]; }
  setLoad(Ftarget, rate) { this._Ftarget = Ftarget; this._Frate = rate; }
  // stepping with a load that ramps toward a target (smooth operator action)
  advance(dt, Q) {
    if (this._Ftarget != null && this.F !== this._Ftarget) {
      const need = this._Ftarget - this.F, rate = this._Frate || 1e9, dir = Math.sign(need), tmove = Math.abs(need) / rate;
      if (tmove <= dt) { this.Fdot = dir * rate; this.step(tmove, Q); this.F = this._Ftarget; this.Fdot = 0; this.reg = this.classify(this.T, this.F, this.reg); this.step(dt - tmove, Q); return; }
      this.Fdot = dir * rate; this.step(dt, Q); this.Fdot = 0; return;
    }
    this.Fdot = 0; this.step(dt, Q);
  }
  get x() { return this.position(this.T, this.F); }
  get V() { return this.p.A * this.x; }
  get P() { return this.p.m * this.p.R * this.T / this.V; }
  get U() { return this.p.m * this.p.cv * this.T; }
}

// ---------------------------------------------------------------------------------------------
//  Cabin heat balance coupled to the gas heat exchanger (temperature minigame)
//     C_cab dT_cab/dt = UA_c (T_gas - T_cab) + UA_env (T_water - T_cab) + Q_internal
// ---------------------------------------------------------------------------------------------
class ThermalSystem {
  constructor(cfg) {
    this.cfg = Object.assign({
      Ccab: 20e3, UAenv: 60, UAc: 90, Qint: 150, Pheat: 2500, Pcool: 1800,
      Pmax: 380e3, grace: 2.0, Tcab0: 20, bore: 0.6, load: [0, 14000, 28000],
    }, cfg || {});
    const c = this.cfg;
    const A = Math.PI * c.bore * c.bore / 4;
    // gas starts at 100 kPa + load-balanced pressure, 293 K, 0.12 m^3
    this.load = 0;
    this.gas = new Piston({ gas: 'Air', D: c.bore, Lmin: 0.1, Lmax: 2.0, P0: 101325 + (10 * 9.81 + c.load[0]) / A, T0: 293.15, V0: 0.25 * A,
      mp: 10, Patm: 101325, Tamb: 293.15, UA: 0, Fext: c.load[0], stopLo: true, xlo: 0.1, stopHi: true, xhi: 1.1 });
    this.Tcab = c.Tcab0; this.Twater = 4; this.heater = 0; this.cooler = 0; this.energyUsed = 0; this.tripped = false; this.overP = 0;
    this.hist = { t: [], P: [], T: [], V: [], Tcab: [] }; this._hacc = 0;
  }
  setLoadLevel(i) { this.load = i; this.gas.setLoad(this.cfg.load[i], 20000); }
  get Pgas() { return this.gas.P; }
  step(dt) {
    const c = this.cfg, g = this.gas;
    const Q = this.heater * c.Pheat - this.cooler * c.Pcool;     // W into the gas (first-law Q-dot)
    // gas exchanger: heat to cabin via conductance UAc, modelled as a wall loss with the cabin as ambient
    g.p.Tamb = this.Tcab + 273.15; g.p.UA = c.UAc;
    let n = Math.ceil(dt / 0.02), h = dt / n;
    for (let i = 0; i < n; i++) {
      g.advance(h, Q);
      if (g.T < 100) g.T = 100;
      const Tg = g.T - 273.15;
      this.Tcab += h * (c.UAc * (Tg - this.Tcab) + c.UAenv * (this.Twater - this.Tcab) + c.Qint) / c.Ccab;
    }
    this.energyUsed += (this.heater * c.Pheat + this.cooler * c.Pcool * 0.35) * dt;   // J
    // overpressure: while the pressure exceeds the safe limit, count time; a fuse blows after 2 s
    if (g.P > c.Pmax) this.overP += dt; else this.overP = Math.max(0, this.overP - dt * 0.5);
    if (this.overP > c.grace) this.tripped = true;
    this._hacc += dt;
    if (this._hacc >= 0.1) { this._hacc = 0; const H = this.hist; H.t.push(g.t); H.P.push(g.P / 1000); H.T.push(g.T - 273.15); H.V.push(g.V * 1000); H.Tcab.push(this.Tcab); if (H.t.length > 600) for (const k in H) H[k].shift(); }
  }
}

// ---------------------------------------------------------------------------------------------
//  Compressor cycle (oxygen room).  The trapped gas is a CLOSED system while both valves are shut.
// ---------------------------------------------------------------------------------------------
class Compressor {
  constructor(cfg) {
    // xmin is the clearance (dead) volume: small enough that even an isothermal stroke can reach the highest tank line.
    this.cfg = Object.assign({ D: 0.34, xmin: 0.02, xmax: 0.62, Pin: 101325, Tin: 288, UA: 14, Ptank: 700e3, Tmax: 560, eta: 0.55, speed: 0.30, kc: 0.45 }, cfg || {});
    const c = this.cfg; this.A = Math.PI * c.D * c.D / 4; this.R = 287.0; this.cv = 718.0; this.gam = 1.4;
    this.reset();
  }
  reset() {
    const c = this.cfg;
    this.x = c.xmin; this.T = c.Tin; this.m = c.Pin * this.A * c.xmin / (this.R * c.Tin);
    this.intake = false; this.discharge = false; this.W = 0; this.Wcycle = 0; this.delivered = 0; this.cycleDelivered = 0; this.stage = 0;
    this.hot = false; this.hotEvent = false; this.back = 0; this.vented = 0; this.waiting = false;
    this.trace = [];
  }
  get V() { return this.A * this.x; }
  get P() { return this.m * this.R * this.T / this.V; }
  // advance: dir = +1 compress (piston toward the head), -1 retract; returns the work done on the gas in this step [J]
  //  * intake open      : the cylinder fills with fresh air at ambient conditions (any old gas is vented, so it can never get stuck)
  //  * discharge open   : acts as a CHECK VALVE: nothing leaves until the cylinder pressure reaches the tank line, then the gas is
  //                       pushed into the tank at the tank pressure. Opening it early is harmless: the gas is simply compressed first.
  //  * both shut        : closed system, first law with wall heat loss  m cv dT = -P dV + UA (Tin - T) dt
  //  Compression slows down as the volume shrinks (constant fractional rate) so the pressure rises smoothly and is easy to follow.
  step(dt, dir) {
    const c = this.cfg; let Wstep = 0;
    if (this.hot && this.T < c.Tmax - 70) this.hot = false;
    let dx = Math.abs(dir) < 0.01 ? 0 : dir < 0 ? c.speed * dt : -c.kc * (this.x - 0.5 * c.xmin) * dt;      // dir 0 = flywheel released: the piston stays where it is
    if (dir > 0 && this.hot && !(this.discharge && this.P >= c.Ptank * 0.995)) dx = 0;                // too hot: the flywheel jams until the gas cools
    let xn = clamp(this.x + dx, c.xmin, c.xmax);
    const dV = this.A * (xn - this.x);
    this.waiting = this.discharge && !this.intake && this.P < c.Ptank * 0.995 && dir > 0;
    if (this.intake && !this.discharge) {
      this.cycleDelivered = 0;
      this.x = xn; this.m = c.Pin * (this.A * this.x) / (this.R * c.Tin); this.T = c.Tin;
    } else if (this.discharge && !this.intake && dV < 0 && this.P >= c.Ptank * 0.995) {
      const dm = Math.min(this.m, this.m * (-dV) / this.V);
      this.m -= dm; this.delivered += dm; this.cycleDelivered += dm; Wstep = c.Ptank * (-dV); this.x = xn;
      this.T += (c.Tin - this.T) * Math.min(1, 0.5 * dt);
    } else {
      const n = 8, h = dt / n;
      for (let i = 0; i < n; i++) {
        const dVi = dV / n, P = this.m * this.R * this.T / this.V;
        this.T += (-P * dVi + c.UA * (c.Tin - this.T) * h) / (this.m * this.cv);
        this.x = clamp(this.x + dx / n, c.xmin, c.xmax);
        if (dVi < 0) Wstep += -P * dVi;
      }
    }
    if (this.T > c.Tmax && !this.hot) { this.hot = true; this.hotEvent = true; }
    this.W += Wstep; this.Wcycle += Wstep;
    return Wstep;
  }
}

// plain helper used by the visualisations: adiabatic / isothermal reference curves for a P-V diagram
function polytropic(P1, V1, n, V) { return P1 * Math.pow(V1 / V, n); }


// ---------------------------------------------------------------------------------------------
//  Buoyancy gas chamber: a sealed closed system (piston-cylinder). Heater / cooler add or remove heat, the load is a weight
//  stack on the piston (sets the pressure while the piston moves freely). Piston height sets the displaced volume.
// ---------------------------------------------------------------------------------------------
class BuoySystem {
  constructor(cfg) {
    this.cfg = Object.assign({ Pheat: 2500, Pcool: 1800, Pmax: 330e3, grace: 2, bore: 0.6, loads: [0, 25000, 50000], rate: 20000, UA: 2.5, xlo: 0.4, xhi: 1.0, x0: 0.7, T0: 300 }, cfg || {});
    const c = this.cfg, A = Math.PI * c.bore * c.bore / 4;
    this.A = A; this.load = 1; this.heat = 0; this.cool = 0; this.overP = 0; this.fault = 0; this.faultCount = 0; this.venting = 0; this.tripped = false; this.energy = 0;
    this.gas = new Piston({ gas: 'Air', D: c.bore, Lmin: 0.1, Lmax: 1.4, P0: 101325 + (10 * 9.81 + c.loads[1]) / A, T0: c.T0, V0: A * c.x0, mp: 10, Patm: 101325,
      Tamb: 277, UA: c.UA, Fext: c.loads[1], stopLo: true, xlo: c.xlo, stopHi: true, xhi: c.xhi });
    this.hist = { t: [], P: [], T: [], V: [] }; this._hacc = 0;
  }
  static frac(level) { return [0, 0.5, 1][level]; }
  setLoad(i) { if (this.fault > 0) return false; this.load = i; this.gas.setLoad(this.cfg.loads[i], this.cfg.rate); return true; }
  cycleHeat() { if (this.fault > 0) return false; this.heat = (this.heat + 1) % 3; if (this.heat) this.cool = 0; return true; }
  cycleCool() { if (this.fault > 0) return false; this.cool = (this.cool + 1) % 3; if (this.cool) this.heat = 0; return true; }
  vent() { if (this.fault > 0 || this.venting > 0) return false; this.venting = 2.5; this.heat = 0; return true; }
  get x() { return this.gas.x; }
  get s() { return (this.gas.x - this.cfg.xlo) / (this.cfg.xhi - this.cfg.xlo); }       // 0 = piston down (heavy) ... 1 = piston up (light)
  get P() { return this.gas.P; }
  step(dt, Twater) {
    const c = this.cfg, g = this.gas, hf = BuoySystem.frac(this.heat), cf = BuoySystem.frac(this.cool);
    const Q = (this.fault > 0 ? 0 : hf * c.Pheat - cf * c.Pcool) - (this.venting > 0 ? 3000 : 0);
    if (this.venting > 0) this.venting -= dt;
    g.p.Tamb = Twater + 273.15;
    const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    for (let i = 0; i < n; i++) { g.advance(h, Q); if (g.T < 100) g.T = 100; }
    this.energy += (hf * c.Pheat + cf * c.Pcool * 0.35) * dt * (this.fault > 0 ? 0 : 1);
    if (g.P > c.Pmax) this.overP += dt; else this.overP = Math.max(0, this.overP - dt * 0.5);
    if (this.overP > c.grace && this.fault <= 0) { this.fault = 14; this.heat = 0; this.cool = 0; this.overP = 0; this.faultCount++; this.tripped = true; }
    if (this.fault > 0) this.fault -= dt;
    this._hacc += dt;
    if (this._hacc >= 0.1) { this._hacc = 0; const H = this.hist; H.t.push(g.t); H.P.push(g.P / 1000); H.T.push(g.T - 273.15); H.V.push(g.V * 1000); if (H.t.length > 400) for (const k in H) H[k].shift(); }
  }
}
