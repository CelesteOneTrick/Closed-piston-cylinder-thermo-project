"""Game mechanics: mission definitions, evaluation and engineering-based scoring."""
import math
import random
from dataclasses import replace

from . import performance as perf
from . import piston_dynamics as pd
from . import thermo_calc as tc
from .units import SI

NAN = float("nan")
WEIGHT_NAMES = ["Target accuracy", "Energy efficiency", "Process reversibility",
                "Limit compliance", "Completion time", "Conservation accuracy"]
WEIGHTS = [0.30, 0.25, 0.15, 0.15, 0.10, 0.05]


def _mission(id_, name, details, params, Qrange, Frange, lock_load, lock_heater, limits, target,
             time_limit, Qbudget, config=None, liftP=None, dist=()):
    return dict(id=id_, name=name, details=details, params=params, Qrange=Qrange, Frange=Frange,
                lockLoad=lock_load, lockHeater=lock_heater, limits=limits, target=target,
                timeLimit=time_limit, Qbudget=Qbudget, weightNames=WEIGHT_NAMES, weights=WEIGHTS,
                config=config, liftP=liftP, dist=list(dist))


def mission_list():
    L = pd.Limits
    return [
        _mission(1, "Piston Challenge: reach a target pressure",
                 ["Raise the gas pressure to [[P:350000:0]] (within +-5 %) and hold it for 3 s.",
                  "Disturbances: now and then a small extra load presses on (or lifts off) the piston. You are told when one is active,",
                  "and you must adjust the external force to cancel it and keep the pressure in the band.",
                  "The volume should not exceed [[V:0.006:1]], the temperature [[T:600:0]], or the pressure [[P:450000:0]].",
                  "If you cross a limit the run keeps going - bring the value back inside the limit to finish (time outside the limits lowers your score).",
                  "A free piston settles at the pressure imposed by the external load, so you must",
                  "change the external force. Heating raises T and expands the gas.",
                  "Scoring: accuracy, heater energy vs a [[E:3000:0]] budget, process reversibility, limits, time."],
                 dict(P0=150e3, T0=300.0, V0=4e-3, mp=10.0, UA=0.0),
                 (-300, 300), (-1000, 12000), False, False,
                 L(Pmax=450e3, Tmax=600, Tmin=150, Vmax=6e-3),
                 dict(type="P", value=350e3, tolRel=0.05, hold=3, label="Pressure", q="P"),
                 120, 3000,
                 dist=[dict(kind="dP", amp=12e3, t0=14, jit=3, ramp=5, dur=7, label="load"),
                       dict(kind="dP", amp=-15e3, t0=36, jit=4, ramp=5, dur=7, label="load"),
                       dict(kind="dP", amp=12e3, t0=58, jit=5, ramp=5, dur=7, label="load"),
                       dict(kind="dP", amp=-15e3, t0=80, jit=5, ramp=5, dur=7, label="load")]),
        _mission(2, "Isobaric Expansion: reach a target volume",
                 ["Heat the gas at constant external load until the volume is [[V:0.008:1]] (+-5 %) and hold it for 3 s.",
                  "Disturbances: a mild cold front lowers the ambient temperature (more heat leaks out) and the heater briefly loses a little power.",
                  "The load is locked. The cylinder wall leaks heat to the surroundings (UA = 0.2 W/K, built into this mission),",
                  "so too little heater power will never reach the target.",
                  "Limits: volume [[V:0.0095:1]], temperature [[T:950:0]], pressure [[P:300000:0]].",
                  "Scoring: accuracy, ideal isobaric heat $m\\,c_p\\,\\Delta T$ divided by the heat you used, process reversibility, limits, time."],
                 dict(P0=200e3, T0=300.0, V0=3e-3, mp=10.0, UA=0.2),
                 (0, 400), (-1000, 12000), True, False,
                 L(Pmax=300e3, Tmax=950, Tmin=150, Vmax=9.5e-3),
                 dict(type="V", value=8e-3, tolRel=0.05, hold=3, label="Volume", q="V"),
                 120, NAN,
                 dist=[dict(kind="dTamb", amp=-20.0, t0=18, jit=4, ramp=5, dur=12, label="cold"),
                       dict(kind="heater", amp=0.85, t0=48, jit=5, ramp=3, dur=8, label="heater"),
                       dict(kind="dTamb", amp=-20.0, t0=72, jit=6, ramp=5, dur=10, label="cold"),
                       dict(kind="heater", amp=0.85, t0=92, jit=5, ramp=3, dur=8, label="heater")]),
        _mission(3, "Transient Challenge: reach a target temperature in time",
                 ["Bring the gas to [[T:450:0]] (within +-5 %) within 30 s and hold it for 3 s.",
                  "Disturbance: the heater loses a little power for a few seconds while you are heating (the wall also leaks a little heat).",
                  "Limits: pressure [[P:450000:0]], temperature [[T:520:0]], volume [[V:0.012:0]].",
                  "You may heat, compress, or combine both - but compression alone would exceed the pressure limit.",
                  "Scoring: accuracy, heater energy vs a [[E:2500:0]] budget, process reversibility, limits, time."],
                 dict(P0=200e3, T0=300.0, V0=5e-3, mp=10.0, UA=0.1),
                 (-300, 300), (-1000, 12000), False, False,
                 L(Pmax=450e3, Tmax=520, Tmin=150, Vmax=12e-3),
                 dict(type="T", value=450.0, tolRel=0.05, hold=3, label="Temperature", q="T"),
                 30, 2500,
                 dist=[dict(kind="heater", amp=0.8, t0=8, jit=2, ramp=2, dur=4, label="heater"),
                       dict(kind="heater", amp=0.85, t0=19, jit=3, ramp=2, dur=4, label="heater"),
                       dict(kind="heater", amp=0.8, t0=26, jit=2, ramp=2, dur=3, label="heater")]),
        _mission(4, "Adiabatic Compression: reach a target temperature with no heater",
                 ["The heater is disabled and the walls are adiabatic. Compress the gas by raising the external load",
                  "until T = [[T:400:0]] (+-5 %) and hold it for 3 s. Small load bumps now and then push on the piston: correct for them. Limits: pressure [[P:600000:0]], temperature [[T:460:0]].",
                  "The gas only gains internal energy $m\\,c_v\\,\\Delta T$, whatever the path - but a sudden load change is an",
                  "irreversible process that heats the gas more than the same pressure rise done slowly. Ramp the load smoothly.",
                  "Scoring: accuracy, isentropic compression efficiency $\\eta_c=(T_{2s}-T_1)/(T_2-T_1)$, process reversibility, limits, time."],
                 dict(P0=120e3, T0=300.0, V0=10e-3, mp=5.0, UA=0.0),
                 (-300, 300), (-1000, 12000), False, True,
                 L(Pmax=600e3, Tmax=460, Tmin=150),
                 dict(type="T", value=400.0, tolRel=0.05, hold=3, label="Temperature", q="T"),
                 75, NAN,
                 dist=[dict(kind="dP", amp=12e3, t0=11, jit=3, ramp=4, dur=7, label="load"),
                       dict(kind="dP", amp=-15e3, t0=30, jit=4, ramp=4, dur=7, label="load"),
                       dict(kind="dP", amp=12e3, t0=50, jit=5, ramp=4, dur=7, label="load"),
                       dict(kind="dP", amp=-15e3, t0=66, jit=4, ramp=4, dur=6, label="load")]),
        _mission(5, "Work-Output Challenge: deliver useful work efficiently",
                 ["Use heat to push the piston against the load and deliver at least [[E:450:0]] of useful work",
                  "(work done against the applied load plus the lifted piston weight) within 90 s.",
                  "Disturbances: a mild cold front increases the heat loss, and the heater loses a little power for a while.",
                  "Limits: pressure [[P:700000:0]], temperature [[T:900:0]], volume [[V:0.010:0]].",
                  "Scoring: work delivered, second-law efficiency $\\eta_{II}=\\eta_{th}/\\eta_{Carnot}$ (Carnot efficiency",
                  "between ambient and the peak gas temperature), process reversibility, limits, time."],
                 dict(P0=300e3, T0=300.0, V0=3e-3, mp=10.0, UA=0.1),
                 (0, 400), (-1000, 12000), False, False,
                 L(Pmax=700e3, Tmax=900, Tmin=150, Vmax=10e-3),
                 dict(type="W", value=450.0, tolRel=0.0, hold=0, label="Useful work", q="E"),
                 90, NAN,
                 dist=[dict(kind="dTamb", amp=-20.0, t0=16, jit=4, ramp=5, dur=18, label="cold"),
                       dict(kind="heater", amp=0.85, t0=40, jit=4, ramp=3, dur=8, label="heater"),
                       dict(kind="dTamb", amp=-20.0, t0=60, jit=6, ramp=5, dur=12, label="cold"),
                       dict(kind="heater", amp=0.85, t0=78, jit=5, ramp=3, dur=7, label="heater")]),
        _mission(6, "Stops and Spring: lift off, engage the spring, reach a pressure",
                 ["The piston starts on a lower stop with [[P:200000:0]] below it; the load holds it down until the gas reaches",
                  "[[P:300000:0]]. A spring touches the piston after [[L:0.04:0]] of travel, and an upper stop ends the travel [[L:0.08:0]] above the start.",
                  "Heat the gas until the pressure reaches [[P:450000:0]] (+-5 %) and hold it for 3 s. The load is locked and the wall",
                  "leaks heat (UA = 0.2 W/K, built into this mission). Limits: pressure [[P:520000:0]], temperature [[T:950:0]].",
                  "Disturbances: a mild cold front increases the heat loss and the heater briefly loses a little power.",
                  "Watch the stages on the P-V diagram: constant-volume pressure rise, constant-pressure expansion,",
                  "spring compression ($P$ rises linearly with $V$), then constant volume on the upper stop.",
                  "Scoring: accuracy, heat needed ($\\Delta U+W_b$) divided by the heat you used, process reversibility, limits, time."],
                 dict(P0=200e3, T0=300.0, V0=4e-3, mp=10.0, UA=0.2),
                 (0, 500), (-1000, 12000), True, False,
                 L(Pmax=520e3, Tmax=950, Tmin=150),
                 dict(type="P", value=450e3, tolRel=0.05, hold=3, label="Pressure", q="P"),
                 120, NAN,
                 dist=[dict(kind="dTamb", amp=-20.0, t0=16, jit=4, ramp=5, dur=14, label="cold"),
                       dict(kind="heater", amp=0.85, t0=44, jit=4, ramp=3, dur=8, label="heater"),
                       dict(kind="dTamb", amp=-20.0, t0=66, jit=6, ramp=5, dur=10, label="cold"),
                       dict(kind="heater", amp=0.85, t0=90, jit=5, ramp=3, dur=7, label="heater")],
                 config=dict(lower_gap=0.0, upper_gap=0.08, spring="gap", ks=25e3, spring_offset=0.04), liftP=300e3),
    ]


def build_params(m):
    """Simulator parameters for a mission (load auto-balanced to P0)."""
    p = replace(pd.Params(**m["params"]), limits=m["limits"], Qdot=0.0, Fext=NAN)
    if m.get("config"):
        p = pd.configure(p, **m["config"])
    p = pd.finalize(p)
    if m.get("liftP"):                       # load chosen so the piston lifts off the stop at this pressure
        p.Fext = pd.balancing_load(m["liftP"], p)
    return p


# ----------------------------------------------------------------------
#  Disturbances: things that happen to the system outside the player's live controls
# ----------------------------------------------------------------------
def disturbances(m, seed=None):
    """Resolve a mission's disturbance schedule (random start times and sizes, different on every attempt)."""
    rng = random.Random(seed)
    out = []
    for d in m.get("dist", []):
        out.append(dict(kind=d["kind"], amp=d["amp"] * rng.uniform(0.85, 1.15) if d["kind"] != "heater" else d["amp"],
                        t0=max(2.0, d["t0"] + rng.uniform(-d["jit"], d["jit"])), ramp=d["ramp"], dur=d["dur"]))
    return out


def _shape(d, t):
    """0..1 trapezoid: ramp up, stay, ramp down."""
    x = t - d["t0"]
    if x <= 0 or x >= 2 * d["ramp"] + d["dur"]:
        return 0.0
    if x < d["ramp"]:
        return x / d["ramp"]
    if x < d["ramp"] + d["dur"]:
        return 1.0
    return (2 * d["ramp"] + d["dur"] - x) / d["ramp"]


def dist_at(items, t, A, U=SI):
    """Disturbance values at time t: extra external force dF [N], ambient shift dTamb [K], heater factor, alert texts."""
    dF, dT, hf, alerts = 0.0, 0.0, 1.0, []
    for d in items or []:
        f = _shape(d, t)
        if d["kind"] == "dP":
            dF += d["amp"] * A * f
            if f > 0.02:
                alerts.append(f"Load disturbance: an extra {U.s('F', d['amp'] * A * f, 0, True)} is acting on the piston "
                              f"(about {U.s('P', d['amp'] * f, 1, True)} of pressure)")
        elif d["kind"] == "dTamb":
            dT += d["amp"] * f
            if f > 0.02:
                alerts.append(f"Cold front: the surroundings are {U.s('dT', abs(d['amp'] * f), 0)} colder, "
                              "so the wall loses more heat")
        elif d["kind"] == "heater":
            hf *= 1 - (1 - d["amp"]) * f
            if f > 0.02:
                alerts.append(f"Heater fault: the heater delivers only {100 * (1 - (1 - d['amp']) * f):.0f} % of the power you set")
    return dict(dF=dF, dTamb=dT, heater=hf, alerts=alerts)


def init_state():
    return dict(lastT=0.0, hold=0.0, value=NAN, err=NAN, tComplete=NAN, errAtComplete=NAN, done=False)


def evaluate(m, sim, ms, U=SI):
    """Update the mission state from the current simulator state -> (ms, info).

    Crossing an operating limit does NOT stop the run: the lamp turns red, the violation is listed in
    info["violations"], time outside the limits lowers the score, and the player can recover. A target only counts
    while every limit is respected. The run ends on success, on the time limit, or if the model becomes invalid.
    """
    s = sim.snapshot()
    dt = max(0.0, s["t"] - ms["lastT"])
    ms["lastT"] = s["t"]
    tg, tv = m["target"], m["target"]["value"]
    val = {"P": s["P"], "V": s["V"], "T": s["T"]}.get(tg["type"], s["Wuseful"])
    if tg["type"] == "W":
        err, in_band = max(0.0, (tv - val) / tv), val >= tv
    else:
        err = abs(val - tv) / tv
        in_band = err <= tg["tolRel"]

    L = m["limits"]
    viol = []
    if math.isfinite(L.Pmax) and s["P"] > L.Pmax:
        viol.append(f"Pressure {U.s('P', s['P'], 1)} is above the limit of {U.s('P', L.Pmax, 0)}")
    if math.isfinite(L.Tmax) and s["T"] > L.Tmax:
        viol.append(f"Temperature {U.s('T', s['T'], 1)} is above the limit of {U.s('T', L.Tmax, 0)}")
    if math.isfinite(L.Vmax) and s["V"] > L.Vmax:
        viol.append(f"Volume {U.s('V', s['V'], 3)} is above the limit of {U.s('V', L.Vmax, 3)}")
    ms["hold"] = ms["hold"] + dt if (in_band and not viol) else 0.0
    ms["value"], ms["err"] = val, err

    info = dict(state="running", message="", violations=viol)
    if sim.status != "ok":
        info.update(state="failed", message="The simulation became physically invalid or numerically unstable "
                                            "(the fluid left the range of the model).")
    elif in_band and not viol and ms["hold"] >= tg["hold"]:
        info.update(state="success", message="Target achieved and held.")
        ms["tComplete"], ms["errAtComplete"], ms["done"] = s["t"], err, True
    elif s["t"] >= m["timeLimit"]:
        info.update(state="failed", message="Time limit reached before the target was achieved and held"
                                            + (" (a limit was exceeded)." if viol else "."))
    if info["state"] == "failed":
        ms["done"] = True
        if math.isnan(ms["tComplete"]):
            ms["tComplete"] = s["t"]

    if tg["type"] == "W":
        info["progress"] = [
            f"Target: {tg['label']} >= {U.s(tg['q'], tv, 0)}",
            f"Now   : {U.s(tg['q'], val, 1)}  ({100*min(val/tv, 1):.0f} %)",
            f"Time  : {s['t']:.1f} / {m['timeLimit']:.0f} s"]
    else:
        info["progress"] = [
            f"Target: {tg['label']} = {U.s(tg['q'], tv, 1)} (+-{100*tg['tolRel']:.0f} %), hold {tg['hold']:.0f} s",
            f"Now   : {U.s(tg['q'], val, 1)}   (error {100*err:.1f} %)",
            f"Hold  : {ms['hold']:.1f} / {tg['hold']:.0f} s     Time: {s['t']:.1f} / {m['timeLimit']:.0f} s"]
    return ms, info


def score(m, sim, ms, info, ind, U=SI):
    """Weighted engineering score of a finished mission."""
    p, tg = sim.p, m["target"]
    clip = lambda x: min(max(x, 0.0), 1.0)  # noqa: E731
    # 1) target accuracy
    if tg["type"] == "W":
        acc = 100 * clip(ms["value"] / tg["value"])
        acc_note = f"work {U.s('E', ms['value'], 1)} of {U.s('E', tg['value'], 0)}"
    else:
        e = ms["errAtComplete"]
        if math.isnan(e):
            e = ms["err"]
        acc = 100 * clip(1 - e / (2 * tg["tolRel"]))
        acc_note = f"final error {100*e:.2f} %"
    # 2) energy efficiency (mission specific)
    b = ind["balance"]
    if m["id"] in (1, 3):
        eff = 100 * clip(1 - ind["Eheat"] / m["Qbudget"])
        eff_note = f"heater {U.s('E', ind['Eheat'], 1)} of {U.s('E', m['Qbudget'], 0)} budget"
    elif m["id"] == 2:
        Qideal = p.m * p.cp * p.T0 * (tg["value"] / p.V0 - 1)
        eff = 100 * clip(Qideal / ind["Eheat"]) if ind["Eheat"] > 1e-9 else 0.0
        eff_note = f"ideal {U.s('E', Qideal, 1)} / used {U.s('E', ind['Eheat'], 1)}"
    elif m["id"] == 4:
        T1, T2 = p.T0, sim.snapshot()["T"]
        P2 = sim.snapshot()["P"]
        T2s = T1 * (P2 / p.P0) ** ((p.k - 1) / p.k)
        eff = 100 * clip((T2s - T1) / (T2 - T1)) if T2 > T1 + 1e-9 else 0.0
        eff_note = f"isentropic dT {U.s('dT', T2s - T1, 1)} / actual dT {U.s('dT', T2 - T1, 1)}"
    elif m["id"] == 6:
        Qneed = b["dU"] + b["Wb"]
        eff = 100 * clip(Qneed / ind["Eheat"]) if ind["Eheat"] > 1e-9 else 0.0
        eff_note = f"needed {U.s('E', Qneed, 1)} / used {U.s('E', ind['Eheat'], 1)}"
    else:
        etaC = tc.carnot(p.Tamb, ind["Tmax"])
        eff = 0.0 if (math.isnan(ind["etaTh"]) or etaC <= 0) else 100 * clip(ind["etaTh"] / etaC)
        eff_note = f"eta {100*ind['etaTh']:.1f} % vs Carnot {100*etaC:.1f} %"
    tcmp = ms["tComplete"]
    if math.isnan(tcmp):
        tcmp = sim.t
    tim = 100 * clip(1 - tcmp / m["timeLimit"])
    values = [acc, eff, ind["reversibilityIndex"], ind["complianceIndex"], tim, ind["conservationIndex"]]
    notes = [acc_note, eff_note, f"lost work {100*ind['lostFrac']:.1f} % of boundary work",
             f"{100*ind['fracViol']:.1f} % of time outside limits",
             f"{tcmp:.1f} s of {m['timeLimit']:.0f} s", f"closure error {b['closureError']:.1e}"]
    total = sum(v * w for v, w in zip(values, m["weights"])) if info["state"] == "success" else 0.0
    return dict(names=m["weightNames"], values=values, weights=m["weights"], notes=notes, total=total)
