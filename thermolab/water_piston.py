"""Water (liquid / vapour) version of the quasi-equilibrium piston model.

Same physics as the ideal-gas model in `piston_dynamics` (massless piston, force balance, stops, spring,
sudden load changes), but the working fluid is water with real phase change (IAPWS-IF97, see `water.py`).

Because the temperature stops changing while water boils, T cannot be the differential state. The state
variable z = y[0] depends on the regime:

    FREE  piston free, spring not touching   P = (P_atm A + m_p g + F_ext)/A = const  ->  z = h  [J/kg]  (m dh/dt = Qdot)
    SPR   piston free, spring compressed     P = (C + k_s (x - x_s))/A               ->  z = x  [m]
    LO    piston on the lower stop           v = A x_lo / m = const                  ->  z = T  [K]
    HI    piston on the upper stop           v = A x_hi / m = const                  ->  z = T  [K]

First law for the water (closed system):  m du/dt = Qdot + UA (T_amb - T) - P A dx/dt.
"""
import math
from dataclasses import replace

from scipy.optimize import brentq

from . import piston_dynamics as pd
from . import water as W

LO, FREE, SPR, HI = pd.LO, pd.FREE, pd.SPR, pd.HI
NAN = float("nan")
T_FLOOR, T_CEIL = 280.0, 1073.15
P_LOW = 1.5e3          # lowest pressure supported (Pa)


def is_water(p):
    return str(p.gas_name).strip().lower() == "water"


# ----------------------------------------------------------------------
def initial_state(p):
    """Thermodynamic state at the start (P0 and T0, or P0 and quality q0)."""
    if math.isfinite(p.q0):
        return W.state_Pq(p.P0, min(max(p.q0, 0.0), 1.0))
    return W.state_PT(p.P0, p.T0)


def finalize(p):
    A = math.pi * p.D ** 2 / 4
    st = initial_state(p)
    m = p.m_in
    V0 = m * st["v"]
    x0 = V0 / A
    x_lo = max(p.Lmin, p.xlo) if (p.stop_lo and math.isfinite(p.xlo)) else p.Lmin
    x_hi = min(p.Lmax, p.xhi) if (p.stop_hi and math.isfinite(p.xhi)) else p.Lmax
    xs = p.xs if math.isfinite(p.xs) else x0
    q = replace(p, gas_name="Water", R=W.R, cv=NAN, cp=NAN, k=NAN, A=A, m=m, V0=V0, T0=st["T"], x0=x0,
                x_lo=x_lo, x_hi=x_hi, xs=xs, Tfloor=T_FLOOR, Tceil=T_CEIL)
    if math.isnan(q.Fext):
        q.Fext = pd.default_load(q)
    return q


def configure_start(p, lower_gap=None, upper_gap=None, spring=None, ks=20e3, spring_offset=0.0):
    """configure() for water: the start position comes from the initial state (needs m_in)."""
    A = math.pi * p.D ** 2 / 4
    x0 = p.m_in * initial_state(p).__getitem__("v") / A
    return replace(p, stop_lo=lower_gap is not None, xlo=(x0 - lower_gap) if lower_gap is not None else NAN,
                   stop_hi=upper_gap is not None, xhi=(x0 + upper_gap) if upper_gap is not None else NAN,
                   spring_on=spring in ("contact", "gap"), ks=ks,
                   xs=(x0 - spring_offset) if spring == "contact" else ((x0 + spring_offset) if spring == "gap" else NAN))


# ----------------------------------------------------------------------
def state(p, z, F, reg):
    """(x, st) for the differential state z in regime reg."""
    C = pd.load_base(F, p)
    if reg == LO or reg == HI:
        xb = p.x_lo if reg == LO else p.x_hi
        return xb, W.state_Tv(z, p.A * xb / p.m)
    if reg == FREE:
        st = W.state_Th(C / p.A, z)
        return p.m * st["v"] / p.A, st
    P = (C + p.ks * (z - p.xs)) / p.A
    return z, W.state_Pv(P, p.A * z / p.m)


def thermo(p, y, t, reg):
    Q, F = pd.inputs(t, p)
    x, st = state(p, y[0], F, reg)
    return dict(x=x, T=st["T"], P=st["P"], U=p.m * st["u"], q=st["q"], ph=st["phase"], v=st["v"], s=st["s"], h=st["h"],
                u=st["u"])


def net_force(p, T, reg, F):
    xb = p.x_lo if reg == LO else p.x_hi
    st = W.state_Tv(T, p.A * xb / p.m)
    return st["P"] * p.A - pd.load_base(F, p) - pd.spring_force(xb, p)


# ----------------------------------------------------------------------
def _dvdh(p_, st, hd):
    """dv/dh at constant pressure."""
    P, T = st["P"], st["T"]
    ph = st["phase"]
    if ph == W.MIXTURE or (ph == W.SATLIQ and hd >= 0) or (ph == W.SATVAP and hd < 0):
        f = W.sat(T)
        return (f["vg"] - f["vf"]) / (f["hg"] - f["hf"])
    fn = W.liquid if ph in (W.CPHASE, W.SATLIQ) else W.vapor
    d = 1e-3
    a, b = fn(T - d, P), fn(T + d, P)
    return (b[0] - a[0]) / (b[2] - a[2])


def rhs(t, y, p, reg):
    Q, F = pd.inputs(t, p)
    x, st = state(p, y[0], F, reg)
    Qw = p.UA * (p.Tamb - st["T"])
    qq = Q + Qw
    if reg == LO or reg == HI:
        v = p.A * x / p.m
        d = 1e-3
        cvv = (W.u_Tv(st["T"] + d, v) - W.u_Tv(st["T"] - d, v)) / (2 * d)
        return [qq / (p.m * cvv), 0.0, Q, Qw, 0.0, 0.0]
    PA = st["P"] * p.A
    if reg == FREE:
        hd = qq / p.m
        xd = p.m * _dvdh(p, st, hd) * hd / p.A
        return [hd, PA * xd, Q, Qw, F * xd, 0.0]
    C = pd.load_base(F, p)
    d = 1e-6 * max(x, 1e-3)

    def u_of(xx):
        return W.state_Pv((C + p.ks * (xx - p.xs)) / p.A, p.A * xx / p.m)["u"]

    dudx = (u_of(x + d) - u_of(x - d)) / (2 * d)
    xd = qq / (p.m * dudx + PA)
    return [xd, PA * xd, Q, Qw, F * xd, 0.0]


def make_events(p, reg):
    """Terminal events (functions, targets); a string target marks a model-validity event."""
    evs, targets = [], []
    memo = {}

    def st_of(t, y):
        k = (round(float(y[0]), 15), t)
        if k not in memo:
            if len(memo) > 8:
                memo.clear()
            memo[k] = state(p, y[0], pd.inputs(t, p)[1], reg)
        return memo[k]

    def add(f, direction, target):
        f.terminal = True
        f.direction = direction
        evs.append(f)
        targets.append(target)

    above_lo = SPR if (p.spring_on and p.x_lo > p.xs) else FREE
    below_hi = SPR if (p.spring_on and p.x_hi > p.xs) else FREE
    mid_spring = p.spring_on and p.x_lo < p.xs < p.x_hi

    if reg == LO or reg == HI:
        def fn(t, y):
            return net_force(p, y[0], reg, pd.inputs(t, p)[1])
        if reg == LO:
            add(fn, +1, above_lo)
        else:
            add(fn, -1, below_hi)
    else:
        add(lambda t, y: st_of(t, y)[0] - p.x_lo, -1, LO)
        add(lambda t, y: st_of(t, y)[0] - p.x_hi, +1, HI)
        if mid_spring:
            if reg == FREE:
                add(lambda t, y: st_of(t, y)[0] - p.xs, +1, SPR)
            else:
                add(lambda t, y: st_of(t, y)[0] - p.xs, -1, FREE)
        if reg == SPR:
            add(lambda t, y: W.P_MAX - st_of(t, y)[1]["P"], -1, "P_high")
    if reg == LO or reg == HI:
        add(lambda t, y: y[0] - T_FLOOR, -1, "T_low")
        add(lambda t, y: T_CEIL - y[0], -1, "T_high")
    else:
        add(lambda t, y: st_of(t, y)[1]["T"] - T_FLOOR, -1, "T_low")
        add(lambda t, y: T_CEIL - st_of(t, y)[1]["T"], -1, "T_high")
    return evs, targets


def convert(p, y, t, old, new):
    """State variable for regime `new` from the current state (computed in regime `old`); used at regime changes."""
    Q, F = pd.inputs(t, p)
    x, st = state(p, y[0], F, old)
    C = pd.load_base(F, p)
    if new == LO or new == HI:
        return st["T"]
    if new == SPR:
        return x
    return st["u"] + (C / p.A) * st["v"]           # FREE: h = u + P v at the (balanced) pressure


def recheck(p, y, t, reg):
    """Correct the regime if the state sits clearly on the wrong side of a boundary."""
    Q, F = pd.inputs(t, p)
    tolx = 1e-9
    x, st = state(p, y[0], F, reg)
    if reg == LO or reg == HI:
        fn = net_force(p, y[0], reg, F)
        tolF = 1e-9 * max(pd.load_base(F, p), 1.0)
        if reg == LO and fn > tolF:
            return SPR if (p.spring_on and p.x_lo > p.xs) else FREE
        if reg == HI and fn < -tolF:
            return SPR if (p.spring_on and p.x_hi > p.xs) else FREE
        return reg
    if x <= p.x_lo - tolx:
        return LO
    if x >= p.x_hi + tolx:
        return HI
    if reg == FREE and p.spring_on and x > p.xs + tolx:
        return SPR
    if reg == SPR and x < p.xs - tolx:
        return FREE
    return reg


# ----------------------------------------------------------------------
def start(p):
    """Initial regime and state variable -> (reg, z, jump_needed)."""
    F0 = pd.inputs(0.0, p)[1]
    st0 = initial_state(p)
    x0 = p.x0
    C = pd.load_base(F0, p)
    Fn0 = st0["P"] * p.A - C - pd.spring_force(x0, p)
    tolF = 1e-7 * max(C, 1.0)
    if x0 <= p.x_lo + 1e-9 and Fn0 <= tolF:
        return LO, st0["T"], False
    if x0 >= p.x_hi - 1e-9 and Fn0 >= -tolF:
        return HI, st0["T"], False
    if abs(Fn0) <= tolF:
        if p.spring_on and x0 > p.xs + 1e-12:
            return SPR, x0, False
        return FREE, st0["u"] + (C / p.A) * st0["v"], False
    return FREE, st0["h"], True


def load_jump(p, st1, x1, Fnew):
    """Sudden change of the external force: piston moves instantly to the new equilibrium (first law, adiabatic).

    st1 is the state before the jump. Returns dict(z, reg, x1, x2, W, dS, T2, ok).
    """
    m, A = p.m, p.A
    u1, s1 = st1["u"], st1["s"]
    C = pd.load_base(Fnew, p)
    Es1 = pd.spring_energy(x1, p)

    def work(x):
        return C * (x - x1) + pd.spring_energy(x, p) - Es1

    def u_end(x):
        return u1 - work(x) / m

    def Pbal(x):
        return (C + pd.spring_force(x, p)) / A

    xlo, xhi = p.x_lo, p.x_hi
    if p.spring_on and p.ks > 0:                       # keep the trial pressure inside the model's range
        xP = p.xs + (0.98 * W.P_MAX * A - C) / p.ks
        xhi = min(xhi, max(xP, xlo))

    def g(x):
        try:
            return W.state_Pv(Pbal(x), A * x / m)["u"] - u_end(x)
        except ValueError:                      # not a possible state: volume too small for liquid, or vapor beyond the model's T range
            P, v = Pbal(x), A * x / m
            try:
                return -1e12 if v < W.sat(W.Tsat(min(P, 0.99 * W.P_MAX)))["vf"] else 1e12
            except Exception:  # noqa: BLE001
                return -1e12

    ok = True
    glo, ghi = g(xlo), g(xhi)
    if glo >= 0:
        x2, reg, clamp = xlo, LO, True
    elif ghi <= 0:
        x2, reg, clamp = xhi, HI, True
    else:
        x2, reg, clamp = brentq(g, xlo, xhi, xtol=1e-14, rtol=1e-13), None, False
    v2 = A * x2 / m
    if clamp:
        try:
            T2 = W.T_from_uv(u_end(x2), v2)
            st2 = W.state_Tv(T2, v2)
        except Exception:  # noqa: BLE001
            T2, ok = T_FLOOR - 1.0, False
            st2 = st1
        z = T2
        if x2 != p.x_hi and x2 != p.x_lo:                 # stopped by the pressure limit, not by a stop
            reg = HI
    else:
        st2 = W.state_Pv(Pbal(x2), v2)
        T2 = st2["T"]
        if p.spring_on and x2 > p.xs + 1e-12:
            reg, z = SPR, x2
        else:
            reg, z = FREE, st2["h"]
    return dict(z=z, reg=reg, x1=x1, x2=x2, W=work(x2), dS=m * (st2["s"] - s1), T2=T2, ok=ok, st2=st2)


def validate(p):
    ok, msgs = True, []
    if not (math.isfinite(p.D) and p.D > 0 and p.Lmin > 0 and p.Lmax > p.Lmin):
        ok = False
        msgs.append("ERROR: invalid cylinder geometry.")
    if not (math.isfinite(p.m_in) and p.m_in > 0):
        ok = False
        msgs.append("ERROR: the water mass must be positive.")
    if not p.mp >= 0:
        ok = False
        msgs.append("ERROR: piston mass must not be negative (use 0 for a massless piston).")
    if not (P_LOW <= p.P0 <= W.P_MAX):
        ok = False
        msgs.append(f"ERROR: initial pressure must be between {P_LOW/1e3:.1f} kPa and {W.P_MAX/1e6:.0f} MPa for water.")
    if ok and math.isfinite(p.q0) is False and not (T_FLOOR <= p.T0 <= T_CEIL):
        ok = False
        msgs.append(f"ERROR: initial temperature must be between {T_FLOOR:.0f} K and {T_CEIL:.0f} K for water.")
    if ok and p.spring_on and not p.ks > 0:
        ok = False
        msgs.append("ERROR: spring constant must be positive.")
    if ok and not p.x_lo < p.x_hi:
        ok = False
        msgs.append("ERROR: the lower stop must be below the upper stop.")
    if ok:
        tol = 1e-9
        if p.x0 < p.x_lo - tol or p.x0 > p.x_hi + tol:
            ok = False
            msgs.append(f"ERROR: the initial volume {p.V0 * 1e3:.4f} L ({p.m_in * 1e3:.1f} g of water at this state) is "
                        f"outside the allowed stroke ({p.A * p.x_lo * 1e3:.4f}-{p.A * p.x_hi * 1e3:.3f} L). "
                        f"Use a smaller water mass or a higher pressure.")
    if ok:
        F = p.Fext
        if pd.load_base(F, p) <= 0 or pd.load_base(F, p) / p.A < P_LOW:
            ok = False
            msgs.append("ERROR: the external force leaves less than 1.5 kPa on the water: no equilibrium in the model's range.")
        elif pd.load_base(F, p) / p.A > W.P_MAX:
            ok = False
            msgs.append("ERROR: the external force would put the water above 16 MPa (outside the model range).")
    if ok:
        reg, z, jump = start(p)
        if jump:
            msgs.append("NOTE: the initial state is not in mechanical equilibrium with the load: the piston moves to "
                        "equilibrium at once (irreversible, adiabatic).")
    return ok, msgs
