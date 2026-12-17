"""Virtual Thermodynamics Laboratory - Closed-System Piston-Cylinder (Streamlit interface).

Run with:   streamlit run app.py

This file contains the user interface only. All physics lives in the `thermolab` package.

Smooth live controls
--------------------
The live laboratory is a Streamlit *fragment* that re-runs itself every ~0.1 s while a run is
active. Sliders sit inside the fragment, so moving one re-runs only the lab panel (not the whole
page) and the next frame already uses the new value. The simulation advances by the elapsed
wall-clock time (x the speed setting) on every frame.

Units
-----
The physics always runs in SI. Slider values are stored in the unit chosen under "Units" and converted
to SI when a simulation is built (see `thermolab/units.py`).
"""
import html
import math
import random
import time

import streamlit as st
import streamlit.components.v1 as components

from thermolab import assumptions as asm
from thermolab import comparison, game_bundle, howto, limits as lim, menu_audio, menu_ui, theme, tutorial, units, verify
from thermolab import energy_balance as eb
from thermolab import gas_properties as gp
from thermolab import missions as mis
from thermolab import performance as perf
from thermolab import piston_dynamics as pd
from thermolab import reports
from thermolab import targeting as tgt
from thermolab import visualization as viz
from thermolab import water as wat
from thermolab.simulator import PistonSimulator, _region

st.set_page_config(page_title="Deep Sea Explorer | Virtual Thermodynamics Laboratory", page_icon="🌊", layout="wide",
                   initial_sidebar_state="collapsed")

MISSIONS = mis.mission_list()
SPEEDS = [0.25, 0.5, 1.0, 2.0, 4.0, 8.0, 16.0]
SETUP_KEYS = ("gas", "gP", "gT", "gx", "gv", "gV", "gm", "P0", "T0", "v0", "V0", "mp", "massless", "auto", "dur", "lo_on", "lo_gap", "hi_on", "hi_gap", "spr_mode",
              "spr_k", "spr_off", "q0", "mw")
TG_KEYS = ("tg_prop", "tg_ctl", "tg_dir", "tg_P", "tg_T", "tg_V", "tg_Qnet", "tg_Wb", "tg_dU", "tg_x", "tg_rQ", "tg_rF")
KEEP = set(SETUP_KEYS) | {"plift", "F", "Q", "UA", "speed", "cmpdur"} | set(TG_KEYS)
# slider name -> physical quantity (for unit conversion)
SLIDER_Q = dict(v0="v", plift="P", P0="P", T0="T", V0="V", mp="M", F="F", Q="Pw", lo_gap="L", hi_gap="L", spr_off="L", spr_k="k", mw="m",
                tg_P="P", tg_T="T", tg_V="V", tg_Qnet="E", tg_Wb="E", tg_dU="E", tg_rQ="Pw", tg_rF="F")
SPRING_MODES = ["Off", "In contact at start", "Not in contact (gap)"]
SPRING_CODE = {"Off": None, "In contact at start": "contact", "Not in contact (gap)": "gap"}
# Initial-state parameters. Each has a "Given" tick box (g + name); un-ticked ones are calculated from the others.
GIVEN = dict(P0="gP", T0="gT", q0="gx", v0="gv", V0="gV", mw="gm")
PNAME = dict(P0="pressure P0", T0="temperature T0", q0="quality x0", v0="specific volume v0", V0="volume V0", mw="mass m")
DEFAULT_GIVEN = {"gas": dict(gP=True, gT=True, gx=False, gv=False, gV=True, gm=False),
                 "water": dict(gP=True, gT=True, gx=False, gv=False, gV=False, gm=True)}
# physical limits of the sliders (SI): positivity, the validity range of the property models and the cylinder geometry
G_P, G_T = (100.0, 100e6), (55.0, 2995.0)          # gas: continuum (>100 Pa) up to 100 MPa; constant-cp model 50-3000 K
W_P, W_T = (1.5e3, 16e6), (280.0, 1073.15)          # water: range of the IAPWS-IF97 implementation
Q_MAX = 1e6
M_PISTON_MAX = 10000.0
V0_MAX = 10.0                                      # largest initial volume [m^3]; the cylinder widens automatically if needed
START_H_MAX = 4.0                                  # the piston may start at most this high [m] (sets the automatic diameter)
FLUIDS = gp.list_gases() + ["Water"]
DP = pd.default_params()
FRAME_S = 0.15          # target time between frames while running
W_D, W_LMIN, W_LMAX = 0.05, 1e-4, 10.0
G_LMAX = 10.0      # water cylinder: bore, lowest and highest piston position [m]
CUSTOM = "Custom (your own mix)"


# ======================================================================
#  session state, units
# ======================================================================
def S():
    return st.session_state


def key(name, ctx):
    return f"{name}__{ctx}"


def init_state():
    s = S()
    for k, v in dict(page="menu", sim=None, sim_ctx=None, sim_sig=None, need_reset=True, running=False,
                     frag_running=False, t_last=0.0, mstate=None, minfo=None, last_run=None, caseA=None,
                     caseB=None, reset_error="", mission_idx=0, verify_results=None, cmp_msg="",
                     units_sel=dict(units.PRESETS[units.DEFAULT_PRESET]), u_preset=units.DEFAULT_PRESET,
                     won_for=None, mdist=[], tamb0=300.0, fu_prev=0.0, tgt=None, tgt_chk=None, tgt_msg=None, tgt_warn=None, tgt_hold=None,
                     pcfg=None, cmp_play=False, cmp_last=0.0, foff=0.0, zero_live=False, notes=dict(), gas_choice=None).items():
        s.setdefault(k, v)
    for q, u in s.units_sel.items():
        s.setdefault("u_" + q, u)


def U():
    return units.Units(S().units_sel)


def keep_widget_state():
    """Streamlit drops widget values when a widget is not drawn; re-assign them every full run."""
    s = S()
    for k in list(s.keys()):
        if k in ("mission_idx", "u_preset") or k.startswith("u_") or ("__" in k and k.split("__")[0] in KEEP):
            s[k] = s[k]


def to_si(name, ctx):
    """Slider value (stored in the chosen unit) -> SI."""
    return U().to_si(SLIDER_Q[name], S()[key(name, ctx)])


def foff():
    """Auto-balance offset: the free-play force slider shows the EXTRA force on top of this balancing load [N]."""
    return float(S().get("foff", 0.0))


def put_live(name, ctx, total_si):
    """Set a live-control slider from a total SI value (the force slider is relative to the balancing load)."""
    put_si(name, ctx, total_si - foff() if name == "F" else total_si)


def put_si(name, ctx, si):
    S()[key(name, ctx)] = float(U().f(SLIDER_Q[name], si))


def _convert_all(old, new):
    s = S()
    Uo, Un = units.Units(old), units.Units(new)
    for k in list(s.keys()):
        if "__" in k:
            nm = k.split("__")[0]
            if nm in SLIDER_Q and isinstance(s[k], (int, float)):
                q = SLIDER_Q[nm]
                s[k] = float(Un.f(q, Uo.to_si(q, s[k])))
    s.units_sel = dict(new)


def cb_units_preset():
    s = S()
    name = s.u_preset
    if name not in units.PRESETS:
        return
    new = dict(units.PRESETS[name])
    _convert_all(dict(s.units_sel), new)
    for q, u in new.items():
        s["u_" + q] = u


def cb_units_one():
    s = S()
    new = {q: s["u_" + q] for q in units.TABLE}
    _convert_all(dict(s.units_sel), new)
    match = [n for n, d in units.PRESETS.items() if d == new]
    s.u_preset = match[0] if match else CUSTOM


def units_popover(tag):
    with st.popover("⚙ Units"):
        st.selectbox("Unit system", list(units.PRESETS) + [CUSTOM], key="u_preset", on_change=cb_units_preset)
        st.caption("Or choose each unit yourself:")
        cols = st.columns(2)
        for i, q in enumerate(units.TABLE):
            cols[i % 2].selectbox(units.NAMES[q], units.lab_options(q), key="u_" + q, on_change=cb_units_one)
        st.caption("The physics always runs in SI; values are converted for display. Hand-verification pages stay in SI.")


def goto(page):
    S().page = page
    S().running = False


# ======================================================================
#  defaults and parameter building (SI)
# ======================================================================
def free_defaults():
    return dict(gas="Air", P0=DP.P0, T0=DP.T0, V0=DP.V0, mp=DP.mp, massless=False, **DEFAULT_GIVEN["gas"], v0=gp.get_gas("Air").R * DP.T0 / DP.P0, plift=DP.Patm + DP.mp * DP.g / (math.pi * DP.D ** 2 / 4), auto=True, dur=60.0,
                lo_on=False, lo_gap=0.0, hi_on=False, hi_gap=0.10, spr_mode="Off", spr_k=20e3, spr_off=0.06,
                q0=0.2, mw=0.005)


def live_defaults(ctx):
    """Live-control defaults, in SI."""
    if ctx == "free":
        return dict(F=float(round(DP.Fext)), Q=0.0, UA=0.0, speed=1.0)
    m = MISSIONS[int(ctx[1:])]
    return dict(F=float(round(mis.build_params(m).Fext)), Q=0.0, UA=m["params"]["UA"], speed=1.0)


def ensure_defaults(ctx):
    s = S()
    if ctx == "free":
        for n, v in free_defaults().items():
            k = key(n, "free")
            if k not in s:
                s[k] = float(U().f(SLIDER_Q[n], v)) if n in SLIDER_Q else v
    for n, v in live_defaults(ctx).items():
        k = key(n, ctx)
        if k not in s:
            s[k] = float(U().f(SLIDER_Q[n], v)) if n in SLIDER_Q else v


def _water_xv(x, v):
    """Saturated state with quality x and specific volume v (scan the saturation line for the root)."""
    import numpy as np
    from scipy.optimize import brentq
    Ts = np.linspace(wat.T_TRIPLE + 0.05, wat.TC - 0.05, 600)
    f = [(1 - x) * wat.sat(T)["vf"] + x * wat.sat(T)["vg"] - v for T in Ts]
    for a, b, fa, fb in zip(Ts[:-1], Ts[1:], f[:-1], f[1:]):
        if fa == 0 or fa * fb < 0:
            T = brentq(lambda T: (1 - x) * wat.sat(T)["vf"] + x * wat.sat(T)["vg"] - v, a, b, xtol=1e-10)
            return wat.state_Pq(wat.psat(T), x)
    raise ValueError("no saturated state has this quality and specific volume")


def resolve_start():
    """Initial state of the free-play system (SI) from the parameters that are GIVEN (ticked).

    Returns dict(P0, T0, v0, V0, m, q0, st). Raises ValueError with a plain-language alert if the given parameters are
    not enough to define the system, or contradict each other."""
    s = S()
    water = s[key("gas", "free")] == "Water"
    given = {n: bool(s[key(f, "free")]) for n, f in GIVEN.items() if not (n == "q0" and not water)}
    val = {n: (s[key("q0", "free")] if n == "q0" else to_si(n, "free")) for n in given if given[n]}
    names = [PNAME[n] for n in given if given[n]]
    have = ", ".join(names) if names else "nothing"
    allp = "P0, T0, v0, V0 and mass" if not water else "P0, T0, x0, v0, V0 and mass"

    def short(msg):
        return (f"NOT ENOUGH INFORMATION to run: {msg} Currently given: {have}. Tick 'Given' on another parameter "
                f"(parameters: {allp}).")

    if not water:
        R = gp.get_gas(s[key("gas", "free")]).R
        P, T, v, V, m = (val.get(n) for n in ("P0", "T0", "v0", "V0", "mw"))
        for _ in range(4):                                         # P v = R T  and  V = m v
            if P is not None and v is not None and T is None:
                T = P * v / R
            if T is not None and v is not None and P is None:
                P = R * T / v
            if P is not None and T is not None and v is None:
                v = R * T / P
            if V is not None and m is not None and v is None:
                v = V / m
            if V is not None and v is not None and m is None:
                m = V / v
            if m is not None and v is not None and V is None:
                V = m * v
        if None in (P, T, v):
            raise ValueError(short("two of pressure, temperature and specific volume are needed (volume and mass together also give the "
                                   "specific volume)."))
        if None in (V, m):
            raise ValueError(short("the size of the system is missing: give the volume V0 or the mass."))
        if abs(P * v - R * T) > 1e-3 * R * T or abs(V - m * v) > 1e-3 * V:
            raise ValueError("CONFLICTING PARAMETERS: the given values do not agree with each other (P v = R T and V = m v must hold). "
                             f"Currently given: {have}. Un-tick 'Given' on one of them.")
        return dict(P0=P, T0=T, v0=v, V0=V, m=m, q0=math.nan, st=None)

    # ---- water
    P, T, x, v, V, m = (val.get(n) for n in ("P0", "T0", "q0", "v0", "V0", "mw"))
    if v is None and V is not None and m is not None:
        v = V / m
    pairs = [("q0", "P0"), ("q0", "T0"), ("q0", "v0"), ("P0", "T0"), ("P0", "v0"), ("T0", "v0")]
    know = {"P0": P, "T0": T, "q0": x, "v0": v}
    pair = next(((a, b) for a, b in pairs if know[a] is not None and know[b] is not None), None)
    if pair is None:
        raise ValueError(short("two independent properties of the water are needed (two of pressure, temperature, quality, specific "
                               "volume; volume and mass together give the specific volume)."))
    try:
        a, b = pair
        if pair == ("q0", "P0"):
            st0 = wat.state_Pq(P, x)
        elif pair == ("q0", "T0"):
            if not T < wat.TC - 0.5:
                raise ValueError("a saturated mixture needs a temperature below 373.9 C")
            st0 = wat.state_Pq(wat.psat(T), x)
        elif pair == ("q0", "v0"):
            st0 = _water_xv(x, v)
        elif pair == ("P0", "T0"):
            st0 = wat.state_PT(P, T)
        elif pair == ("P0", "v0"):
            st0 = wat.state_Pv(P, v)
        else:
            st0 = wat.state_Tv(T, v)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"No water state exists for the given values ({pair[0][0]}0 and {pair[1][0]}0 with the others given): "
                         + str(exc).split(chr(10))[0][:80] + ". Change a value or un-tick 'Given' on one of them.") from None
    mix = st0["phase"] in (wat.MIXTURE, wat.SATLIQ, wat.SATVAP)
    chk = [("P0", P, st0["P"], 1e-3), ("T0", T, st0["T"], 1e-3), ("v0", v, st0["v"], 1e-3)]
    if x is not None:
        chk.append(("q0", x, st0["q"] if mix else (0.0 if st0["phase"] != wat.SUPERHEAT else 1.0), 1e-3))
    for n, given_v, calc, tol in chk:
        if given_v is not None and abs(given_v - calc) > tol * max(abs(calc), 1e-9) + (1e-3 if n == "q0" else 0.0):
            raise ValueError(f"CONFLICTING PARAMETERS: the given {PNAME[n]} does not agree with the other given properties of the water "
                             f"(they fix {PNAME[n].split()[0]} = {calc:.5g}). Currently given: {have}. Un-tick 'Given' on one of them.")
    v0 = st0["v"]
    if m is None and V is None:
        raise ValueError(short("the size of the system is missing: give the mass or the volume V0."))
    if m is not None and V is not None:
        if abs(V - m * v0) > 1e-3 * V:
            raise ValueError("CONFLICTING PARAMETERS: volume, mass and the state of the water do not agree (V = m v). "
                             f"Currently given: {have}. Un-tick 'Given' on one of them.")
    elif m is None:
        m = V / v0
    else:
        V = m * v0
    return dict(P0=st0["P"], T0=st0["T"], v0=v0, V0=V, m=m, q0=st0["q"] if mix else math.nan, st=st0)


def free_params():
    s = S()
    ensure_defaults("free")
    k = lambda n: s[key(n, "free")]  # noqa: E731
    g = lambda n: to_si(n, "free")  # noqa: E731
    gap = lambda on, n: g(n) if k(on) else None  # noqa: E731
    r = resolve_start()
    mp = 0.0 if k("massless") else g("mp")
    if k("gas") == "Water":
        Dn = math.sqrt(4 * cyl_area(True, r["V0"]) / math.pi)
        p = pd.Params(gas_name="Water", D=Dn, Lmin=W_LMIN, Lmax=W_LMAX, P0=r["P0"], T0=r["T0"], q0=r["q0"], m_in=r["m"], mp=mp, UA=0.0,
                      Qdot=g("Q"), Fext=math.nan if k("auto") else g("F"),
                      limits=pd.Limits(Pmax=math.nan, Tmax=math.nan, Tmin=math.nan))
    else:
        P0g, T0g = r["P0"], r["T0"]
        Dn = math.sqrt(4 * cyl_area(False, r["V0"]) / math.pi)
        p = pd.Params(gas_name=k("gas"), D=Dn, P0=P0g, T0=T0g, V0=r["V0"], mp=mp, UA=0.0, Lmax=G_LMAX,
                      Qdot=g("Q"), Fext=math.nan if k("auto") else g("F"),
                      limits=pd.Limits(Pmax=max(800e3, 1.5 * P0g), Tmax=max(1000.0, 1.2 * T0g), Tmin=min(150.0, 0.8 * T0g)))
    p = pd.configure(p, lower_gap=gap("lo_on", "lo_gap"), upper_gap=gap("hi_on", "hi_gap"),
                     spring=SPRING_CODE[k("spr_mode")], ks=g("spr_k"), spring_offset=g("spr_off"))
    return pd.finalize(p)


def mission_params(ctx):
    return mis.build_params(MISSIONS[int(ctx[1:])])


def limit_time(page):
    return MISSIONS[S().mission_idx]["timeLimit"] if page == "mission" else S()[key("dur", "free")]


def signature(page, ctx):
    s = S()
    if page == "mission":
        return ("mission", ctx)
    gv = {n: s[key(f, "free")] for n, f in GIVEN.items()}
    return tuple(None if (n in GIVEN and not gv[n]) else (round(to_si(n, "free"), 9) if n in SLIDER_Q else s[key(n, "free")])
                 for n in SETUP_KEYS)


def f_range(page):
    if page == "mission":
        return tuple(float(x) for x in MISSIONS[S().mission_idx]["Frange"])
    s = S()
    water = s.get(key("gas", "free")) == "Water"
    Plo, Phi = W_P if water else G_P
    mp = 0.0 if s.get(key("massless", "free")) else float(to_si("mp", "free"))
    A = cyl_area(water)
    return ((Plo - DP.Patm) * A - mp * DP.g - foff(), (Phi - DP.Patm) * A - mp * DP.g - foff())


def q_range(page):
    if page == "mission":
        return tuple(float(x) for x in MISSIONS[S().mission_idx]["Qrange"])
    return (-Q_MAX, Q_MAX)


def do_reset(page, ctx, sig):
    s = S()
    s.reset_error = ""
    try:
        p = mission_params(ctx) if page == "mission" else free_params()
    except ValueError as exc:
        s.sim, s.running, s.need_reset, s.reset_error = None, False, False, str(exc)
        return
    ok, msgs = pd.validate_initial(p)
    s.need_reset = False
    s.won_for = None
    if not ok:
        s.sim, s.running = None, False
        s.reset_error = " ".join(msgs)
        return
    s.sim = PistonSimulator(p)
    s.sim_sig = sig
    s.tamb0, s.fu_prev = p.Tamb, p.Fext
    s.mdist = mis.disturbances(MISSIONS[s.mission_idx], random.randrange(10 ** 6)) if page == "mission" else []
    s.mstate = s.minfo = None
    s.tgt, s.tgt_msg, s.tgt_chk, s.tgt_hold, s.tgt_warn = None, None, None, None, None
    s.notes = {k: v for k, v in s.notes.items() if not k.startswith('save')}
    if page == "mission":
        s.mstate = mis.init_state()
        s.mstate, s.minfo = mis.evaluate(MISSIONS[s.mission_idx], s.sim, s.mstate, U())
    if page == "mission":                                      # missions show the actual load on the slider
        s.foff = 0.0
        lo, hi = f_range(page)
        put_si("F", ctx, min(max(p.Fext, lo), hi))
    elif s[key("auto", "free")]:                               # free play: the slider is the EXTRA force, so it starts at 0
        s.foff = float(p.Fext)
        put_si("F", ctx, 0.0)
    else:
        s.foff = 0.0
    if s.zero_live or page == "mission":
        put_si("Q", ctx, 0.0)
    s.zero_live = False


# ======================================================================
#  callbacks
# ======================================================================
def cb_start():
    s = S()
    sim = s.sim
    finished = (sim is None or sim.t >= limit_time(s.page) - 1e-9 or sim.status != "ok"
                or (s.mstate is not None and s.mstate["done"]))
    if finished:
        s.need_reset = True
    s.running = True
    s.t_last = time.time()


def cb_pause():
    S().running = False


def cb_reset():
    S().need_reset = True
    S().running = False
    S().zero_live = True


def cb_save(slot):
    s = S()
    if s.sim is None or s.sim.t <= 0:
        s.notes = dict(s.notes, **{"save" + slot: ("warn", f"Run {slot} was NOT saved: there is no run yet. Press Start first.")})
        return
    c = comparison.capture(s.sim, f"{slot}: Free-Play run (t = {s.sim.t:.1f} s)")
    s["case" + slot] = c
    s.last_run = c
    s.notes = dict(s.notes, **{"save" + slot: ("ok", f"Run {slot} SAVED: {c['label']}. Open Comparison Mode to compare.")})
    st.toast(f"Run {slot} saved", icon="✅")


def cb_cmp_run(slot):
    s = S()
    try:
        p = free_params()
    except ValueError as exc:
        s.cmp_msg = str(exc)
        return
    ok, msgs = pd.validate_initial(p)
    if not ok:
        s.cmp_msg = " ".join(msgs)
        return
    u = U()
    lab = (f"{slot}: {p.gas_name}, P0={u.s('P', p.P0, 0)}, T0={u.s('T', p.T0, 0)}, V0={u.s('V', p.V0, 2)}, "
           f"Q={u.s('Pw', p.Qdot, 0)}, F={u.s('F', p.Fext, 0)}"
           + (", lower stop" if p.stop_lo else "") + (", upper stop" if p.stop_hi else "") + (", spring" if p.spring_on else ""))
    s["case" + slot] = comparison.run_case(p, s[key("cmpdur", "cmp")], lab)
    s.cmp_msg = ""
    s.notes = dict(s.notes, **{"cmp" + slot: ("ok", f"Run {slot} PASTED from the Free-Play setup and simulated: {lab}")})


def cb_cmp_saved(slot):
    s = S()
    if s.last_run is None:
        s.cmp_msg = "No saved Free-Play run yet: run Free-Play and press Save, or let a run finish."
        return
    c = dict(s.last_run)
    c["label"] = f"{slot}: " + c["label"].split(": ", 1)[-1]
    s["case" + slot] = c
    s.cmp_msg = ""
    s.notes = dict(s.notes, **{"cmp" + slot: ("ok", f"Run {slot} PASTED from the last saved Free-Play run: {c['label']}")})


def cb_cmp_clear(slot):
    S()["case" + slot] = None
    S().notes = dict(S().notes, **{"cmp" + slot: ("info", f"Case {slot} cleared.")})


def _set_free(**si):
    """Assign Free-Play setup values given in SI (converted to the unit currently shown)."""
    s = S()
    for n, v in si.items():
        if n in SLIDER_Q:
            put_si(n, "free", v)
        else:
            s[key(n, "free")] = v


def cyl_area(water=None, V0=None):
    """Piston area of the free-play cylinder [m^2]. The standard diameter is used unless the initial volume would not fit
    (then the cylinder is made wider so that the piston starts at most START_H_MAX high)."""
    if water is None:
        water = S()[key("gas", "free")] == "Water"
    A0 = math.pi * (W_D if water else DP.D) ** 2 / 4
    if V0 is None:
        try:
            V0 = float(to_si("V0", "free"))
        except Exception:  # noqa: BLE001
            V0 = 0.0
    return max(A0, V0 / START_H_MAX)


def cb_mp_changed():
    """Piston mass changed -> lift pressure follows: P_lift = P_atm + m_p g / A."""
    put_si("plift", "free", DP.Patm + to_si("mp", "free") * DP.g / cyl_area())


def cb_plift_changed():
    """Lift pressure changed -> piston mass follows: m_p = (P_lift - P_atm) A / g (between 1 and 200 kg)."""
    m = (to_si("plift", "free") - DP.Patm) * cyl_area() / DP.g
    put_si("mp", "free", min(max(m, 0.0), M_PISTON_MAX))
    cb_mp_changed()


def cb_fluid():
    """The working fluid changed: load sensible defaults for it (applied on the next Reset)."""
    s = S()
    ensure_defaults("free")
    s.gas_choice = s[key("gas", "free")]
    water = s[key("gas", "free")] == "Water"
    base = dict(lo_on=False, hi_on=False, spr_mode="Off", auto=True, **DEFAULT_GIVEN["water" if water else "gas"])
    if water:
        _set_free(P0=500e3, T0=298.15, mw=0.005, dur=30.0, Q=0.0, **base)
    else:
        _set_free(P0=DP.P0, T0=DP.T0, V0=DP.V0, dur=60.0, Q=0.0, **base)
    cb_mp_changed()
    s.need_reset, s.running = True, False


def cb_setup(name):
    """Quick setups: fill the free-play setup with a textbook configuration (applied on the next Reset)."""
    s = S()
    ensure_defaults("free")
    water = name.startswith("w_")
    if water:
        v = dict(gas="Water", P0=500e3, T0=298.15, mw=0.005, mp=10.0, auto=True, dur=30.0, lo_on=False, hi_on=False,
                 spr_mode="Off", q0=0.2, lo_gap=0.0, hi_gap=0.5, spr_k=3e3, spr_off=0.2, **DEFAULT_GIVEN["water"])
    else:
        v = free_defaults()
        v.update(lo_on=False, hi_on=False, spr_mode="Off", mp=to_si("mp", "free"))
        v["gas"] = s[key("gas", "free")] if s[key("gas", "free")] != "Water" else "Air"     # keep the chosen gas
    v["massless"] = bool(s[key("massless", "free")])
    v.pop("plift", None)
    mp = 0.0 if v["massless"] else v["mp"]
    A = math.pi * (W_D if water else DP.D) ** 2 / 4
    Flift = lambda P: float(round((P - DP.Patm) * A - mp * DP.g))  # noqa: E731
    Q = 0.0
    if name == "stops":
        v.update(lo_on=True, lo_gap=0.0, hi_on=True, hi_gap=0.10, auto=False, F=Flift(300e3))
        Q = 0.0
    elif name == "spring_gap":
        v.update(spr_mode="Not in contact (gap)", spr_off=0.06, spr_k=20e3)
        Q = 0.0
    elif name == "spring_contact":
        v.update(spr_mode="In contact at start", spr_off=0.05, spr_k=20e3)
        Q = 0.0
    elif name == "classic":
        v.update(lo_on=True, lo_gap=0.0, hi_on=True, hi_gap=0.15, spr_mode="Not in contact (gap)", spr_off=0.06,
                 spr_k=20e3, auto=False, dur=40.0, F=Flift(300e3))
        Q = 0.0
    elif name == "w_heat":
        Q, v["dur"] = 0.0, 30.0
    elif name == "w_mix":
        v.update(P0=200e3, q0=0.2, dur=20.0, gP=True, gT=False, gx=True)
        Q = 0.0
    elif name == "w_spring":
        v.update(P0=200e3, q0=0.05, gP=True, gT=False, gx=True, spr_mode="Not in contact (gap)", spr_off=0.2, spr_k=3e3, dur=30.0)
        Q = 0.0
    elif name == "w_stops":
        v.update(lo_on=True, lo_gap=0.0, hi_on=True, hi_gap=0.5, auto=False, F=Flift(800e3), dur=30.0)
        Q = 0.0
    F = v.pop("F", None)
    _set_free(Q=Q, **v)
    s.gas_choice = s[key("gas", "free")]
    cb_mp_changed()
    if F is not None:
        put_si("F", "free", F)
    s[key("UA", "free")] = 0.0
    s.need_reset, s.running = True, False


def cb_nudge(name, ctx, delta_si, lo, hi):
    """Fine adjustment of a live control by a fixed amount (given in SI), clamped to its range."""
    cur = to_si(name, ctx)
    put_si(name, ctx, min(max(cur + delta_si, lo), hi))


def nudge_row(name, ctx, steps, lo, hi, q, disabled):
    """Row of small -/+ buttons under a live slider (precise corrections without dragging)."""
    u = U()
    cols = st.columns(len(steps))
    for i, (col, d) in enumerate(zip(cols, steps)):
        col.button(f"{'+' if d > 0 else '-'}{abs(u.f(q, d)):.4g}", key=f"nd_{name}_{ctx}_{i}", on_click=cb_nudge,
                   args=(name, ctx, d, lo, hi), disabled=disabled, use_container_width=True)


# ======================================================================
#  "run until a target is reached" (Free-Play live controls)
# ======================================================================
TG_DEFAULT = dict(tg_P=300e3, tg_T=400.0, tg_V=8e-3, tg_Qnet=1000.0, tg_Wb=100.0, tg_dU=500.0, tg_rQ=5.0, tg_rF=50.0)


def ensure_target_defaults():
    s = S()
    s.setdefault(key("tg_prop", "free"), "T")
    s.setdefault(key("tg_ctl", "free"), tgt.CONTROLS[1])
    s.setdefault(key("tg_x", "free"), 1.0)
    for n, v in TG_DEFAULT.items():
        s.setdefault(key(n, "free"), float(U().f(SLIDER_Q[n], v)))


def target_cfg():
    """The target request from the widgets, in SI (None if no simulation exists)."""
    s = S()
    sim = s.sim
    if sim is None:
        return None
    prop = s[key("tg_prop", "free")]
    ctl = tgt.CTL_CODE[s[key("tg_ctl", "free")]]
    auto = ctl == "AUTO"
    if auto:
        ctl = None
    tval = s[key("tg_x", "free")] if prop == "x" else to_si("tg_" + prop, "free")
    cfg = dict(prop=prop, target=float(tval), ctl=ctl, t_arm=float(sim.t), rate=0.0, moved=False, auto=auto,
               direction=(1 if s.get(key("tg_dir", "free"), "Heating") == "Heating" else -1))
    if ctl == "Q":
        cfg.update(rate=float(to_si("tg_rQ", "free")), Q0=float(sim.p.Qdot), qlo=q_range("free")[0], qhi=q_range("free")[1])
    elif ctl == "F":
        cfg.update(rate=float(to_si("tg_rF", "free")), F0=float(sim.p.Fext), flo=f_range("free")[0], fhi=f_range("free")[1])
    return cfg


def target_sig(cfg):
    s = S()
    return (id(s.sim), round(s.sim.t, 6), cfg["prop"], round(cfg["target"], 9), cfg["ctl"], round(cfg["rate"], 9), cfg.get("auto"), cfg.get("direction"),
            round(s.sim.p.Qdot, 6), round(float(s.sim.p.Fext), 3), round(float(s[key("dur", "free")]), 3),
            round(to_si("Q", "free"), 6), round(to_si("F", "free") + foff(), 3))


def cb_tg_check():
    s = S()
    cfg = target_cfg()
    if cfg is None:
        return
    if cfg["ctl"] is not None and cfg["rate"] == 0.0:
        s.tgt_chk = dict(sig=target_sig(cfg), res=dict(ok=False, text="The rate of change must not be zero when a control is being changed."))
        return
    if cfg.get("auto"):
        res = tgt.check_auto(s.sim, cfg, float(s[key("dur", "free")]), to_si("F", "free") + foff(), s[key("UA", "free")],
                             cfg["direction"], Q_MAX)
    else:
        res = tgt.check(s.sim, cfg, float(s[key("dur", "free")]), to_si("Q", "free"), to_si("F", "free") + foff(), s[key("UA", "free")])
    s.tgt_chk = dict(sig=target_sig(cfg), res=res)


def _fix_lines(fix, prop):
    """Plain-language 'what to do' lines for a verified fix."""
    u = U()
    ctl_name = {"Q": "heater power", "F": "external force"}
    ctl_unit = {"Q": lambda v: f"{u.f('Pw', v):.6g} {u.lab('Pw')}/s", "F": lambda v: f"{u.f('F', v):.6g} {u.lab('F')}/s"}
    why = fix["why"]
    out = []
    if why == "target":
        out.append(f"Use a target of {_tg_fmt(prop, fix['target'])} (inside the limits and reachable), or change the heater/load instead.")
    elif why in ("slower", "faster", "ramp"):
        verb = {"slower": "Lower", "faster": "Raise", "ramp": "Choose 'Change the " + ctl_name[fix["ctl"]] + " at a steady rate' and set"}[why]
        out.append(f"{verb} the {ctl_name[fix['ctl']]} change to {ctl_unit[fix['ctl']](fix['rate'])}.")
    elif why == "heater":
        out.append(f"Lower the heater power to {u.s('Pw', fix['Q'], 4)} (live control).")
    elif why == "longer":
        out.append(f"Lengthen the run to at least {fix['dur']:.0f} s (Run length in SETUP).")
    return out


def cb_tg_apply():
    """Put the verified recommended values into the widgets and check again."""
    s = S()
    chk = s.tgt_chk
    fix = chk["res"].get("fix") if chk else None
    cfg = target_cfg()
    if not fix or cfg is None:
        return
    prop = cfg["prop"]
    if fix["why"] == "target":
        if prop == "x":
            s[key("tg_x", "free")] = float(fix["target"])
        else:
            put_si("tg_" + prop, "free", fix["target"])
    if fix["ctl"]:
        s[key("tg_ctl", "free")] = tgt.CONTROLS[1 if fix["ctl"] == "Q" else 2]
        put_si("tg_rQ" if fix["ctl"] == "Q" else "tg_rF", "free", fix["rate"])
    if fix["why"] == "heater":
        put_si("Q", "free", fix["Q"])
    if fix["why"] == "longer":
        s[key("dur", "free")] = float(math.ceil(fix["dur"]))
    cb_tg_run()


def cb_tg_arm(force=False):
    s = S()
    cfg = target_cfg()
    chk = s.tgt_chk
    if cfg is None or chk is None or chk["sig"] != target_sig(cfg) or not (chk["res"]["ok"] or force):
        return
    sim = s.sim
    if sim.t >= float(s[key("dur", "free")]) - 1e-9 or sim.status != "ok":
        s.tgt_msg = ("err", "The run is over; press Reset first, then press Run until target again.")
        return
    if cfg.get("auto"):
        Qa = float(chk["res"].get("Q_auto") or cfg["direction"] * 1000.0)
        Qa = min(max(Qa, q_range("free")[0]), q_range("free")[1])
        put_si("Q", "free", Qa)
        sim.set_live(Qa, float(sim.p.Fext), s[key("UA", "free")])
    tgt.install_ramp(sim, cfg)
    s.tgt, s.tgt_msg = cfg, None
    s.running, s.t_last = True, time.time()


def cb_tg_run():
    """One button: check the target (silently), start if it is physically possible, otherwise show why not."""
    s = S()
    s.tgt_warn = None
    cb_tg_check()
    chk = s.tgt_chk
    if chk is None:
        return
    res = chk["res"]
    if not res["ok"]:
        if res.get("reason") in ("state", "time"):
            return                                   # nothing can run at all: the notice says why
        s.tgt_warn = ("The checks say this target is NOT physically possible with these settings, but the run was started anyway "
                      "and will stop at a limit, at the end of the run length, or if the target happens to be reached.  Why: " + res["text"])
    cb_tg_arm(force=True)


def cb_tg_cancel():
    s = S()
    if s.tgt is not None and s.sim is not None:
        tgt.remove_ramp(s.sim, s.tgt)
        s.tgt_hold = s.tgt["ctl"]
        s.fu_prev = float(s.sim.p.Fext)
    s.tgt = None
    s.running = False
    s.tgt_msg = ("info", "Target cancelled; the controls stay at their present values.")


def target_panel(ctx):
    """Free-Play: change a control at a steady rate until a property reaches a value you choose."""
    s, u = S(), U()
    ensure_target_defaults()
    sim = s.sim
    water = s[key("gas", "free")] == "Water"
    opts = [k for k in tgt.PROPS if k != "x" or water]
    with st.expander("RUN UNTIL A TARGET IS REACHED", expanded=False):
        st.caption("Pick a property and a value. The lab runs (changing the heater or the load at a steady rate, if you choose) "
                   "and stops exactly when the value is reached. Before it starts, the program checks that the target is inside "
                   "the operating limits and the model range, that it is reachable, and that the answer is numerically accurate.")
        busy = s.tgt is not None
        st.selectbox("Property to reach", opts, key=key("tg_prop", "free"), format_func=lambda k: tgt.PROPS[k][0], disabled=busy)
        prop = s[key("tg_prop", "free")]
        if prop == "x":
            st.number_input("Target vapor quality (0 to 1)", min_value=0.0, max_value=1.0, step=0.01, key=key("tg_x", "free"), disabled=busy)
        else:
            q = SLIDER_Q["tg_" + prop]
            st.number_input(f"Target value [{u.lab(q)}]", step=None, format="%.6g", key=key("tg_" + prop, "free"), disabled=busy)
        st.selectbox("How to get there", tgt.CONTROLS, key=key("tg_ctl", "free"), disabled=busy)
        ctl = s[key("tg_ctl", "free")]
        if tgt.CTL_CODE[ctl] == "AUTO":
            st.radio("Direction", ["Heating", "Cooling"], key=key("tg_dir", "free"), horizontal=True, disabled=busy)
            st.caption("Use this when the problem only says e.g. 'heating until P = 1.2 MPa' or 'cooling until V = 2 L'. "
                       "The heater power does not matter for the end state (no heat loss), so the program picks a steady power "
                       "that reaches the target in a reasonable time, and checks it. Phase changes on the way are fine.")
        elif tgt.CTL_CODE[ctl] == "Q":
            st.number_input(f"Heater change per second [{u.lab('Pw')}/s]  (negative = cooling)", step=None, format="%.6g",
                            key=key("tg_rQ", "free"), disabled=busy)
        elif tgt.CTL_CODE[ctl] == "F":
            st.number_input(f"Load change per second [{u.lab('F')}/s]", step=None, format="%.6g", key=key("tg_rF", "free"), disabled=busy)
            if water:
                st.caption("For water the load is raised in small steps (every 0.05 s) instead of continuously.")
        b1, b3 = st.columns(2)
        b1.button("Run until target", on_click=cb_tg_run, key="tg_run", use_container_width=True, disabled=busy or sim is None, type="primary")
        cfg = target_cfg()
        chk = s.tgt_chk
        fresh = bool(cfg and chk and chk["sig"] == target_sig(cfg))
        b3.button("Cancel", on_click=cb_tg_cancel, key="tg_cancel", use_container_width=True, disabled=not busy)
        if busy and s.tgt_warn:
            st.warning(s.tgt_warn)
        if busy:
            st.info(f"Armed: {tgt.PROPS[s.tgt['prop']][0]} -> {_tg_fmt(s.tgt['prop'], s.tgt['target'])}")
        elif chk is not None and fresh:
            (st.success if chk["res"]["ok"] else st.error)(chk["res"]["text"])
            if not chk["res"]["ok"]:
                fix = chk["res"].get("fix")
                if fix:
                    st.markdown("**What to do (this was tested and works):**")
                    st.markdown("\n\n".join(f"- {t}" for t in _fix_lines(fix, s[key("tg_prop", "free")])))
                    st.button("Apply the recommended values and run", on_click=cb_tg_apply, key="tg_apply",
                              use_container_width=True)
                elif chk["res"].get("reason") in ("violation", "notreached", "accuracy"):
                    st.markdown("**What to do:** I could not find a simple change that works. Try a target closer to the present value, "
                                "a smaller heater or load, or more fluid (a larger volume or mass), then check again.")
                elif chk["res"].get("reason") == "time":
                    st.markdown("**What to do:** press Reset, or increase the Run length in SETUP.")
        elif chk is not None:
            st.caption("Settings changed since the last attempt; press Run until target again.")
        else:
            st.caption("Press Run until target. If the target is not physically possible, a notice explains why and what to change.")


def _tg_fmt(prop, v):
    u = U()
    if prop == "x":
        return f"{v:.3f}"
    return u.s(SLIDER_Q["tg_" + prop], v, 4)


def cb_preset(k):
    s = S()
    dur = max(s[key("cmpdur", "cmp")], 30.0)
    s.caseA, s.caseB = {1: comparison.preset_heating, 2: comparison.preset_load, 3: comparison.preset_spring,
                        4: comparison.preset_stops}[k](dur)
    s.cmp_msg = ""
    s.notes = dict(s.notes, cmpA=("ok", f"Run A PASTED from preset {k}: {s.caseA['label']}"), cmpB=("ok", f"Run B PASTED from preset {k}: {s.caseB['label']}"))


# ======================================================================
#  small UI helpers
# ======================================================================
def show_image(data, width=None):
    try:
        if width:
            st.image(data, width=width)
        else:
            st.image(data, use_container_width=True)
    except TypeError:                                   # older Streamlit
        st.image(data, width=width) if width else st.image(data, use_column_width=True)


def header(title, tag, tutorial_button=False):
    c1, c2, c3, c4 = st.columns([1.1, 5, 1.2, 1.3])
    with c1:
        back = "menu" if S().page == "tutorial" else "extras"
        st.button("← Main Menu" if back == "menu" else "← Extras", on_click=goto, args=(back,), key="back_" + S().page, use_container_width=True)
    with c2:
        st.markdown(f"<div class='pagebar'><span class='ttl'>{title}</span><span class='tag'>{tag}</span></div>",
                    unsafe_allow_html=True)
    with c3:
        if tutorial_button:
            if st.button("📘 Tutorial", key="tut_" + S().page, use_container_width=True):
                show_tutorial()
    with c4:
        units_popover("hdr")


def equation(title, latex, note=None):
    st.markdown(f"**{title}**")
    st.latex(latex)
    if note:
        st.caption(note)


def num_format(step, extra=0):
    """printf format that shows every digit the slider step can produce (0.0070 m^3, not 0.01)."""
    step = abs(float(step))
    if step <= 0 or not math.isfinite(step):
        return "%g"
    d = max(0, min(8, int(math.ceil(-math.log10(step) - 1e-9))))
    if step < 1 and abs(step * 10 ** d - round(step * 10 ** d)) > 1e-6:      # steps such as 0.25
        d += 1
    d = min(10, d + extra)
    return f"%.{d}f"


def _sync_box(k, hook=None):
    S()[k + "_n"] = S()[k]
    if hook:
        hook()


def _sync_slider(k, hook=None):
    v = S()[k + "_n"]
    if v is not None:
        S()[k] = float(v)
    if hook:
        hook()


def dual_slider(label, k, a, b, stp, fmt, disabled=False, fmt_box=None, hook=None, given_key=None):
    """A slider with a box beside it where an exact value can be typed; the two stay in step.
    With given_key, a 'Given' tick box sits beside it: un-ticked = greyed out and calculated from the other parameters."""
    s = S()
    if k in s and isinstance(s[k], (int, float)):
        s[k + "_n"] = float(s[k])
    if given_key:
        disabled = disabled or not s[given_key]
        c1, c2, c3 = st.columns([3.0, 1.45, 0.95])
        with c3:
            st.checkbox("Given", key=given_key, help="Tick = you give this value. Untick = grey it out; it is then calculated "
                                                     "from the other given parameters.")
    else:
        c1, c2 = st.columns([3.2, 1.5])
    with c1:
        v = st.slider(label, min_value=float(a), max_value=float(b), step=float(stp), key=k, disabled=disabled,
                      format=fmt, on_change=_sync_box, args=(k, hook))
    with c2:
        st.number_input("Type a value", min_value=float(a), max_value=float(b), step=float(stp), key=k + "_n",
                        format=fmt_box or fmt, disabled=disabled, on_change=_sync_slider, args=(k, hook))
    return v


def slider(label, name, ctx, lo, hi, step=None, disabled=False, hook=None, given_key=None):
    """Slider (plus typing box) whose SI range [lo, hi] is shown in the chosen unit."""
    u = U()
    q = SLIDER_Q[name]
    a, b, stp = u.slider_args(q, lo, hi, step, exact=(ctx == "free"))
    if b - a < stp:                                     # a range that collapsed after rounding to the step
        b = a + stp
    k = key(name, ctx)
    if k in S() and isinstance(S()[k], (int, float)) and not (a <= S()[k] <= b):
        S()[k] = float(min(max(S()[k], a), b))
    return dual_slider(f"{label} [{u.lab(q)}]", k, a, b, stp, num_format(stp), disabled, num_format(stp, 2), hook, given_key)


# ======================================================================
#  tutorial (pop-up in the lab, also available from the main menu)
# ======================================================================
def tutorial_body():
    t1, t2, t3, t4 = st.tabs(["What each control does", "What the read-out variables mean", "Water and phases", "Key symbols"])
    with t1:
        st.write("For each control: what it is, what happens if you **increase** it, and the physics behind it. "
                 "Decreasing a control does the opposite.")
        for name, what, effect, why in tutorial.CONTROLS:
            with st.expander(name):
                st.markdown(f"**What it is.** {what}")
                st.markdown(f"**If you increase it.** {effect}")
                st.markdown(f"**Why (theory).** {why}")
    with t2:
        st.write("These are the lines of the property read-out under the animation (numbers are shown in the units you chose).")
        st.markdown("| Variable | Meaning |\n|---|---|\n" + "\n".join(f"| {v} | {d} |" for v, d in tutorial.READOUT))
    with t3:
        st.markdown("\n".join(f"- **{n}.** {d}" for n, d in tutorial.WATER))
        st.caption(tutorial.WATER_NOTE)
    with t4:
        st.markdown("| Symbol | Meaning |\n|---|---|\n" + "\n".join(f"| {a} | {b} |" for a, b in tutorial.SYMBOLS))


if hasattr(st, "dialog"):
    @st.dialog("Tutorial: what every control and variable means", width="large")
    def show_tutorial():
        tutorial_body()
else:                                                   # very old Streamlit: show it inline
    def show_tutorial():
        tutorial_body()


def page_keybinds():
    st.button("← Menu", on_click=goto, args=("menu",), key="kb_back")
    st.markdown("<div class='xhead'>KEYBINDS</div>", unsafe_allow_html=True)
    rows = "".join(f"<tr><td class='kbk'>{html.escape(k)}</td><td>{html.escape(v)}</td></tr>" for k, v in howto.KEYBINDS)
    st.markdown("<style>table.kb{border-collapse:collapse;max-width:980px}table.kb td{padding:9px 16px;border-bottom:1px solid #3a2a1a;font-size:16px;vertical-align:top}"
                "table.kb td.kbk{color:#c8742a;font-weight:700;white-space:nowrap;letter-spacing:.05em}</style>"
                f"<table class='kb'>{rows}</table>", unsafe_allow_html=True)
    st.markdown("<div class='xdesc' style='margin-top:14px'>The same list is available inside the game with the <b>?</b> button (top right). Keys cannot be re-assigned.</div>",
                unsafe_allow_html=True)


def page_tutorial():
    header("TUTORIAL", "a guided tour inside the submarine")
    st.markdown("<div class='hintbar'>Click the picture once to start. You are in the real submarine on a calm practice dive: follow the box at the bottom, "
                "try each control, and press NEXT. Nothing can hurt you. Use the &#x26F6; button inside for full screen.</div>", unsafe_allow_html=True)
    components.html(game_bundle.build_html("tour"), height=int(S().get("game_h", 780)), scrolling=False)
    st.markdown("#### Written manual")
    st.caption("Prefer reading? Everything the tour shows, plus the physics behind it, is below.")
    t1, t2, t3, t4 = st.tabs(["How to play", "The seven components", "Physics in the game", "Piston-cylinder reference"])
    with t1:
        st.markdown(howto.GOAL)
        st.markdown("### In the control room")
        st.markdown("| Control | What to do |\n|---|---|\n" + "\n".join(f"| **{a}** | {b} |" for a, b in howto.CONTROL_ROOM))
        st.markdown("### The minigames (each one is introduced by a tutorial card in the game)")
        for name, txt in howto.MINIGAMES:
            with st.expander(name, expanded=name.startswith(("Oxygen", "Buoyancy"))):
                st.write(txt)
        st.markdown("### How a voyage ends badly")
        st.markdown("\n".join(f"* **{a}.** {b}" for a, b in howto.FAILS))
    with t2:
        st.write("Click a lettered dot on the submersible in the Marine Facility to open a component. Each has **three install slots**, several upgrades, "
                 "an *engineering theory* page, a *live simulation* and a note on how it helps you survive. Upgrades are incremental and can be sold back for 60 %.")
        st.markdown("| Component | What the upgrades change | Engineering topic |\n|---|---|---|\n" + "\n".join(f"| **{a}** | {b} | {c} |" for a, b, c in howto.COMPONENTS))
    with t3:
        st.markdown(howto.PHYSICS_INTRO)
        for title, ltx, note in howto.PHYSICS:
            st.markdown(f"**{title}**")
            st.latex(ltx)
            st.caption(note)
    with t4:
        st.write("The original laboratory (now **Extras > Piston Lab**) uses the same model. Its controls and read-outs are explained here.")
        tutorial_body()


# ======================================================================
#  main menu
# ======================================================================
def start_game(mode):
    S().game_mode = mode
    goto("game")


def page_menu():
    st.markdown(menu_ui.logo(), unsafe_allow_html=True)
    left, _ = st.columns([1.15, 1.6])
    with left:
        st.button("New game", on_click=start_game, args=("new",), key="m_new")
        st.button("Continue", on_click=start_game, args=("continue",), key="m_cont")
        st.button("Free play", on_click=start_game, args=("free",), key="m_free")
        st.button("Extras", on_click=goto, args=("extras",), key="m_extras")
    st.markdown("<div style='height:12vh'></div>", unsafe_allow_html=True)
    b1, _, b2 = st.columns([1.2, 6, 1.4])
    with b1:
        st.markdown("<div class='small-btn'>", unsafe_allow_html=True)
        st.button("📖 Tutorial", on_click=goto, args=("tutorial",), key="m_tut")
        st.button("⌨ Keybinds", on_click=goto, args=("keybinds",), key="m_keys")
        st.markdown("</div>", unsafe_allow_html=True)
    with b2:
        st.markdown("<div class='small-btn'>", unsafe_allow_html=True)
        st.button("⚙ Settings", on_click=goto, args=("settings",), key="m_set")
        st.markdown("</div>", unsafe_allow_html=True)


EXTRAS = [
    ("Comparison mode", "compare", "Run two operating strategies side by side: tables, overlaid plots and preset demonstrations."),
    ("Assumptions & equations", "assumptions", "Every modelling assumption and governing equation behind the simulation."),
    ("Hand verification", "verification", "Re-derive results with textbook equations and compare them with the simulation. Export a PDF."),
    ("Piston lab (sandbox)", "free", "The original laboratory: operate heater, cooler and load on a gas or water and watch P, T, V and the phase respond."),
]


def page_extras():
    st.button("← Menu", on_click=goto, args=("menu",), key="x_back")
    st.markdown("<div class='xhead'>EXTRAS</div>", unsafe_allow_html=True)
    left, _ = st.columns([1.5, 1.2])
    with left:
        for title, page, desc in EXTRAS:
            st.button(title, on_click=goto, args=(page,), key="x_" + page)
            st.markdown(f"<div class='xdesc'>{desc}</div>", unsafe_allow_html=True)
        st.button("Debug mode (jump to any voyage)", on_click=start_game, args=("debug",), key="x_debug")
        st.markdown("<div class='xdesc'>Every voyage unlocked and unlimited money, so you can buy any upgrade and test any dive, including the final one. It has its own save and never touches your real game.</div>", unsafe_allow_html=True)


def page_game():
    mode = S().get("game_mode", "new")
    c1, c2 = st.columns([1.2, 6])
    with c1:
        st.markdown("<div class='small-btn'>", unsafe_allow_html=True)
        st.button("← Menu", on_click=goto, args=("menu",), key="g_back")
        st.markdown("</div>", unsafe_allow_html=True)
    with c2:
        label = {"new": "NEW GAME", "continue": "CONTINUE", "free": "FREE PLAY", "debug": "DEBUG MODE"}[mode]
        st.markdown(f"<div class='hintbar' style='padding-top:14px'>{label} &nbsp;|&nbsp; click the picture once to start the sound "
                    f"&nbsp;|&nbsp; use the &#x26F6; button inside the game for full screen</div>", unsafe_allow_html=True)
    components.html(game_bundle.build_html(mode), height=int(S().get("game_h", 780)), scrolling=False)


def page_settings():
    st.button("← Menu", on_click=goto, args=("menu",), key="s_back")
    st.markdown("<div class='xhead'>SETTINGS</div>", unsafe_allow_html=True)
    st.slider("Game window height (pixels)", 520, 1000, int(S().get("game_h", 780)), 10, key="game_h")
    st.caption("The game always keeps a 16:9 picture and fits it inside this window. For the biggest picture use the full-screen button inside the game.")
    st.markdown("**Saved game**")
    if st.button("Erase saved game", key="s_erase"):
        components.html("<script>try{['dse_voyage_save_v3','dse_free_save_v3','dse_voyage_save_v2','dse_free_save_v2'].forEach(function(k){localStorage.removeItem(k);});}catch(e){}</script>", height=0)
        st.success("Saved voyage and Free Play progress erased from this browser.")
    st.caption("Progress is stored in your browser only (nothing is sent anywhere).")


# ======================================================================
#  live laboratory (free play and missions)
# ======================================================================
def page_lab(page):
    mission_mode = page == "mission"
    header("MISSION MODE" if mission_mode else "PISTON LAB (SANDBOX)",
           "engineering objectives with scoring" if mission_mode else "experiment without restrictions",
           tutorial_button=True)
    S().frag_running = S().running
    run_every = FRAME_S if S().running else None
    st.fragment(run_every=run_every)(lab_body)(page)



def _fc_lines(fc, u):
    """Plain-language forecast lines from a trial run."""
    run = fc["run_len"]
    lines = []
    if fc["status"] == "ok":
        lines.append(f"A {run:.0f} s run at the present heater power and load stays inside the model: "
                     f"P {u.s('P', fc['Pmin'], 1)} to {u.s('P', fc['Pmax'], 1)}, T {u.s('T', fc['Tmin'], 1)} to {u.s('T', fc['Tmax'], 1)}, "
                     f"V {u.s('V', fc['Vmin'], 3)} to {u.s('V', fc['Vmax'], 3)}.")
    else:
        why = {"invalid_high": "the temperature passes the upper limit of the model",
               "invalid_low": "the temperature falls below the lower limit of the model"}.get(fc["status"], "the solution becomes invalid")
        lines.append(f"At the present heater power and load the run STOPS as invalid at t = {fc['t_end']:.1f} s, because {why}.")
    names = {"P_high": "pressure above the operating limit", "T_high": "temperature above the operating limit",
             "T_low": "temperature below the operating limit"}
    if fc.get("zdev") is not None and fc["zdev"] >= 0.01:
        lines.append(f"Ideal-gas accuracy: during this run the gas departs from ideal behaviour by up to {fc['zdev'] * 100:.1f}% "
                     "(compressibility factor), so treat the numbers as approximate.")
    if fc.get("cond") is not None and fc["cond"] > 1.0:
        lines.append(f"Condensation: during this run the ammonia pressure reaches {fc['cond']:.2f} times its saturation pressure, so real "
                     "ammonia would condense and the ideal-gas results are not valid.")
    for t, k in sorted(fc["warn"]):
        lines.append(f"Operating-limit warning at t = {t:.1f} s: {names[k]}.")
    for t, txt in fc["events"](u)[:8]:
        lines.append(f"t = {t:.1f} s: {txt}")
    return lines


def limits_panel(pc):
    """Free-Play: what this setup allows, shown BEFORE the run starts."""
    s, u = S(), U()
    water = pd.is_water(pc)
    try:
        ssig = lim.static_signature(pc)
        if s.get("lim_ssig") != ssig:
            s.lim_static, s.lim_ssig = lim.static_envelope(pc), ssig
        e = dict(s.lim_static, **lim.live_envelope(pc))
    except Exception as exc:  # noqa: BLE001
        st.caption(f"Limits preview unavailable: {exc}")
        return
    with st.expander("LIMITS OF THIS SETUP (before you start)", expanded=True):
        lo_src = "lower stop" if e["stop_lo"] else "bottom of the cylinder"
        hi_src = "upper stop" if e["stop_hi"] else "top of the cylinder"
        rows = []
        if water:
            rows.append(f"**Water in the cylinder:** {u.s('m', e['m'], 4)}; starts at V0 = {u.s('V', pc.V0, 4)}.")
        else:
            zz = e["Z0"]
            rows.append(f"**{pc.gas_name} in the cylinder:** {u.s('m', e['m'], 4)}; starts at V0 = {u.s('V', pc.V0, 4)} "
                        f"(P0 = {u.s('P', pc.P0, 1)}, T0 = {u.s('T', pc.T0, 1)}). Ideal-gas check: Z = {zz:.4f}"
                        + (" (the ideal-gas law is accurate here)." if abs(zz - 1) < 0.01 else
                           f" - the ideal-gas model is off by about {abs(zz - 1) * 100:.1f}% at the start; results are less exact."))
        rows.append(f"**Lift pressure** (pressure at which the piston alone lifts off): "
                    + (f"{u.s('P', pc.Patm, 2)}, the atmospheric pressure (massless piston)." if pc.mp == 0
                       else f"{u.s('P', pc.Patm + pc.mp * pc.g / pc.A, 2)} = P_atm + m_p g / A."))
        if not water and e.get("cond0") is not None:
            rows.append(f"**Condensation check (ammonia):** the saturation pressure at {u.s('T', pc.T0, 1)} is {u.s('P', e['Psat0'], 1)}. "
                        + ("The start is a vapor (P0 below it), but if the pressure rises above P_sat(T) at any time the ammonia would "
                           "condense and the ideal-gas model stops being valid." if e["cond0"] < 1 else
                           "P0 is ABOVE it, so real ammonia would be partly liquid: the ideal-gas results do not apply to this start."))
        rows.append(f"**Volume:** {u.s('V', e['Vlo'], 4)} ({lo_src}) to {u.s('V', e['Vhi'], 3)} ({hi_src}).")
        rows.append(f"**Temperature the model allows:** {u.s('T', e['Tlo'], 0)} to {u.s('T', e['Thi'], 0)}. "
                    "Outside this range the physics no longer applies and the run stops as invalid.")
        if water:
            rows.append(f"**Pressure the model allows:** {u.s('P', e['Plo'], 1)} to {u.s('P', e['Phi'], 0)}.")
        else:
            pw = lim.p_within(pc.gas_name, pc.T0)
            rows.append("**Pressure the model allows:** any positive pressure (ideal gas); "
                        + (f"at the starting temperature the ideal-gas law stays within 5% of a real gas up to about {u.s('P', pw, 0)}."
                           if pw else "the ideal-gas law is accurate over the whole range."))
        L = e["limits"]
        if math.isfinite(L.Pmax):
            rows.append(f"**Operating warnings:** pressure above {u.s('P', L.Pmax, 0)}, temperature outside "
                        f"{u.s('T', L.Tmin, 0)} to {u.s('T', L.Tmax, 0)}.")
        rows.append(f"**Pressure at the present load:** a free piston settles at {u.s('P', e['Pext'], 1)}"
                    + (f"; against the fully extended spring it can rise to {u.s('P', e['Pspring_hi'], 1)}" if e["Pspring_hi"] else "") + ".")
        fhi = "no practical upper limit" if not math.isfinite(e["Fhi"]) else u.s("F", e["Fhi"], 0)
        rows.append(f"**Load you can apply:** from {u.s('F', e['Flo'], 0)} (below it no equilibrium exists) to {fhi} "
                    "(above it a sudden load change would squeeze the fluid out of the model's range)."
                    + (f" The load that holds the pressure exactly at the warning limit is {u.s('F', e['Fwarn'], 0)}." if "Fwarn" in e else ""))
        st.markdown("\n\n".join(f"- {r}" for r in rows))
        # forecast: automatic for gases (fast), on request for water (about 2 s)
        fsig = lim.forecast_signature(pc, s[key("dur", "free")])
        have = s.get("lim_fsig") == fsig
        if not have and not water and not s.running:
            s.lim_fc, s.lim_fsig, have = lim.forecast(pc, s[key("dur", "free")]), fsig, True
        if water and not have:
            if st.button("Preview what happens at these settings", key="lim_fc_btn", use_container_width=True):
                s.lim_fc, s.lim_fsig, have = lim.forecast(pc, s[key("dur", "free")]), fsig, True
        if have and s.get("lim_fc") is not None:
            st.markdown("**Forecast at the present heater power and load** (changes if you move the controls):")
            st.markdown("\n\n".join(f"- {r}" for r in _fc_lines(s.lim_fc, u)))
        elif not have and s.get("lim_fc") is not None:
            st.caption("The forecast shown earlier is out of date; settings changed.")


def setup_panel(pcfg):
    """Free-play SETUP and STOPS AND SPRING panels."""
    s, u = S(), U()
    water = s[key("gas", "free")] == "Water"
    with st.expander("SETUP (applied on Reset)", expanded=True):
        st.selectbox("Working fluid", FLUIDS, key=key("gas", "free"), on_change=cb_fluid)
        A_ = cyl_area(water)
        try:                                            # calculated (un-ticked) values are shown greyed out on their own sliders
            r, rerr = resolve_start(), None
        except ValueError as exc:
            r, rerr = None, str(exc)
        if r:
            for n, rk in (("P0", "P0"), ("T0", "T0"), ("v0", "v0"), ("V0", "V0"), ("mw", "m")):
                if not s[key(GIVEN[n], "free")]:
                    put_si(n, "free", r[rk])
            if water and not s[key("gx", "free")]:
                s[key("q0", "free")] = float(r["q0"]) if math.isfinite(r["q0"]) else (0.0 if r["st"]["phase"] != wat.SUPERHEAT else 1.0)
        gk = lambda n: key(GIVEN[n], "free")  # noqa: E731
        st.caption("Tick **Given** on the parameters you want to specify; untick a parameter to grey it out and have it calculated. "
                   "Enough independent parameters must stay given, otherwise you get an alert.")
        slider("Initial pressure P0", "P0", "free", *(W_P if water else G_P), 5e3, given_key=gk("P0"))
        slider("Initial temperature T0", "T0", "free", *(W_T if water else G_T), 5.0, given_key=gk("T0"))
        if water:
            dual_slider("Initial quality x0 (vapor mass fraction)", key("q0", "free"), 0.0, 1.0, 0.01, "%.2f", False, "%.4f",
                        given_key=gk("q0"))
            slider("Initial specific volume v0", "v0", "free", 0.00095, 150.0, 0.001, given_key=gk("v0"))
            slider("Initial volume V0", "V0", "free", math.pi * W_D ** 2 / 4 * W_LMIN, V0_MAX, 1e-4, given_key=gk("V0"))
            slider("Mass of water", "mw", "free", 1e-5, 20.0, 0.0005, given_key=gk("mw"))
        else:
            Rg = gp.get_gas(s[key("gas", "free")]).R
            slider("Initial specific volume v0", "v0", "free", Rg * G_T[0] / G_P[1], Rg * G_T[1] / G_P[0], 0.001, given_key=gk("v0"))
            slider("Initial volume V0", "V0", "free", math.pi * DP.D ** 2 / 4 * 0.02, V0_MAX, 0.1e-3, given_key=gk("V0"))
            slider("Mass of gas", "mw", "free", 1e-7, 1000.0, 0.0005, given_key=gk("mw"))
        if r:
            if water:
                st.caption(f"Start: {wat.PHASE_NAMES[r['st']['phase']]}; P0 = {u.s('P', r['P0'], 2)}, T0 = {u.s('T', r['T0'], 2)}, "
                           f"x0 = {r['st']['q']:.4f}, v0 = {u.s('v', r['v0'], 5)}, V0 = {u.s('V', r['V0'], 4)}, m = {u.s('m', r['m'], 4)}")
            else:
                st.caption(f"Start: P0 = {u.s('P', r['P0'], 2)}, T0 = {u.s('T', r['T0'], 2)}, v0 = {u.s('v', r['v0'], 5)}, "
                           f"V0 = {u.s('V', r['V0'], 4)}, m = {u.s('m', r['m'], 4)}")
        if A_ > math.pi * (W_D if water else DP.D) ** 2 / 4 * 1.0001:
            st.caption(f"The initial volume is large, so the cylinder is made wider automatically: diameter "
                       f"{u.s('L', math.sqrt(4 * A_ / math.pi), 3)} (standard {u.s('L', W_D if water else DP.D, 3)}).")
        if rerr:
            st.error(rerr)
        ml = bool(s[key("massless", "free")])
        st.checkbox("Massless piston (lift pressure = atmospheric pressure)", key=key("massless", "free"),
                    help="A massless piston has no weight, so it lifts as soon as the gas pressure exceeds the atmospheric "
                         "pressure plus the external load. The lift-pressure and piston-mass sliders are then locked.")
        A_ = cyl_area(water)
        if ml:                                           # locked at the massless value (set before the sliders are drawn)
            put_si("plift", "free", DP.Patm)
        slider("Lift pressure (pressure at which the piston alone lifts off)", "plift", "free", DP.Patm,
               DP.Patm + M_PISTON_MAX * DP.g / A_, 1e3, disabled=ml, hook=cb_plift_changed)
        slider("Piston mass", "mp", "free", 0.0, M_PISTON_MAX, 0.5, disabled=ml, hook=cb_mp_changed)
        if ml:
            st.caption("The piston is massless: m_p = 0, so the lift pressure equals the atmospheric pressure "
                       f"({u.s('P', DP.Patm, 2)}).")
        st.number_input("Run length [s]", min_value=1.0, max_value=86400.0, step=5.0, key=key("dur", "free"))
        st.checkbox("Auto-balance load to P0 on Reset", key=key("auto", "free"),
                    help="On: the load balances the piston at P0, EXCEPT when the piston starts pressed on a stop that holds it (upper stop with P0 above the float pressure, or lower stop with P0 below it): then no extra load is used and the piston stays on the stop until the pressure reaches the float pressure P_atm + m_p g / A. Off: the External force slider (below) is used as the load at Reset.")
    with st.expander("STOPS AND SPRING (applied on Reset)", expanded=True):
        if water:
            q1, q2 = st.columns(2)
            q1.button("Quick: heat to steam", on_click=cb_setup, args=("w_heat",), key="qw1", use_container_width=True)
            q2.button("Quick: start as mixture", on_click=cb_setup, args=("w_mix",), key="qw2", use_container_width=True)
            q3, q4 = st.columns(2)
            q3.button("Quick: boil against spring", on_click=cb_setup, args=("w_spring",), key="qw3", use_container_width=True)
            q4.button("Quick: stops (lift-off)", on_click=cb_setup, args=("w_stops",), key="qw4", use_container_width=True)
        else:
            q1, q2 = st.columns(2)
            q1.button("Quick setup: Stops", on_click=cb_setup, args=("stops",), key="qs1", use_container_width=True)
            q2.button("Spring with gap", on_click=cb_setup, args=("spring_gap",), key="qs2", use_container_width=True)
            q3, q4 = st.columns(2)
            q3.button("Spring in contact", on_click=cb_setup, args=("spring_contact",), key="qs3", use_container_width=True)
            q4.button("Classic: all three", on_click=cb_setup, args=("classic",), key="qs4", use_container_width=True)
            st.button("Plain piston (no stops, no spring)", on_click=cb_setup, args=("plain",), key="qs0", use_container_width=True)
        st.checkbox("Lower stop (below the piston)", key=key("lo_on", "free"))
        if s[key("lo_on", "free")]:
            slider("Distance below the piston start (0 = resting on it)", "lo_gap", "free", 0.0, (G_LMAX if not water else W_LMAX) - 0.02, 0.005)
            st.caption(f"Lower stop at V = {u.s('V', pcfg.A * pcfg.x_lo, 4)}")
        st.checkbox("Upper stop (above the piston)", key=key("hi_on", "free"))
        if s[key("hi_on", "free")]:
            slider("Distance above the piston start", "hi_gap", "free", 0.0, (G_LMAX if not water else W_LMAX) - 0.02, 0.005)
            st.caption(f"Upper stop at V = {u.s('V', pcfg.A * pcfg.x_hi, 4)}")
        st.selectbox("Spring (above the piston)", SPRING_MODES, key=key("spr_mode", "free"))
        if s[key("spr_mode", "free")] != "Off":
            slider("Spring constant", "spr_k", "free", 1.0, 1e9, 1.0)
            gap = s[key("spr_mode", "free")] == "Not in contact (gap)"
            slider("Gap before the spring touches the piston" if gap else "Initial spring compression", "spr_off", "free",
                   0.0, (G_LMAX if not water else W_LMAX) - 0.02, 0.005)
            st.caption(f"Spring touches the piston at V = {u.s('V', pcfg.A * pcfg.xs, 4)}"
                       + (" (not in contact at the start)" if gap else " (already compressed at the start)"))


def lab_body(page):
    s = S()
    mission_mode = page == "mission"
    ctx = f"m{s.mission_idx}" if mission_mode else "free"
    if s.sim_ctx != ctx:
        s.need_reset, s.running, s.sim_ctx, s.zero_live = True, False, ctx, True
    ensure_defaults(ctx)
    if not mission_mode:                                # the chosen fluid is remembered separately so it can never fall back to Air
        if s.gas_choice in FLUIDS:
            s[key("gas", "free")] = s.gas_choice
        else:
            s.gas_choice = s[key("gas", "free")]
    sig = signature(page, ctx)
    if s.sim is not None and s.sim.t == 0 and not s.running and sig != s.sim_sig:
        s.need_reset = True
    if s.sim is None and not mission_mode:             # an alert was shown: try again whenever the inputs change
        s.need_reset = True
    if s.need_reset:
        do_reset(page, ctx, sig)

    m = MISSIONS[s.mission_idx] if mission_mode else None
    # sliders that a target run is moving (or has just released) are updated BEFORE they are drawn
    if not mission_mode and s.sim is not None:
        if s.tgt is not None and s.tgt["ctl"]:
            put_live(s.tgt["ctl"], ctx, tgt.ramp_value(s.tgt, s.sim.t))
        elif s.tgt_hold:
            put_live(s.tgt_hold, ctx, s.sim.p.Qdot if s.tgt_hold == "Q" else float(s.sim.p.Fext))
            s.tgt_hold = None
    ramp = s.tgt["ctl"] if (s.tgt is not None and not mission_mode) else None
    ctl, view = st.columns([1, 2.7], gap="medium")

    with ctl:
        if mission_mode:
            st.selectbox("Mission", options=list(range(len(MISSIONS))), key="mission_idx",
                         format_func=lambda i: f"{i + 1}. {MISSIONS[i]['name'].split(':')[0]}")
        else:
            try:
                pc = free_params()
            except Exception:  # noqa: BLE001
                pc = s.sim.p if s.sim is not None else pd.finalize(pd.default_params())
            s.pcfg = pc
            setup_panel(pc)
        with st.expander("LIVE CONTROLS", expanded=True):
            Qr, Fr = q_range(page), f_range(page)
            slider("External force (extra, 0 = balanced at start)" if (not m and foff() != 0.0) else "External force", "F", ctx, Fr[0], Fr[1], 1.0, disabled=bool(m and m["lockLoad"]) or ramp == "F")
            nudge_row("F", ctx, (-1000.0, -100.0, 100.0, 1000.0) if not m else (-100.0, -10.0, 10.0, 100.0), Fr[0], Fr[1], "F", bool(m and m["lockLoad"]) or ramp == "F")
            slider("Heater (+) / cooler (-)", "Q", ctx, Qr[0], Qr[1], 1.0, disabled=bool(m and m["lockHeater"]) or ramp == "Q")
            qs = (-1000.0, -100.0, 100.0, 1000.0) if not m else (-25.0, -5.0, 5.0, 25.0)
            nudge_row("Q", ctx, qs, Qr[0], Qr[1], "Pw", bool(m and m["lockHeater"]) or ramp == "Q")
        if not mission_mode:
            target_panel(ctx)
        with st.expander("SIMULATION", expanded=True):
            st.select_slider("Speed (x real time)", options=SPEEDS, key=key("speed", ctx))
            b1, b2, b3 = st.columns(3)
            b1.button("▶ Start", on_click=cb_start, key="b_start", use_container_width=True)
            b2.button("⏸ Pause", on_click=cb_pause, key="b_pause", use_container_width=True)
            b3.button("↺ Reset", on_click=cb_reset, key="b_reset", use_container_width=True)
            if not mission_mode:
                d1, d2 = st.columns(2)
                d1.button("Save as A", on_click=cb_save, args=("A",), key="b_sa", use_container_width=True)
                d2.button("Save as B", on_click=cb_save, args=("B",), key="b_sb", use_container_width=True)
                for slot in ("A", "B"):
                    n = s.notes.get("save" + slot)
                    if n:
                        (st.success if n[0] == "ok" else st.warning)(n[1])

    sim = s.sim
    with view:
        if s.reset_error:
            st.error(s.reset_error)
            if not mission_mode and s.pcfg is not None:
                limits_panel(s.pcfg)
        elif sim is not None:
            _lab_view(page, ctx, m, sig)
    if s.running != s.frag_running:                    # start/stop changes the timer: refresh the page once
        st.rerun()


def _mission_banner(m, sim, u):
    """Large result card at the top of the lab once a mission has ended; limit warning while running."""
    s = S()
    info = s.minfo
    if info is None:
        return None
    if info["state"] == "running":
        if info.get("violations"):
            st.markdown("<div class='warnbar'>⚠ LIMIT EXCEEDED - " + "; ".join(info["violations"]) +
                        ". The run continues: bring it back inside the limit (time outside the limits lowers your score).</div>",
                        unsafe_allow_html=True)
        return None
    ind = perf.compute(sim)
    sc = mis.score(m, sim, s.mstate, info, ind, u)
    if info["state"] == "success":
        t = sc["total"]
        grade = ("Outstanding" if t >= 90 else "Great job" if t >= 75 else "Well done" if t >= 60 else "Completed")
        st.markdown(theme.result_card(True, "MISSION COMPLETE",
                                      f"<div class='score'>{t:.1f}<span style='font-size:1.3rem'> / 100</span></div>",
                                      f"{grade} - {info['message']} Finished at t = {s.mstate.get('tComplete', sim.t):.1f} s."),
                    unsafe_allow_html=True)
        if s.won_for != id(sim):
            s.won_for = id(sim)
            try:
                st.balloons()
            except Exception:  # noqa: BLE001
                pass
    else:
        st.markdown(theme.result_card(False, "MISSION FAILED", "<div class='score'>0</div>", info["message"]),
                    unsafe_allow_html=True)
    return sc


def _lab_view(page, ctx, m, sig):
    s, sim, u = S(), S().sim, U()
    mission_mode = m is not None

    # ---- apply live controls (plus mission disturbances) and advance one frame
    Fu = to_si("F", ctx) + (foff() if ctx == "free" else 0.0)
    if abs(Fu - s.fu_prev) < 0.5:                        # slider rounding is not a load change
        Fu = s.fu_prev
    else:
        s.fu_prev = Fu
    Qu, dist = to_si("Q", ctx), None
    if mission_mode and s.mdist:
        dist = mis.dist_at(s.mdist, sim.t, sim.p.A, u)
        Fu, Qu = Fu + dist["dF"], Qu * dist["heater"]
        sim.p.Tamb = s.tamb0 + dist["dTamb"]
    if s.tgt is None:
        sim.set_live(Qu, Fu, s[key("UA", ctx)])
    finished_now = False
    tres = None
    if s.running:
        now = time.time()
        dtw = min(now - s.t_last, 0.5)
        s.t_last = now
        dt = min(dtw * s[key("speed", ctx)], limit_time(page) - sim.t)
        if dt > 1e-9:
            if s.tgt is not None:
                tres = tgt.advance(sim, dt, s.tgt, Qu, Fu, s[key("UA", ctx)])
            else:
                sim.step(dt)
        if mission_mode:
            s.mstate, s.minfo = mis.evaluate(m, sim, s.mstate, u)
            done = s.minfo["state"] != "running"
        else:
            done = sim.t >= s[key("dur", "free")] - 1e-9 or sim.status != "ok"
        if tres is not None and tres["state"] != "running":
            done = True
            cfgd = s.tgt
            name = tgt.PROPS[cfgd["prop"]][0]
            if tres["state"] == "reached":
                s.tgt_msg = ("ok", f"TARGET REACHED: {name} = {_tg_fmt(cfgd['prop'], tres['value'])} at t = {tres['t']:.3f} s "
                             f"(target {_tg_fmt(cfgd['prop'], cfgd['target'])}, miss {tres['err']:.1e} relative). The run is paused; "
                             "the controls now stay where they are.")
            else:
                s.tgt_msg = ("err", f"STOPPED before the target: {tres['text']}. The target was NOT reached "
                             f"({name} was {_tg_fmt(cfgd['prop'], tres['value'])} at t = {tres['t']:.2f} s).")
            tgt.remove_ramp(sim, cfgd)
            s.tgt_hold = cfgd["ctl"]
            s.fu_prev = float(sim.p.Fext)
            s.tgt = None
        elif (tres is None or tres["state"] == "running") and s.tgt is not None and (sim.t >= s[key("dur", "free")] - 1e-9):
            s.tgt_msg = ("err", "The run length ended before the target was reached (the target was NOT reached).")
            tgt.remove_ramp(sim, s.tgt)
            s.tgt_hold, s.tgt, done = s.tgt["ctl"], None, True
        if done:
            s.running, finished_now = False, True
            if not mission_mode:
                s.last_run = comparison.capture(sim, "Last Free-Play run")
    elif mission_mode and s.minfo is not None and s.minfo["state"] == "running":
        s.mstate, s.minfo = mis.evaluate(m, sim, s.mstate, u)

    # ---- mission result / limit warning, brief, progress
    sc = None
    if mission_mode:
        sc = _mission_banner(m, sim, u)
        if dist and dist["alerts"] and s.minfo is not None and s.minfo["state"] == "running":
            st.markdown("<div class='alertbar'>⚡ DISTURBANCE - " + " &nbsp;|&nbsp; ".join(dist["alerts"]) + "</div>",
                        unsafe_allow_html=True)
        with st.expander("Mission brief: " + m["name"], expanded=(sim.t == 0)):
            st.markdown(" ".join(u.tpl(t) for t in m["details"]))
        if s.minfo is not None:
            st.code("\n".join(s.minfo["progress"]), language="text")
    if sim.messages and sim.t == 0:
        for msg in sim.messages:
            (st.warning if msg.startswith("NOTE") else st.error)(msg)

    if s.tgt is not None:
        st.info(f"Target run: {tgt.PROPS[s.tgt['prop']][0]} is now {_tg_fmt(s.tgt['prop'], tgt.value(sim, s.tgt['prop']))}, "
                f"heading for {_tg_fmt(s.tgt['prop'], s.tgt['target'])}.")
    elif s.tgt_msg:
        {"ok": st.success, "err": st.error, "info": st.info}[s.tgt_msg[0]](s.tgt_msg[1])

    # ---- phase badge, tiles, gauges, lamps
    snap, w, p, L = sim.snapshot(), perf.limit_warnings(sim, u), sim.p, sim.p.limits
    water = pd.is_water(p)
    Ts = None
    if water:
        reg = _region(snap["phase"], snap["quality"])
        Ts = wat.Tsat(min(snap["P"], wat.P_MAX))
        st.markdown(theme.phase_badge(reg, snap["quality"], u.s("T", snap["T"], 1), u.s("T", Ts, 1)), unsafe_allow_html=True)
    state = {pd.LO: "on lower stop", pd.HI: "on upper stop", pd.SPR: f"spring {u.s('F', snap['Fspring'], 0)}"}.get(snap["reg"], "piston free")
    tsub = f"T_sat {u.s('T', Ts, 1)}" if water else ""
    tiles = [("Time", f"{snap['t']:.1f} s", state), ("Pressure", u.s("P", snap["P"], 1), f"P_ext {u.s('P', snap['Pext'], 1)}"),
             ("Temperature", u.s("T", snap["T"], 1), tsub),
             ("Volume", u.s("V", snap["V"], 3), f"x = {u.s('L', snap['x'], 3)}"),
             ("Heat / work", u.s("E", snap["Qnet"], 1, True), f"W_b = {u.s('E', snap['Wb'], 1, True)}")]
    box = st.expander("INSTRUMENTS: values, gauges and warning lamps", expanded=True)
    with box:
        _instruments(tiles, snap, w, p, L, u, water)
    # ---- animation and plots
    h = sim.hist()
    with st.expander("CYLINDER AND DIAGRAMS", expanded=True):
        st.image(viz.render_png(viz.render_lab(sim, h, float(limit_time(page)), u)))
        if water:
            st.image(viz.render_png(viz.render_phase(sim, h, u)))
    with st.expander("READ-OUT VARIABLES AND MESSAGES", expanded=True):
        r1, r2 = st.columns(2)
        r1.markdown(_readout_html(sim, u), unsafe_allow_html=True)
        texts = list(w["texts"][:4]) or ["All systems nominal."]
        ev = sim.event_texts(u)
        if ev:
            texts.append("Last event: " + ev[-1][1])
        r2.code("\n".join(texts), language="text")
    if not mission_mode and s.pcfg is not None:
        limits_panel(s.pcfg)
    if sim.n > 1 and not s.running:
        show_report(page, m, finished_now or (mission_mode and s.minfo is not None and s.minfo["state"] != "running"), sc)


def _readout_html(sim, u):
    """Read-out lines; hovering over a line shows what that variable means (browser tooltip)."""
    rows = []
    for k, line in perf.readout_items(sim, u):
        tip = html.escape(perf.RO_TIPS.get(k, ""), quote=True)
        rows.append(f'<div class="ro" title="{tip}">{html.escape(line)}</div>')
    return '<div class="rotab">' + "".join(rows) + "</div>"


def _instruments(tiles, snap, w, p, L, u, water):
    for col, (k, v, sub) in zip(st.columns(5), tiles):
        col.markdown(theme.tile(k, v, sub), unsafe_allow_html=True)
    g1, g2, g3 = st.columns(3)
    Pscale = 1.25 * L.Pmax if math.isfinite(L.Pmax) else (2.0 * p.P0 if not water else 2.0e6)
    g1.markdown(theme.gauge("Pressure", u.s("P", snap["P"], 0), min(snap["P"] / Pscale, 1.0),
                            (L.Pmax / Pscale) if math.isfinite(L.Pmax) else None, w["P"]), unsafe_allow_html=True)
    Tscale = 1.25 * L.Tmax if math.isfinite(L.Tmax) else (1100.0 if water else 1000.0)
    g2.markdown(theme.gauge("Temperature", u.s("T", snap["T"], 0), min(snap["T"] / Tscale, 1.0),
                            (L.Tmax / Tscale) if math.isfinite(L.Tmax) else None, w["T"]), unsafe_allow_html=True)
    Vlo, Vhi = p.A * p.x_lo, p.A * p.x_hi
    g3.markdown(theme.gauge("Volume (stroke)", u.s("V", snap["V"], 2), min(max((snap["V"] - Vlo) / (Vhi - Vlo), 0.0), 1.0),
                            ((L.Vmax - Vlo) / (Vhi - Vlo)) if math.isfinite(L.Vmax) else None, w["V"]), unsafe_allow_html=True)
    st.markdown(theme.lamps([w["P"], w["T"], w["V"], w["E"], w["S"]]), unsafe_allow_html=True)


def fill_ltx(tpl, **kw):
    return verify.fill(tpl, **kw)


def balance_latex(b, p, u):
    """Energy balance of the run in textbook form with the run's own numbers (in the chosen energy unit)."""
    E = lambda x: f"{u.f('E', x):.4f}"  # noqa: E731
    lab = "\\mathrm{" + u.lab("E").replace("·", "\\cdot ").replace(" ", "\\ ") + "}"
    dU = r"\Delta U=m\,(u-u_0)" if pd.is_water(p) else r"\Delta U=m\,c_v\,(T-T_0)"
    one = fill_ltx(dU + r"=@dU@\ @L@,\qquad Q_{net}-W_b=@Q@-@W@=@R@\ @L@",
                   dU=E(b['dU']), Q=E(b['Qnet']), W=E(b['Wb']), R=E(b['Qnet'] - b['Wb']), L=lab)
    S_ = b["dPE"] + b["Watm"] + b["Wload"] + b["dEs"]
    two = fill_ltx(r"W_b=\Delta PE+P_{\mathrm{atm}}A\Delta x+W_{\mathrm{load}}+\Delta E_s:\quad @W@=@S@\ @L@",
                   W=E(b['Wb']), S=E(S_), L=lab)
    return one, two


def show_report(page, m, expanded, sc=None):
    s, sim, u = S(), S().sim, U()
    ind = perf.compute(sim)
    if m is not None:
        if sc is None:
            sc = mis.score(m, sim, s.mstate, s.minfo, ind, u)
        lines = perf.report_text(sim, ind, m, s.minfo, sc, u)
    else:
        lines = perf.report_text(sim, ind, U=u) + ["", "ENERGY BALANCE"] + eb.text(ind["balance"], u)
        if expanded:
            st.success("Run complete - see the performance feedback below.")
    with st.expander("Performance feedback", expanded=expanded and m is None):
        st.code("\n".join(lines), language="text")
        one, two = balance_latex(ind["balance"], sim.p, u)
        st.markdown("**Energy balances for this run**")
        st.latex(one)
        st.latex(two)


# ======================================================================
#  other pages
# ======================================================================
def cb_cmp_play():
    s = S()
    tmax = min(viz.case_end_time(x) for x in (s.caseA, s.caseB) if x)
    if s.get("cmp_t", 0.0) >= tmax - 1e-9:
        s["cmp_t"] = 0.0
    s.cmp_play, s.cmp_last = True, time.time()


def cb_cmp_pause():
    S().cmp_play = False


def cb_cmp_restart():
    S()["cmp_t"], S().cmp_play = 0.0, False


def compare_cylinders():
    """Case A and Case B drawn as two cylinders and as curves; play them like a run, or drag the time slider."""
    s, u = S(), U()
    A, B = s.caseA, s.caseB
    if not (A or B):
        return
    tmax = float(max(min(viz.case_end_time(x) for x in (A, B) if x), 0.1))
    ids = (id(A), id(B))
    if s.get("cmp_ids") != ids or "cmp_t" not in s:
        s.cmp_ids, s["cmp_t"], s.cmp_play = ids, tmax, False
    if s.cmp_play:                                      # advance the shared clock BEFORE the slider is drawn
        now = time.time()
        s["cmp_t"] = float(min(s["cmp_t"] + min(now - s.cmp_last, 0.5) * s.get("cmp_speed", 1.0), tmax))
        s.cmp_last = now
        if s["cmp_t"] >= tmax - 1e-9:
            s.cmp_play = False
    s["cmp_t"] = float(min(max(s["cmp_t"], 0.0), tmax))
    with st.expander("PLAY THE TWO CASES", expanded=True):
        b1, b2, b3, b4 = st.columns([1, 1, 1, 2])
        b1.button("▶ Play", on_click=cb_cmp_play, key="cp_play", use_container_width=True)
        b2.button("⏸ Pause", on_click=cb_cmp_pause, key="cp_pause", use_container_width=True)
        b3.button("↺ Restart", on_click=cb_cmp_restart, key="cp_rst", use_container_width=True)
        with b4:
            st.select_slider("Speed (x real time)", options=SPEEDS, value=1.0, key="cmp_speed")
        dual_slider("Time [s] (moves both cylinders and the curves)", "cmp_t", 0.0, tmax, float(max(tmax / 400.0, 0.01)), "%.2f", False, "%.4f")
        st.image(viz.render_png(viz.render_cylinders(A, B, s["cmp_t"], u)))
    with st.expander("CURVES (up to the present time)", expanded=True):
        st.image(viz.render_png(viz.render_compare(A, B, u, t=s["cmp_t"])))
    if s.cmp_play != s.get("cmp_frag_play", False):
        s.cmp_frag_play = s.cmp_play
        st.rerun()


def page_compare():
    s, u = S(), U()
    ensure_defaults("free")
    s.setdefault(key("cmpdur", "cmp"), 30.0)
    header("COMPARISON MODE", "Case A vs Case B")
    st.write("Cases use the Free-Play settings (fluid, P0, T0, V0 or water mass, piston mass, stops, spring, load, heater) held "
             "constant for the batch duration, or a saved Free-Play run. Four preset demonstrations are included.")
    st.number_input("Batch duration [s]", min_value=1.0, max_value=600.0, step=5.0, key=key("cmpdur", "cmp"))
    ca, cb_, cp = st.columns(3)
    for col, slot in ((ca, "A"), (cb_, "B")):
        with col, st.expander(f"Case {slot}", expanded=True):
            st.button(f"Run Free-Play setup as {slot}", on_click=cb_cmp_run, args=(slot,), key=f"run{slot}", use_container_width=True)
            st.button(f"Use last Free-Play run as {slot}", on_click=cb_cmp_saved, args=(slot,), key=f"use{slot}", use_container_width=True)
            st.button(f"Clear {slot}", on_click=cb_cmp_clear, args=(slot,), key=f"clr{slot}", use_container_width=True)
            n = s.notes.get("cmp" + slot)
            if n and s["case" + slot] is not None:
                st.success(n[1])
            elif n:
                st.info(n[1])
    with cp, st.expander("Preset demonstrations", expanded=True):
        st.button("Preset 1: slow vs fast heating", on_click=cb_preset, args=(1,), key="pre1", use_container_width=True)
        st.button("Preset 2: balanced vs heavy load", on_click=cb_preset, args=(2,), key="pre2", use_container_width=True)
        st.button("Preset 3: free piston vs spring", on_click=cb_preset, args=(3,), key="pre3", use_container_width=True)
        st.button("Preset 4: free piston vs stops", on_click=cb_preset, args=(4,), key="pre4", use_container_width=True)
    if s.cmp_msg:
        st.warning(s.cmp_msg)
    A, B = s.caseA, s.caseB
    st.write(f"{A['label'] if A else 'A: (empty)'}   |   {B['label'] if B else 'B: (empty)'}")
    st.dataframe(comparison.table(A, B, u), hide_index=True, use_container_width=True)
    if A or B:
        st.fragment(run_every=FRAME_S if s.get("cmp_play") else None)(compare_cylinders)()
    else:
        st.info("Load both cases to compare.")


def page_info():
    header("ASSUMPTIONS AND EQUATIONS", "closed-system piston-cylinder model")
    st.markdown("### System")
    st.write(asm.SYSTEM)
    st.markdown("### Modelling assumptions")
    for i, (t, txt) in enumerate(asm.ASSUMPTIONS, 1):
        st.markdown(f"**{i}. {t}.** {txt}")
    st.markdown("### Governing equations")
    for t, ltx in asm.EQUATIONS:
        equation(t, ltx)
    st.markdown("### Water and phase change")
    for t, ltx in asm.WATER_EQUATIONS:
        equation(t, ltx)
    st.markdown("### Conservation checks")
    for t, ltx in asm.CONSERVATION:
        equation(t, ltx)
    st.markdown("### Reference processes used for verification")
    for t, ltx in asm.REFERENCE:
        equation(t, ltx)
    st.markdown("### Engineering performance indicators (no arbitrary game points)")
    for t, ltx in asm.INDICATORS:
        equation(t, ltx)
    st.markdown("### Numerical methods")
    st.write(asm.NUMERICS)


def rows_markdown(rows):
    out = ["| Quantity | Hand calculation | Simulation | Unit | Error (relative; absolute if the hand value is 0) | Result |", "|---|---:|---:|---|---:|---|"]
    for r in rows:
        out.append(f"| ${r['label']}$ | {r['hand']:.6g} | {r['sim']:.6g} | {r['unit']} | {r['err']:.2e} | "
                   f"{'✅' if r['ok'] else '❌'} |")
    return "\n".join(out)


def page_verification():
    s = S()
    header("HAND VERIFICATION", "simulation vs textbook equations")
    st.write("Each case below recomputes the simulated result from the thermodynamic equations alone, using only the "
             "case inputs, and compares it with what the simulator reports. This is the consistency evidence for the report. "
             "(Verification is always in SI units.)")
    c1, c2 = st.columns([1, 1])
    if c1.button("Run hand verification (about 30 s)", key="runverify", use_container_width=True):
        bar = st.progress(0.0, text="Running ...")
        s.verify_results = verify.run_all(progress=lambda f, t: bar.progress(f, text=t))
        bar.empty()
    R = s.verify_results
    if R is None:
        st.info("Press the button to run the verification cases.")
        return
    nrows = sum(len(r["rows"]) for r in R)
    nok = sum(x["ok"] for r in R for x in r["rows"])
    (st.success if nok == nrows else st.error)(f"{nok} of {nrows} comparisons within tolerance across {len(R)} cases.")
    try:
        c2.download_button("Download verification report (PDF)", data=reports.verification_pdf(R),
                           file_name="VirtualThermoLab_Verification_Report.pdf", mime="application/pdf",
                           use_container_width=True, key="dlverify")
    except Exception as exc:  # noqa: BLE001
        c2.warning(f"PDF export unavailable: {exc}")
    for r in R:
        with st.expander(f"{r['id']}  {r['title']}", expanded=False):
            st.write(r["purpose"])
            st.markdown("**Equations**")
            for e in r["eqs"]:
                st.latex(e)
            st.markdown("**Case:** " + "; ".join(r["given"]))
            st.markdown("**Hand calculation**")
            for e in r["steps"]:
                st.latex(e)
            st.markdown(rows_markdown(r["rows"]))
            if r.get("note"):
                st.caption(r["note"])


# ======================================================================
def main():
    init_state()
    keep_widget_state()
    page = S().page
    st.markdown(menu_ui.css() if page in ("menu", "extras", "game", "settings", "keybinds") else theme.CSS, unsafe_allow_html=True)
    if page not in ("free", "mission"):
        S().running = False
    if page == "menu":
        page_menu()
    elif page == "extras":
        page_extras()
    elif page == "game":
        page_game()
    elif page == "settings":
        page_settings()
    elif page in ("free", "mission"):
        page_lab(page)
    elif page == "compare":
        page_compare()
    elif page == "assumptions":
        page_info()
    elif page == "tutorial":
        page_tutorial()
    elif page == "keybinds":
        page_keybinds()
    else:
        page_verification()
    try:
        menu_audio.sync(page in ("menu", "extras", "settings", "keybinds", "tutorial"))
    except Exception:                      # sound is a bonus: never break a page because of it
        pass


main()
