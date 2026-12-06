"""Simulation engine for the closed-system piston-cylinder (no GUI code).

Advances the gas temperature with the numerical solver, tracks which regime the piston is in
(resting on a stop, free, or pushing against the spring), locates regime changes with solver events,
applies sudden load changes as constant-external-pressure jumps, and stores the complete time history.

    sim = PistonSimulator(params)
    sim.step(dt) / sim.run_to(t_end, dt_out)
    sim.set_live(Qdot, Fext, UA)       # operator inputs between steps
    h = sim.hist()          # dict of NumPy arrays
    s = sim.snapshot()      # dict of current derived properties

status: 'ok' | 'invalid_low' | 'invalid_high' | 'stalled' | 'solver_error' | 'invalid_initial'

Works for ideal gases (differential state = temperature) and for water with phase change (see water_piston.py).
"""
import math

import numpy as np

from . import piston_dynamics as pd
from . import thermo_calc as tc
from .numerical_solver import Settings, integrate
from .units import SI

NCOL = 15  # t x T Wb Qh Qw WL Sg mode F Q U P q ph
REG_NAME = {pd.LO: "on the LOWER stop", pd.FREE: "free", pd.SPR: "pushing the spring", pd.HI: "on the UPPER stop"}


def _region(ph, q):
    """Phase region used for display: compressed liquid / saturated liquid / mixture / saturated vapor / superheated."""
    if ph == 2 and q < 1e-4:
        return 1
    if ph == 2 and q > 1 - 1e-4:
        return 3
    return int(ph)


class PistonSimulator:
    def __init__(self, params, settings: Settings = None):
        self.settings = settings or Settings()
        self.output_dt = 0.02
        self.p = None
        self.reset(params)

    # ------------------------------------------------------------------
    def reset(self, params=None):
        if params is not None:
            self.p = pd.finalize(params)
        p = self.p
        self.valid, self.messages = pd.validate_initial(p)
        self.t = 0.0
        self.status = "ok"
        self.events = []
        self.n = 0
        self._H = np.zeros((1024, NCOL))
        self.y = np.array([p.T0, 0, 0, 0, 0, 0], dtype=float)
        if not self.valid:
            self.status = "invalid_initial"
            self.reg = pd.FREE
            self._H[0] = [0, p.x0, p.T0, 0, 0, 0, 0, 0, 0, 0, 0, 0, p.P0, float("nan"), -1]
            self.n = 1
            return
        self.reg, self.y[0], jump = pd.start(p)
        self._st0 = pd.initial_thermo(p)
        self._U0 = self._st0.get("U", p.m * self._st0["u"])
        self._s0 = self._st0.get("s", 0.0)
        self._ph_last = None
        self._append_row(0.0, self._st0)                              # the starting state itself (before any re-equilibration)
        self._phase_event(0.0, self._st0)
        if jump:                                                      # not in force balance: equilibrate at once
            self._load_jump(pd.inputs(0.0, p)[1], initial=True)

    @property
    def event_log(self):
        """(time, text) pairs in SI units."""
        return [(t, self.fmt_event(k, d, SI)) for t, k, d in self.events]

    def event_texts(self, U=SI):
        return [(t, self.fmt_event(k, d, U)) for t, k, d in self.events]

    @staticmethod
    def fmt_event(kind, d, U):
        def st(d):
            return f"P = {U.s('P', d['P'], 1)}, V = {U.s('V', d['V'], 3)}, T = {U.s('T', d['T'], 1)}"
        if kind == "load":
            return (f"Load changed to {U.s('F', d['F'], 0)}: piston moved instantly {U.n('V', d['V1'], 2)} -> "
                    f"{U.s('V', d['V2'], 2)} (irreversible, {U.s('S', d['dS'], 4)} generated).")
        if kind == "init":
            return (f"Initial state was not in force balance: piston moved instantly {U.n('V', d['V1'], 2)} -> "
                    f"{U.s('V', d['V2'], 2)} (irreversible, {U.s('S', d['dS'], 4)} generated).")
        if kind == "T_low":
            return f"Temperature fell below {U.s('T', d['lim'], 0)}: the fluid model is no longer valid."
        if kind == "T_high":
            return f"Temperature exceeded {U.s('T', d['lim'], 0)}: the fluid model is no longer valid."
        if kind == "P_high":
            return f"Pressure exceeded {U.s('P', d['lim'], 0)}: the water model is no longer valid."
        if kind == "lo":
            return f"Piston came to rest on the LOWER stop ({st(d)})."
        if kind == "hi":
            return f"Piston reached the UPPER stop ({st(d)}); the fluid is now heated at constant volume."
        if kind == "liftoff":
            return f"Piston LIFTED OFF the lower stop at P = {U.s('P', d['P'], 1)} ({st(d)})."
        if kind == "leave_hi":
            return f"Piston left the upper stop ({st(d)})."
        if kind == "spring":
            return f"Piston touched the SPRING ({st(d)}); pressure now rises with volume."
        if kind == "spring_off":
            return f"Spring released the piston ({st(d)})."
        if kind == "phase":
            return f"Phase change: {d['old']} -> {d['new']} ({st(d)})."
        return d.get("text", kind)

    def _ev(self, kind, **data):
        self.events.append((self.t, kind, data))
        del self.events[:-200]

    def set_live(self, Qdot, Fext, UA):
        """Update the operator-adjustable inputs between steps (a changed load triggers an instant re-equilibration)."""
        p = self.p
        changed = abs(Qdot - p.Qdot) > 1e-9 and self.status == "ok" and self.n > 0
        p.Qdot, p.UA = Qdot, UA
        if changed:                      # record the new heater power at once so every graph shows it immediately
            self._append_row(self.t)
        if p.FextFun is None and self.status == "ok" and abs(Fext - p.Fext) > 1e-9:
            if pd.load_ok(Fext, p):
                self._load_jump(Fext)

    # ------------------------------------------------------------------
    def _append_row(self, t, th=None):
        if self.n + 1 > self._H.shape[0]:
            self._H = np.vstack([self._H, np.zeros((self._H.shape[0], NCOL))])
        Q, F = pd.inputs(t, self.p)
        y = self.y
        if th is None:
            th = pd.thermo(self.p, y, t, self.reg)
        self._H[self.n] = [t, th["x"], th["T"], y[1], y[2], y[3], y[4], y[5], pd.mode_of(self.reg), F, Q,
                           th["U"], th["P"], th["q"], th["ph"]]
        self.n += 1

    def _record(self, tt, Y):
        p, mode = self.p, pd.mode_of(self.reg)
        for i in range(len(tt)):
            if self.n + 1 > self._H.shape[0]:
                self._H = np.vstack([self._H, np.zeros((self._H.shape[0], NCOL))])
            Q, F = pd.inputs(tt[i], p)
            th = pd.thermo(p, Y[i], tt[i], self.reg)
            self._H[self.n] = [tt[i], th["x"], th["T"], *Y[i][1:], mode, F, Q, th["U"], th["P"], th["q"], th["ph"]]
            self.n += 1
            self._phase_event(tt[i], th)

    def _phase_event(self, t, th):
        """Log a change of phase region (water only)."""
        if not pd.is_water(self.p):
            return
        from .water import SHORT_PHASE
        code = _region(th["ph"], th["q"])
        if self._ph_last is not None and code != self._ph_last:
            self.events.append((t, "phase", dict(old=SHORT_PHASE[self._ph_last].lower(), new=SHORT_PHASE[code].lower(),
                                                 P=th["P"], V=self.p.A * th["x"], T=th["T"])))
            del self.events[:-200]
        self._ph_last = code

    def _now(self):
        return pd.thermo(self.p, self.y, self.t, self.reg)

    def _check_validity(self, T):
        p = self.p
        if T < p.Tfloor:
            self.status = "invalid_low"
            self._ev("T_low", lim=p.Tfloor)
        elif T > p.Tceil:
            self.status = "invalid_high"
            self._ev("T_high", lim=p.Tceil)

    # ------------------------------------------------------------------
    def _load_jump(self, Fnew, initial=False):
        """Sudden change of the external force: instant move to the new equilibrium (first law)."""
        p = self.p
        st1 = pd.initial_thermo(p) if initial else self._now()
        res = pd.load_jump(p, st1, Fnew)
        self.y[0] = res["z"]
        self.y[1] += res["W"]
        self.y[4] += Fnew * (res["x2"] - res["x1"])
        self.y[5] += res["dS"]
        p.Fext = Fnew
        self.reg = res["reg"]
        self._append_row(self.t)
        V1, V2 = p.A * res["x1"], p.A * res["x2"]
        if abs(V2 - V1) > 0.02e-3 * max(1.0, V1 / 5e-3) or initial:
            self._ev("init" if initial else "load", F=Fnew, V1=V1, V2=V2, dS=res["dS"])
        if not res["ok"]:
            self.status = "invalid_low"
            self._ev("T_low", lim=p.Tfloor)
        else:
            self._check_validity(res["T2"])

    def _recheck(self):
        """Correct the regime if numerical drift left the state on the wrong side of a boundary."""
        new = pd.recheck(self.p, self.y, self.t, self.reg)
        if new != self.reg:
            self.y[0] = pd.convert(self.p, self.y, self.t, self.reg, new)
            self.reg = new

    def _on_event(self, i, targets):
        p, tg = self.p, targets[i]
        if isinstance(tg, str):
            self.status = "invalid_low" if tg == "T_low" else "invalid_high"
            self._ev(tg, lim={"T_low": p.Tfloor, "T_high": p.Tceil}.get(tg, 16e6))
            return
        old = self.reg
        s = self.snapshot()
        self.y[0] = pd.convert(p, self.y, self.t, old, tg)
        self.reg = tg
        d = dict(P=s["P"], V=s["V"], T=s["T"])
        if tg == pd.LO:
            self._ev("lo", **d)
        elif tg == pd.HI:
            self._ev("hi", **d)
        elif old == pd.LO:
            self._ev("liftoff", **d)
        elif old == pd.HI:
            self._ev("leave_hi", **d)
        elif tg == pd.SPR:
            self._ev("spring", **d)
        else:
            self._ev("spring_off", **d)

    # ------------------------------------------------------------------
    def step(self, dt):
        """Advance the simulation by dt seconds (handles regime changes)."""
        if self.status != "ok" or not dt > 0:
            return
        p, s = self.p, self.settings
        t_end = self.t + dt
        n_out = max(2, math.ceil(dt / self.output_dt))
        guard = 0
        while self.t < t_end - 1e-12 and self.status == "ok":
            guard += 1
            if guard > 200:
                self.status = "stalled"
                self._ev("text", text="Solver stalled: too many regime changes in one step.")
                break
            self._recheck()
            reg = self.reg
            evs, targets = pd.make_events(p, reg)
            t_eval = np.linspace(self.t, t_end, n_out + 1)
            try:
                sol = integrate(lambda t, y: pd.rhs(t, y, p, reg), evs, self.t, t_end, self.y, t_eval, s)
            except Exception as exc:  # noqa: BLE001
                self.status = "solver_error"
                self._ev("text", text=f"Solver error: {exc}")
                break
            if not np.all(np.isfinite(sol.y)):
                self.status = "solver_error"
                self._ev("text", text="Solver produced non-finite values.")
                break
            fired = [i for i, te in enumerate(sol.t_events) if len(te) > 0]
            if fired:
                i = fired[0]
                te, ye = sol.t_events[i][0], np.array(sol.y_events[i][0], dtype=float)
                keep = sol.t[1:] < te - 1e-15
                self._record(sol.t[1:][keep], sol.y[:, 1:].T[keep])
                self.t, self.y = float(te), ye
                self._record([self.t], self.y[None, :])
                self._on_event(i, targets)
            else:
                self._record(sol.t[1:], sol.y[:, 1:].T)
                self.t, self.y = float(sol.t[-1]), sol.y[:, -1].copy()

    def run_to(self, t_end, dt_out=0.05):
        while self.t < t_end - 1e-12 and self.status == "ok":
            self.step(min(dt_out, t_end - self.t))

    # ------------------------------------------------------------------
    def hist(self):
        H, p = self._H[: self.n], self.p
        h = dict(t=H[:, 0], x=H[:, 1], T=H[:, 2], Wb=H[:, 3], Qh=H[:, 4], Qw=H[:, 5], WL=H[:, 6],
                 Sg=H[:, 7], mode=H[:, 8], F=H[:, 9], Q=H[:, 10], U=H[:, 11], P=H[:, 12], q=H[:, 13], ph=H[:, 14])
        h["V"] = p.A * h["x"]
        h["Qnet"] = h["Qh"] + h["Qw"]
        if p.spring_on:
            ext = np.maximum(h["x"] - p.xs, 0.0)
            h["Fs"], h["Es"] = p.ks * ext, 0.5 * p.ks * ext ** 2
        else:
            h["Fs"] = h["Es"] = np.zeros_like(h["x"])
        return h

    def snapshot(self):
        p, y = self.p, self.y
        Q, F = pd.inputs(self.t, p)
        th = pd.thermo(p, y, self.t, self.reg)
        x, T, P = th["x"], th["T"], th["P"]
        V = p.A * x
        Fs = pd.spring_force(x, p)
        Es, Es0 = pd.spring_energy(x, p), pd.spring_energy(p.x0, p)
        if pd.is_water(p):
            dS = p.m * (th["s"] - self._s0)
        else:
            dS = tc.delta_entropy(p.m, p.cp, p.R, p.T0, T, p.P0, P)
        return dict(
            t=self.t, x=x, T=T, V=V, P=P, Q=Q, F=F, Pext=pd.external_pressure(F, p),
            U=th["U"], dU=th["U"] - self._U0,
            Wb=y[1], Qheater=y[2], Qwall=y[3], Qnet=y[2] + y[3], Wload=y[4], Sgen=y[5],
            Fspring=Fs, Espring=Es, engaged=bool(p.spring_on and x > p.xs + 1e-12),
            dS=dS, quality=th["q"], phase=int(th["ph"]), v=th["v"], h=th["h"], s=th["s"],
            mode=pd.mode_of(self.reg), reg=self.reg, status=self.status,
            Wuseful=y[4] + p.mp * p.g * (x - p.x0) + (Es - Es0),
        )
