"""Operating-limit preview for a Free-Play setup: what the closed piston-cylinder allows BEFORE the run starts.

Everything here is computed from the setup itself (never from the run in progress):
  * hard limits   - where the model stops because the physics (or the property tables) no longer apply;
  * warning limits - the operating limits the lab warns about;
  * a forecast    - a quick trial run at the present heater power and load, listing what happens and when.
"""
import math
from dataclasses import replace

import numpy as np

from . import performance as perf
from . import piston_dynamics as pd
from .simulator import PistonSimulator

F_SEARCH_MAX = 5e7

# critical constants (Tc [K], Pc [Pa], acentric factor) for the Pitzer check of the ideal-gas assumption
_CRIT = {"air": (132.5, 3.77e6, 0.035), "nitrogen": (126.2, 3.39e6, 0.037), "oxygen": (154.6, 5.043e6, 0.022),
         "helium": (5.2, 0.228e6, -0.39), "argon": (150.9, 4.898e6, -0.002), "carbon dioxide": (304.1, 7.38e6, 0.239),
         "hydrogen": (33.2, 1.297e6, -0.216), "ammonia": (405.4, 11.333e6, 0.257)}


def psat_ammonia(T):
    """Saturation pressure of ammonia [Pa] (Antoine fit, 239-372 K, extended slightly); used to flag condensation of the 'ideal gas'."""
    import numpy as np
    T = np.asarray(T, float)
    return 1e5 * 10.0 ** (4.86886 - 1113.928 / (np.clip(T, 200.0, 405.0) - 10.409))


def condensing(gas_name, P, T):
    """Ratio P / P_sat(T) for ammonia (> 1 means the vapor would condense and the ideal-gas model no longer applies); else None."""
    if str(gas_name).strip().lower() != "ammonia":
        return None
    T = np.asarray(T, float)
    r = np.asarray(P, float) / psat_ammonia(T)
    return np.where(T < 405.0, r, 0.0 * r)


def p_within(gas_name, T, tol=0.05):
    """Pressure up to which Z stays within tol of 1 at temperature T (None = no practical limit)."""
    Tc, Pc, w = _CRIT.get(str(gas_name).strip().lower(), (None, None, None))
    if Tc is None:
        return None
    Tr = T / Tc
    B = (0.083 - 0.422 / Tr ** 1.6) + w * (0.139 - 0.172 / Tr ** 4.2)
    if abs(B) < 1e-9:
        return None
    return tol * Tr * Pc / abs(B)


def zfactor(gas_name, P, T):
    """Compressibility factor Z from the virial (Pitzer) correlation; Z = 1 means the ideal-gas law is exact. Arrays allowed."""
    Tc, Pc, w = _CRIT.get(str(gas_name).strip().lower(), (None, None, None))
    if Tc is None:
        return 1.0 + 0 * np.asarray(P, float)
    Tr, Pr = np.asarray(T, float) / Tc, np.asarray(P, float) / Pc
    B0 = 0.083 - 0.422 / Tr ** 1.6
    B1 = 0.139 - 0.172 / Tr ** 4.2
    return 1.0 + (B0 + w * B1) * Pr / Tr


def _load_valid(p, F):
    """True if the setup is valid and survives the instant re-equilibration under load F."""
    try:
        q = replace(p, Fext=F)
        sim = PistonSimulator(q)
    except Exception:  # noqa: BLE001
        return False
    return bool(sim.valid) and sim.status == "ok"


def force_limits(p):
    """(F_lowest, F_highest) [N] that keep a valid equilibrium (higher loads overheat / over-pressurise the fluid)."""
    C0 = p.Patm * p.A + p.mp * p.g
    if pd.is_water(p):
        from .water_piston import P_LOW
        f_low = P_LOW * p.A - C0
    else:
        f_low = -C0
    f_low += 1e-3 * abs(C0)
    F0 = pd.balancing_load(p.P0, p)
    lo = F0
    hi = max(F0 + 1.0e3, 1.0e3)
    while _load_valid(p, hi) and hi < F_SEARCH_MAX:
        lo, hi = hi, hi * 2
    if hi >= F_SEARCH_MAX and _load_valid(p, hi):
        return f_low, float("inf")
    for _ in range(16):
        mid = 0.5 * (lo + hi)
        if _load_valid(p, mid):
            lo = mid
        else:
            hi = mid
    return f_low, lo


def forecast(p, run_len):
    """Trial run at the present settings -> dict of extremes, first limit crossings and the event list."""
    sim = PistonSimulator(replace(p))
    sim.run_to(run_len, 0.5)
    h, L = sim.hist(), p.limits
    out = dict(status=sim.status, t_end=sim.t, run_len=run_len, Pmax=float(np.max(h["P"])), Pmin=float(np.min(h["P"])),
               Tmax=float(np.max(h["T"])), Tmin=float(np.min(h["T"])), Vmax=float(np.max(h["V"])), Vmin=float(np.min(h["V"])),
               warn=[], events=sim.event_texts)
    def first(mask):
        idx = np.nonzero(mask)[0]
        return float(h["t"][idx[0]]) if len(idx) else None
    if math.isfinite(L.Pmax) and (t := first(h["P"] > L.Pmax)) is not None:
        out["warn"].append((t, "P_high"))
    if math.isfinite(L.Tmax) and (t := first(h["T"] > L.Tmax)) is not None:
        out["warn"].append((t, "T_high"))
    if math.isfinite(L.Tmin) and (t := first(h["T"] < L.Tmin)) is not None:
        out["warn"].append((t, "T_low"))
    if not pd.is_water(p):
        out["zdev"] = float(np.max(np.abs(zfactor(p.gas_name, h["P"], h["T"]) - 1.0)))
    cr = condensing(p.gas_name, h["P"], h["T"]) if not pd.is_water(p) else None
    out["cond"] = None if cr is None else float(np.max(cr))
    out["sim"] = sim
    return out


def static_envelope(p):
    """Limits that depend only on the fluid, geometry, initial state, stops and spring (not on the live heater/load)."""
    C = p.Patm * p.A + p.mp * p.g
    e = dict(Vlo=p.A * p.x_lo, Vhi=p.A * p.x_hi, Tlo=p.Tfloor, Thi=p.Tceil, limits=p.limits, stop_lo=p.stop_lo,
             stop_hi=p.stop_hi, spring=p.spring_on, water=pd.is_water(p), Plo=None, Phi=None)
    if e["water"]:
        from . import water as W
        from .water_piston import T_FLOOR, T_CEIL, P_LOW
        e.update(Tlo=T_FLOOR, Thi=T_CEIL, Plo=P_LOW, Phi=W.P_MAX)
    if not e["water"]:
        from .gas_properties import get_gas
        g = get_gas(p.gas_name)
        m = p.P0 * p.V0 / (g.R * p.T0)
        e.update(m=m, Z0=float(zfactor(p.gas_name, p.P0, p.T0)))
        c0 = condensing(p.gas_name, p.P0, p.T0)
        if c0 is not None:
            e["cond0"] = float(c0)
            e["Psat0"] = float(psat_ammonia(p.T0))
        if e["Vhi"] > p.V0:
            e["Q_to_hi"] = g.cp / g.R * p.P0 * (e["Vhi"] - p.V0)          # constant-pressure heating to the top of the stroke
            e["T_at_hi"] = p.P0 * e["Vhi"] / (m * g.R)
        if e["Vlo"] < p.V0:
            e["T_at_lo"] = p.P0 * e["Vlo"] / (m * g.R)
    else:
        e["m"] = p.m_in
    e["Flo"], e["Fhi"] = force_limits(p)
    if math.isfinite(p.limits.Pmax):
        e["Fwarn"] = (p.limits.Pmax - p.Patm) * p.A - p.mp * p.g
    return e


def live_envelope(p):
    """Quantities that follow the present load."""
    C = p.Patm * p.A + p.mp * p.g
    return dict(Pext=(C + p.Fext) / p.A,
                Pspring_hi=(C + p.Fext + p.ks * max(p.x_hi - p.xs, 0.0)) / p.A if p.spring_on else None)


def static_signature(p):
    return (p.gas_name, round(p.P0, 3), round(p.T0, 4), round(p.V0, 9), round(p.mp, 6),
            p.m_in if p.m_in == p.m_in else 0, p.q0 if p.q0 == p.q0 else -1, p.stop_lo, round(p.x_lo, 9),
            p.stop_hi, round(p.x_hi, 9), p.spring_on, p.ks, round(p.xs, 9))


def forecast_signature(p, run_len):
    return static_signature(p) + (round(float(p.Fext), 3), round(p.Qdot, 4), round(run_len, 3))
