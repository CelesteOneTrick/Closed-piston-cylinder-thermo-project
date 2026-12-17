"""'Run until a target is reached' for the live controls.

The user picks a property (pressure, temperature, volume ...), a target value, and optionally a control that is
changed at a steady rate (heater power or external force) until the target is hit. This module

  * checks the request BEFORE it is armed with a trial run on a copy of the simulation:
      - is the target inside what the model and the operating limits allow,
      - is it reached at all, and does an operating limit or the model's validity range get violated first,
      - is the answer numerically accurate (the trial is repeated with a much tighter solver and the two crossing
        times are compared);
  * advances the live simulation while locating the crossing time to within microseconds (bisection on a copy of
    the state), so the run stops AT the target instead of one frame after it.

All values are SI.
"""
import copy
import math
import time
from dataclasses import replace

from . import piston_dynamics as pd
from .numerical_solver import Settings

# key -> (label, unit quantity key for the UI, snapshot key)
PROPS = {
    "P": ("Pressure", "P", "P"),
    "T": ("Temperature", "T", "T"),
    "V": ("Volume", "V", "V"),
    "Qnet": ("Net heat added Q", "E", "Qnet"),
    "Wb": ("Boundary work W_b", "E", "Wb"),
    "dU": ("Internal-energy change", "E", "dU"),
    "x": ("Vapor quality x (water)", None, "quality"),
}
AUTO = "Any heating or cooling rate (the program picks the heater power)"
CONTROLS = ["Hold the controls as they are", "Change the heater power at a steady rate", "Change the external force at a steady rate", AUTO]
CTL_CODE = {CONTROLS[0]: None, CONTROLS[1]: "Q", CONTROLS[2]: "F", CONTROLS[3]: "AUTO"}
SUB = 0.05                 # longest sub-step while looking for the crossing [s]
CROSS_TOL = 1e-7           # bisection resolution in time [s]
ACC_REL = 1e-4             # largest accepted miss of the target, relative
CONV_TOL = 1e-3            # largest accepted disagreement between normal and tight solver, relative to the time


def value(sim, key):
    return float(sim.snapshot()[PROPS[key][2]])


def clamp(x, lo, hi):
    return min(max(x, lo), hi)


def install_ramp(sim, cfg):
    """Make the chosen control follow its ramp (continuous where the model supports it)."""
    p = sim.p
    ctl, t0 = cfg["ctl"], cfg["t_arm"]
    if ctl == "Q":
        Q0, r, lo, hi = cfg["Q0"], cfg["rate"], cfg["qlo"], cfg["qhi"]
        p.QdotFun = lambda t: clamp(Q0 + r * (t - t0), lo, hi)
    elif ctl == "F" and not pd.is_water(p):
        F0, r, lo, hi = cfg["F0"], cfg["rate"], cfg["flo"], cfg["fhi"]
        p.FextFun = lambda t: clamp(F0 + r * (t - t0), lo, hi)


def ramp_value(cfg, t):
    r, t0 = cfg["rate"], cfg["t_arm"]
    if cfg["ctl"] == "Q":
        return clamp(cfg["Q0"] + r * (t - t0), cfg["qlo"], cfg["qhi"])
    if cfg["ctl"] == "F":
        return clamp(cfg["F0"] + r * (t - t0), cfg["flo"], cfg["fhi"])
    return None


def remove_ramp(sim, cfg):
    """Stop ramping: keep the control at its present value."""
    p = sim.p
    if cfg["ctl"] == "Q":
        p.Qdot, p.QdotFun = ramp_value(cfg, sim.t), None
    elif cfg["ctl"] == "F":
        v = ramp_value(cfg, sim.t)
        if p.FextFun is not None:
            p.Fext, p.FextFun = v, None


def violation(sim):
    """Text describing a violated model or operating limit in the present state, else None."""
    p, L = sim.p, sim.p.limits
    if sim.status != "ok":
        why = {"invalid_high": "the temperature went above the upper limit of the model",
               "invalid_low": "the temperature (or pressure) left the lower limit of the model",
               "stalled": "the solver stalled", "solver_error": "the solver failed"}.get(sim.status, "the state became invalid")
        return f"{why} (the physics model no longer applies)"
    s = sim.snapshot()
    if math.isfinite(L.Pmax) and s["P"] > L.Pmax:
        return f"the pressure {s['P']/1e3:.1f} kPa exceeds the operating limit {L.Pmax/1e3:.0f} kPa"
    if math.isfinite(L.Tmax) and s["T"] > L.Tmax:
        return f"the temperature {s['T']:.1f} K exceeds the operating limit {L.Tmax:.0f} K"
    if math.isfinite(L.Tmin) and s["T"] < L.Tmin:
        return f"the temperature {s['T']:.1f} K is below the operating limit {L.Tmin:.0f} K"
    if math.isfinite(L.Vmax) and s["V"] > L.Vmax:
        return f"the volume {s['V']*1e3:.2f} L exceeds the operating limit"
    return None


def target_problem(sim, cfg):
    """Quick check of the target value itself against the model and the operating limits -> message or None."""
    p, L, k, tv = sim.p, sim.p.limits, cfg["prop"], cfg["target"]
    water = pd.is_water(p)
    if k == "x" and not water:
        return "Vapor quality only exists for water."
    if k == "x" and not 0.0 <= tv <= 1.0:
        return "Vapor quality must be between 0 and 1."
    if k == "T":
        if not p.Tfloor < tv < p.Tceil:
            return f"A target temperature of {tv:.1f} K is outside the range where the model is valid ({p.Tfloor:.0f}-{p.Tceil:.0f} K)."
        if math.isfinite(L.Tmax) and tv > L.Tmax:
            return f"The target temperature {tv:.1f} K is above the operating limit of {L.Tmax:.0f} K."
        if math.isfinite(L.Tmin) and tv < L.Tmin:
            return f"The target temperature {tv:.1f} K is below the operating limit of {L.Tmin:.0f} K."
    if k == "P":
        if tv <= 0:
            return "A pressure must be positive."
        if water:
            from .water import P_MAX
            from .water_piston import P_LOW
            if not P_LOW <= tv <= P_MAX:
                return f"For water the model covers {P_LOW/1e3:.1f} kPa to {P_MAX/1e6:.0f} MPa; the target is outside it."
        if math.isfinite(L.Pmax) and tv > L.Pmax:
            return f"The target pressure {tv/1e3:.1f} kPa is above the operating limit of {L.Pmax/1e3:.0f} kPa."
    if k == "V":
        Vlo, Vhi = p.A * p.x_lo, p.A * p.x_hi
        if not Vlo <= tv <= Vhi:
            return (f"The target volume {tv*1e3:.4g} L is outside the stroke of this cylinder "
                    f"({Vlo*1e3:.4g} to {Vhi*1e3:.4g} L, set by the cylinder and the stops).")
        if math.isfinite(L.Vmax) and tv > L.Vmax:
            return f"The target volume is above the operating limit of {L.Vmax*1e3:.2f} L."
    return None


def _live(sim, cfg, Ql, Fl, UA):
    """Apply the live controls for the next sub-step; the ramped control follows its ramp instead of the slider."""
    ctl, water = cfg["ctl"], pd.is_water(sim.p)
    Q = sim.p.Qdot if ctl == "Q" else Ql
    if ctl == "F":
        F = ramp_value(cfg, sim.t) if water else sim.p.Fext
    else:
        F = Fl
    sim.set_live(Q, F, UA)


def advance(sim, dt, cfg, Qlive, Flive, UA):
    """Advance sim by dt (in sub-steps), stopping exactly at the target.

    Returns dict(state='running'|'reached'|'violation', t, value, err, text).
    """
    k, tg = cfg["prop"], cfg["target"]
    scale = max(abs(tg), 1e-12)
    t_end = sim.t + dt
    v0 = value(sim, k)
    if abs(v0 - tg) <= ACC_REL * 1e-3 * scale and not cfg.get("moved"):
        return dict(state="reached", t=sim.t, value=v0, err=abs(v0 - tg) / scale, text="")
    while sim.t < t_end - 1e-12 and sim.status == "ok":
        h = min(SUB, t_end - sim.t)
        before = copy.deepcopy(sim)
        _live(sim, cfg, Qlive, Flive, UA)
        sim.step(h)
        cfg["moved"] = True
        v1 = value(sim, k)
        crossed = (v0 - tg) * (v1 - tg) <= 0 and v0 != v1
        if crossed:
            lo, hi = 0.0, h
            side0 = v0 - tg
            best = None
            for _ in range(60):
                if hi - lo < CROSS_TOL:
                    break
                mid = 0.5 * (lo + hi)
                c = copy.deepcopy(before)
                _live(c, cfg, Qlive, Flive, UA)
                c.step(mid)
                vm = value(c, k)
                if (vm - tg) * side0 > 0:
                    lo = mid
                else:
                    hi, best = mid, c
            if best is None:
                best = copy.deepcopy(before)
                _live(best, cfg, Qlive, Flive, UA)
                best.step(hi)
            sim.__dict__.clear()
            sim.__dict__.update(best.__dict__)
            v = value(sim, k)
            return dict(state="reached", t=sim.t, value=v, err=abs(v - tg) / scale, text="")
        bad = violation(sim)
        if bad:
            return dict(state="violation", t=sim.t, value=v1, err=float("nan"), text=bad)
        v0 = v1
    bad = violation(sim)
    if bad:
        return dict(state="violation", t=sim.t, value=value(sim, k), err=float("nan"), text=bad)
    return dict(state="running", t=sim.t, value=value(sim, k), err=float("nan"), text="")


def _trial(sim0, cfg, t_limit, Qlive, Flive, UA, settings=None, budget=None):
    t_wall = time.time()
    sim = copy.deepcopy(sim0)
    if settings is not None:
        sim.settings = settings
    c = dict(cfg, moved=False)
    install_ramp(sim, c)
    lo = hi = value(sim, cfg["prop"])
    res = dict(state="running")
    while sim.t < t_limit - 1e-9:
        res = advance(sim, min(0.5, t_limit - sim.t), c, Qlive, Flive, UA)
        v = value(sim, cfg["prop"])
        lo, hi = min(lo, v), max(hi, v)
        if res["state"] != "running":
            break
        if budget is not None and time.time() - t_wall > budget:
            res = dict(state="timeout")
            break
    res.update(lo=lo, hi=hi, t_stop=sim.t)
    return res


def _check_core(sim0, cfg, t_limit, Qlive, Flive, UA):
    """Trial run(s) on a copy -> dict(ok, text, t_reach, ...). Never changes sim0."""
    p = sim0.p
    bad = target_problem(sim0, cfg)
    if bad:
        return dict(ok=False, reason="range", text=bad)
    if sim0.status != "ok":
        return dict(ok=False, reason="state", text="The simulation is not in a valid state; press Reset first.")
    remain = max(t_limit - sim0.t, 0.0)
    if remain <= 1e-9:
        return dict(ok=False, reason="time", text="The run length has already been used up; reset or increase the run length.")
    k = cfg["prop"]
    unit = {"P": "Pa", "T": "K", "V": "m^3", "Qnet": "J", "Wb": "J", "dU": "J", "x": ""}[k]
    r1 = _trial(sim0, cfg, t_limit, Qlive, Flive, UA)
    if r1["state"] == "violation":
        return dict(ok=False, reason="violation", r1=r1, t_reach=None, text=f"Not allowed: before the target is reached, {r1['text']} (at t = {r1['t']:.2f} s). "
                    "The target cannot be reached with these settings without violating the limits.")
    if r1["state"] != "reached":
        return dict(ok=False, reason="notreached", r1=r1, text=f"The target is NOT reached within the remaining {remain:.0f} s: the property only varies between "
                    f"{r1['lo']:.6g} and {r1['hi']:.6g} {unit} (target {cfg['target']:.6g} {unit}). "
                    "Change the heater/load, choose a ramp, or lengthen the run.")
    # numerical accuracy: repeat with a much tighter solver and compare the crossing time
    fine = Settings(solver="DOP853", rtol=1e-11, atol=1e-12, max_step=0.005)
    r2 = _trial(sim0, cfg, t_limit, Qlive, Flive, UA, settings=fine)
    dt_diff = abs(r2["t"] - r1["t"]) if r2["state"] == "reached" else float("inf")
    conv = dt_diff <= CONV_TOL * max(r1["t"], 1.0)
    acc = r1["err"] <= ACC_REL
    if not (conv and acc):
        return dict(ok=False, reason="accuracy", r1=r1, t_reach=r1["t"], text=("Not accurate enough: "
                    + ("the target is missed by %.2e (relative) because the property jumps across it (a sudden load change). " % r1["err"] if not acc else "")
                    + ("the normal and the tight solver disagree on the crossing time by %.3g s. " % dt_diff if not conv else "")
                    + "Choose a smaller ramp rate or a different target."))
    return dict(ok=True, t_reach=r1["t"], err=r1["err"], dt_diff=dt_diff,
                text=f"OK: the target is reached at t = {r1['t']:.3f} s with no limit violated. Accuracy check passed "
                     f"(miss {r1['err']:.1e} relative; a much tighter solver agrees on the time to {dt_diff:.1e} s).")


# ----------------------------------------------------------------------
#  advice: what to change so that a failed target check passes (every suggestion is verified by a trial run)
# ----------------------------------------------------------------------
def nearest_valid_target(sim0, cfg):
    """A target value close to the requested one that is inside the model range and the operating limits."""
    p, L, k, tv = sim0.p, sim0.p.limits, cfg["prop"], cfg["target"]
    snap = sim0.snapshot()
    if k == "x":
        return min(max(tv, 0.0), 1.0)
    lo, hi = -math.inf, math.inf
    if k == "T":
        lo, hi = p.Tfloor, p.Tceil
        if math.isfinite(L.Tmax):
            hi = min(hi, L.Tmax)
        if math.isfinite(L.Tmin):
            lo = max(lo, L.Tmin)
        span = hi - lo
        lo, hi = lo + 0.02 * span, hi - 0.02 * span
    elif k == "P":
        lo, hi = 1.5e3 if pd.is_water(p) else 100.0, 16e6 if pd.is_water(p) else 1e8
        if math.isfinite(L.Pmax):
            hi = min(hi, L.Pmax)
        hi *= 0.98
    elif k == "V":
        lo, hi = p.A * p.x_lo, p.A * p.x_hi
        span = hi - lo
        lo, hi = lo + 0.02 * span, hi - 0.02 * span
    return min(max(tv, lo), hi) if lo < hi else snap[PROPS[k][2]]


def _passes(sim0, cfg, t_limit, Q, F, UA, budget=4.0):
    r = _trial(sim0, cfg, t_limit, Q, F, UA, budget=budget)
    return r["state"] == "reached" and r["err"] <= ACC_REL, r


def advise(sim0, cfg, t_limit, Qlive, Flive, UA, res):
    """-> dict(ctl, rate, Q, dur, target, why) describing a change that makes the check pass, or None if none was found."""
    reason = res.get("reason")
    ctl, rate = cfg["ctl"], cfg["rate"]
    now = value(sim0, cfg["prop"])
    sign = 1.0 if cfg["target"] > now else -1.0
    t_wall, TOTAL = time.time(), 25.0
    tries = []

    def verified(c2, t2=t_limit, Q2=Qlive):
        if time.time() - t_wall > TOTAL:
            return False
        ok, _ = _passes(sim0, c2, t2, Q2, Flive, UA)
        if not ok:
            return False
        full = _check_core(sim0, c2, t2, Q2, Flive, UA)
        return bool(full.get("ok"))

    remain = max(t_limit - sim0.t, 1.0)
    if reason == "range":
        v = nearest_valid_target(sim0, cfg)
        return dict(ctl=ctl, rate=rate, Q=Qlive, dur=t_limit, target=v, why="target")
    if reason in ("violation", "accuracy"):
        if ctl:
            for f in (0.5, 0.25, 0.1, 0.05, 0.02, 0.01):
                c2 = dict(cfg, rate=rate * f)
                if verified(c2):
                    return dict(ctl=ctl, rate=rate * f, Q=Qlive, dur=t_limit, target=cfg["target"], why="slower")
        elif Qlive != 0.0:
            for f in (0.5, 0.25, 0.1, 0.05, 0.02):
                if verified(cfg, Q2=Qlive * f):
                    return dict(ctl=None, rate=0.0, Q=Qlive * f, dur=t_limit, target=cfg["target"], why="heater")
        r1 = res.get("r1") or {}
        ext = r1.get("hi" if sign > 0 else "lo")
        if ext is not None and abs(ext - now) > 1e-12:
            for frac in (0.9, 0.7, 0.5):
                tgt2 = now + frac * (ext - now)
                if verified(dict(cfg, target=tgt2)):
                    return dict(ctl=ctl, rate=rate, Q=Qlive, dur=t_limit, target=tgt2, why="target")
        return None
    if reason == "notreached":
        r1 = res.get("r1") or {}
        if ctl:
            for f in (2.0, 5.0, 20.0, 100.0, 500.0, 3000.0, 20000.0):
                if verified(dict(cfg, rate=rate * f)):
                    return dict(ctl=ctl, rate=rate * f, Q=Qlive, dur=t_limit, target=cfg["target"], why="faster")
        else:
            moved = (r1.get("hi", now) - now) if sign > 0 else (now - r1.get("lo", now))
            if moved > 1e-9 * max(abs(now), 1e-9):                       # it moves toward the target, only too slowly
                need = abs(cfg["target"] - now) / moved * remain * 1.25 + sim0.t
                if need <= 20000 and verified(cfg, t2=need):
                    return dict(ctl=None, rate=0.0, Q=Qlive, dur=need, target=cfg["target"], why="longer")
            for code, base in (("Q", (2.0, 10.0, 50.0, 250.0)), ("F", (20.0, 100.0, 500.0, 2500.0))):
                for b in base:
                    for sg in (sign, -sign):
                        c2 = dict(cfg, ctl=code, rate=sg * b, t_arm=sim0.t)
                        if code == "Q":
                            c2.update(Q0=float(sim0.p.Qdot), qlo=-1e6, qhi=1e6)
                        else:
                            c2.update(F0=float(sim0.p.Fext), flo=-1e9, fhi=1e9)
                        if verified(c2):
                            return dict(ctl=code, rate=sg * b, Q=Qlive, dur=t_limit, target=cfg["target"], why="ramp")
        return None
    return None


def check(sim0, cfg, t_limit, Qlive, Flive, UA):
    """Trial run(s) on a copy -> dict(ok, text, fix, ...). A failed check carries `fix`: a verified change that would work."""
    res = _check_core(sim0, cfg, t_limit, Qlive, Flive, UA)
    res["fix"] = None
    if not res["ok"] and res.get("reason") in ("range", "violation", "notreached", "accuracy"):
        try:
            res["fix"] = advise(sim0, cfg, t_limit, Qlive, Flive, UA, res)
        except Exception:  # noqa: BLE001
            res["fix"] = None
    return res


# ----------------------------------------------------------------------
#  "any heating / cooling rate": the user only gives the end condition; the heater power is chosen here
# ----------------------------------------------------------------------
def _round3(x):
    return float(f"{x:.3g}")


def _auto_one(sim0, cfg, t_limit, Flive, UA, sign, qmax):
    """Pick a constant heater power (sign*P) for which the target is reached at a moderate time and every check passes."""
    c = dict(cfg, ctl=None, rate=0.0)
    remain = max(t_limit - sim0.t, 1e-9)
    aim = 0.35 * remain
    P, r = 100.0, None
    while P <= qmax * 1.0000001:
        r = _trial(sim0, c, t_limit, sign * P, Flive, UA, budget=8.0)
        if r["state"] in ("reached", "violation", "timeout"):
            break
        P *= 10.0
    else:
        P = qmax
    cands = []
    if r is not None and r["state"] == "reached":
        t1 = r["t"]
        if t1 > 1e-6:
            cands.append(min(max(P * t1 / aim, 0.01), qmax))
        cands += [P, P / 4.0, P / 20.0]
    else:
        cands = [min(P, qmax)]
    last = None
    for Pc in cands:
        Pc = _round3(Pc)
        res = _check_core(sim0, c, t_limit, sign * Pc, Flive, UA)
        res["Q_auto"] = sign * Pc
        last = res
        if res["ok"]:
            return res
    return last


def check_auto(sim0, cfg, t_limit, Flive, UA, direction, qmax=1e6):
    """direction = +1 heating, -1 cooling. -> same dict as check(), plus Q_auto (the heater power to use)."""
    bad = target_problem(sim0, cfg)
    if bad:
        return dict(ok=False, reason="range", text=bad, fix=None)
    if sim0.status != "ok":
        return dict(ok=False, reason="state", text="The simulation is not in a valid state; press Reset first.", fix=None)
    res = _auto_one(sim0, cfg, t_limit, Flive, UA, direction, qmax)
    if res["ok"]:
        word = "heating" if direction > 0 else "cooling"
        res["text"] = (f"OK: {word} at any rate works. The program will use a steady heater power of {res['Q_auto']:.4g} W "
                       f"(set on the heater slider when you start). " + res["text"])
        res["fix"] = None
        return res
    if res.get("reason") == "notreached":
        other = _auto_one(sim0, cfg, t_limit, Flive, UA, -direction, qmax)
        if other["ok"]:
            res["text"] += (" The target CAN be reached by " + ("cooling" if direction > 0 else "heating")
                            + ": change the Direction setting.")
    elif res.get("reason") == "violation":
        other = _auto_one(sim0, cfg, t_limit, Flive, UA, -direction, qmax)
        if other["ok"]:
            res["text"] += (" The target CAN be reached by " + ("cooling" if direction > 0 else "heating")
                            + ": change the Direction setting.")
        else:
            res["text"] += " (The path to the target does not depend on how fast you heat, so a different rate cannot avoid this; choose another target or other starting conditions.)"
    if not res["ok"] and cfg["prop"] == "P" and res.get("reason") in ("notreached", "violation"):
        res["text"] += (" Note: with a freely moving piston under a constant load the pressure stays constant while heating or cooling. "
                        "To change the pressure, use the stops or the spring (SETUP), or make the piston stuck, or change the load.")
    res["fix"] = None
    if res.get("reason") == "range":
        res["fix"] = dict(ctl=None, rate=0.0, Q=0.0, dur=t_limit, target=nearest_valid_target(sim0, cfg), why="target")
    return res
