"""Performance indicators, live warnings and reports.

All indicators come from thermodynamic quantities - no arbitrary game points.
  compliance   = 100 (1 - fraction of run time outside operating limits)
  reversibility = 100 clip(1 - (T_amb S_gen / sum|dWb|)/0.15, 0, 1); S_gen is the entropy generated
                 by sudden load changes (finite-pressure-difference processes). Smooth,
                 quasi-static load changes generate none.
  conservation = 100 clip(1 - closureError/1e-3, 0, 1)
  quality      = mean(compliance, reversibility, conservation)
"""
import math

import numpy as np

from . import energy_balance as eb
from . import piston_dynamics as pd
from .units import SI
from . import water as W


def limit_warnings(sim, U=SI):
    """Live warning levels (0 ok, 1 caution, 2 alarm) and message texts (numbers in the units of U)."""
    p, s, L = sim.p, sim.snapshot(), sim.p.limits
    fp = lambda x: U.s("P", x, 1)  # noqa: E731
    ft = lambda x: U.s("T", x, 1)  # noqa: E731
    fv = lambda x: U.s("V", x, 3)  # noqa: E731
    w = dict(P=0, T=0, V=0, E=0, S=0, texts=[])
    if math.isfinite(L.Pmax):
        if s["P"] > L.Pmax:
            w["P"] = 2
            w["texts"].append(f"ALARM: pressure {fp(s['P'])} exceeds the limit of {fp(L.Pmax)}.")
        elif s["P"] > 0.9 * L.Pmax:
            w["P"] = 1
            w["texts"].append(f"Caution: pressure {fp(s['P'])} is within 10% of the limit ({fp(L.Pmax)}).")
    if math.isfinite(L.Tmax):
        if s["T"] > L.Tmax:
            w["T"] = 2
            w["texts"].append(f"ALARM: temperature {ft(s['T'])} exceeds the limit of {ft(L.Tmax)}.")
        elif s["T"] > 0.9 * L.Tmax:
            w["T"] = max(w["T"], 1)
            w["texts"].append(f"Caution: temperature {ft(s['T'])} is within 10% of the limit ({ft(L.Tmax)}).")
    if math.isfinite(L.Tmin) and s["T"] < L.Tmin:
        w["T"] = 2
        w["texts"].append(f"ALARM: temperature {ft(s['T'])} is below {ft(L.Tmin)} - ideal-gas model accuracy is degraded.")
    if math.isfinite(L.Vmax) and s["V"] > L.Vmax:
        w["V"] = 2
        w["texts"].append(f"ALARM: volume {fv(s['V'])} exceeds the limit of {fv(L.Vmax)}.")
    if math.isfinite(L.Vmin) and s["V"] < L.Vmin:
        w["V"] = 2
        w["texts"].append(f"ALARM: volume {fv(s['V'])} is below the limit of {fv(L.Vmin)}.")
    if s["mode"] < 0:
        w["V"] = max(w["V"], 1)
        w["texts"].append("Note: piston is resting on the LOWER stop (constant volume, pressure below lift-off).")
    elif s["mode"] > 0:
        w["V"] = max(w["V"], 1)
        w["texts"].append("Note: piston is resting on the UPPER stop (constant volume).")
    if pd.is_water(p) and s["phase"] == W.MIXTURE:
        w["texts"].append(f"Note: liquid-vapor mixture - quality x = {s['quality']:.3f}, T held at Tsat = {ft(s['T'])}.")
    if s["engaged"]:
        w["texts"].append(f"Note: spring engaged - compressed {U.s('L', s['x'] - p.xs, 2)}, force {U.s('F', s['Fspring'], 0)}.")
    if sim.n >= 2:
        b = eb.compute(sim)
        if b["closureError"] > 1e-3:
            w["E"] = 2
            w["texts"].append(f"ALARM: energy-balance error {b['closureError']:.1e} exceeds 1e-3.")
        elif b["closureError"] > 1e-6:
            w["E"] = 1
            w["texts"].append(f"Caution: energy-balance error {b['closureError']:.1e} exceeds 1e-6.")
    msg = {
        "invalid_low": "INVALID: temperature fell below the validity floor of the fluid model - run stopped.",
        "invalid_high": "INVALID: temperature or pressure exceeded the validity ceiling of the fluid model - run stopped.",
        "stalled": "SOLVER: integration stalled - reset the run.",
        "solver_error": "SOLVER: numerical failure - reset the run.",
        "invalid_initial": "INVALID: initial conditions are not physically consistent.",
    }
    if sim.status in msg:
        w["S"] = 2
        w["texts"].append(msg[sim.status])
    return w


def compute(sim):
    """Performance indicators of the run so far."""
    p, h, L = sim.p, sim.hist(), sim.p.limits
    ind = {"tOp": float(h["t"][-1])}
    dQh = np.diff(h["Qh"])
    ind["Eheat"] = float(np.sum(np.maximum(dQh, 0)))
    ind["Ecool"] = float(abs(np.sum(np.minimum(dQh, 0))))
    ind["Qnet"] = float(h["Qnet"][-1])
    ind["Wb"] = float(h["Wb"][-1])
    ind["Wuseful"] = float(h["WL"][-1] + p.mp * p.g * (h["x"][-1] - p.x0) + h["Es"][-1] - h["Es"][0])
    ind["etaTh"] = ind["Wuseful"] / ind["Eheat"] if ind["Eheat"] > 1e-9 else float("nan")
    ind["Pmax"], ind["Pmin"] = float(h["P"].max()), float(h["P"].min())
    ind["Tmax"], ind["Tmin"] = float(h["T"].max()), float(h["T"].min())
    ind["Vmax"], ind["Vmin"] = float(h["V"].max()), float(h["V"].min())

    viol = np.zeros(len(h["t"]), dtype=bool)
    if math.isfinite(L.Pmax): viol |= h["P"] > L.Pmax
    if math.isfinite(L.Tmax): viol |= h["T"] > L.Tmax
    if math.isfinite(L.Tmin): viol |= h["T"] < L.Tmin
    if math.isfinite(L.Vmax): viol |= h["V"] > L.Vmax
    if math.isfinite(L.Vmin): viol |= h["V"] < L.Vmin
    if len(h["t"]) > 1 and h["t"][-1] > 0:
        dt = np.diff(h["t"])
        ind["fracViol"] = float(np.sum(dt[viol[1:]]) / h["t"][-1])
    else:
        ind["fracViol"] = 0.0
    ind["complianceIndex"] = 100 * (1 - min(max(ind["fracViol"], 0), 1))

    Wabs = float(np.sum(np.abs(np.diff(h["Wb"]))))
    ind["Sgen"] = float(h["Sg"][-1] - h["Sg"][0])
    ind["Wlost"] = p.Tamb * ind["Sgen"]
    ind["lostFrac"] = ind["Wlost"] / Wabs if Wabs > 1e-9 else 0.0
    ind["reversibilityIndex"] = 100 * min(max(1 - ind["lostFrac"] / 0.15, 0), 1)
    ind["stabilityIndex"] = ind["reversibilityIndex"]

    b = eb.compute(sim)
    ind["balance"] = b
    ind["conservationIndex"] = 100 * min(max(1 - b["closureError"] / 1e-3, 0), 1)
    ind["qualityIndex"] = float(np.mean([ind["complianceIndex"], ind["reversibilityIndex"], ind["conservationIndex"]]))
    md = h["mode"]
    ind["nContacts"] = int(np.sum((md[1:] != 0) & (md[1:] != md[:-1])))
    ind["springEngaged"] = bool(np.any(h["Fs"] > 0))
    return ind


RO_TIPS = {
    "t": "Simulated time since the run started (seconds).",
    "piston": "What the piston is doing: free, resting on the LOWER or UPPER stop, or pushing the spring.",
    "phase": "Water only: compressed liquid, saturated liquid, liquid-vapor mixture, saturated vapor or superheated vapor.",
    "xq": "Water only: quality x, the mass fraction that is vapor (0 = all liquid, 1 = all vapor).",
    "P": "Pressure of the fluid (force per area on the piston).",
    "Pext": "Pressure that the atmosphere, piston weight and external load alone would exert: P_ext = P_atm + (m_p g + F)/A. "
            "A free piston settles at P = P_ext; with the spring touching, P is higher.",
    "T": "Temperature of the fluid. For water in the mixture region this equals T_sat and stays put while the water boils.",
    "V": "Volume of the fluid: cylinder area times piston height, V = A x.",
    "x": "Piston height above the bottom of the cylinder, V = A x.",
    "m": "Mass of the fluid in the cylinder; it never changes (closed system).",
    "Tsat": "Water only: boiling temperature at the present pressure.",
    "v": "Specific volume v = V/m, the volume per kilogram (the inverse of density).",
    "h": "Specific enthalpy h = u + P v, energy per kilogram including the flow-work term. For a gas it is c_p T (zero at 0 K).",
    "dU": "Change of the fluid's internal energy since t = 0. For a gas, m c_v (T - T0).",
    "Q": "Net heat added to the fluid since t = 0 (heater plus wall exchange; negative = heat removed).",
    "Wb": "Boundary work done BY the fluid on the piston since t = 0: integral of P dV (negative = work done on the fluid).",
    "Wl": "The part of that work that went into lifting the external load (force times distance).",
    "Fs": "Present force of the spring on the piston, F_s = k_s (x - x_s). Zero if no spring is used.",
    "Es": "Energy stored in the spring, 1/2 k_s (x - x_s)^2. Zero if no spring is used.",
    "dS": "Entropy change of the fluid since t = 0. Heating raises it; a sudden load change raises it even without heat.",
    "e1": "How closely the numerical result obeys the first law, dU = Q - W (relative; 1e-15 is perfect, below 1e-6 is fine).",
    "e2": "How closely the boundary work equals the work absorbed by atmosphere, weight, load and spring.",
}


def readout_items(sim, U=SI):
    """Every read-out variable as (tip key, display line). Variables that do not apply are shown as n/a."""
    s, p = sim.snapshot(), sim.p
    state = {pd.LO: "on LOWER stop", pd.HI: "on UPPER stop", pd.SPR: "pushing the spring"}.get(s["reg"], "free")
    w = pd.is_water(p)
    mu = U.sel["m"]
    na = lambda why: f"n/a ({why})"  # noqa: E731
    it = [("t", f"t      = {s['t']:9.2f} s"), ("piston", f"piston : {state}")]
    if w:
        it.append(("phase", f"phase  : {W.PHASE_NAMES[s['phase']]}"))
        mix = s["phase"] in (W.MIXTURE, W.SATLIQ, W.SATVAP)
        it.append(("xq", f"x (quality) = {s['quality']:.4f}" if mix else "x (quality) = " + na("single phase")))
    else:
        it += [("phase", "phase  : " + na("water only")), ("xq", "x (quality) = " + na("water only"))]
    it += [
        ("P", f"P      = {U.n('P', s['P'], 2):>10s} {U.lab('P')}"),
        ("Pext", f"P_ext  = {U.n('P', s['Pext'], 2):>10s} {U.lab('P')} (load only)"),
        ("T", f"T      = {U.n('T', s['T'], 2):>10s} {U.lab('T')}" + (f" ({s['T']:.2f} K)" if U.sel["T"] != "K" else "")),
        ("V", f"V      = {U.n('V', s['V'], 4):>10s} {U.lab('V')}"),
        ("x", f"x      = {U.n('L', s['x'], 4):>10s} {U.lab('L')}"),
        ("m", f"m      = {U.n('m', p.m, 4):>10s} {mu} ({p.gas_name})"),
    ]
    if w:
        it += [("Tsat", f"T_sat  = {U.n('T', W.Tsat(s['P']), 2):>10s} {U.lab('T')} (at this P)"),
               ("v", f"v      = {U.n('v', s['v'], 5):>10s} {U.lab('v')}"),
               ("h", f"h      = {U.n('e', s['h'], 2):>10s} {U.lab('e')}")]
    else:
        it += [("Tsat", "T_sat  : " + na("water only")),
               ("v", f"v      = {U.n('v', s['V'] / p.m, 5):>10s} {U.lab('v')}"),
               ("h", f"h      = {U.n('e', p.cp * s['T'], 2):>10s} {U.lab('e')} (c_p T)")]
    it += [
        ("dU", f"U-U0   = {U.n('E', s['dU'], 2, True):>10s} {U.lab('E')}"),
        ("Q", f"Q net  = {U.n('E', s['Qnet'], 2, True):>10s} {U.lab('E')}"),
        ("Wb", f"Wb     = {U.n('E', s['Wb'], 2, True):>10s} {U.lab('E')}"),
        ("Wl", f"Wload  = {U.n('E', s['Wload'], 2, True):>10s} {U.lab('E')}"),
    ]
    if p.spring_on:
        it += [("Fs", f"F_spr  = {U.n('F', s['Fspring'], 1):>10s} {U.lab('F')}"), ("Es", f"E_spr  = {U.n('E', s['Espring'], 2):>10s} {U.lab('E')}")]
    else:
        it += [("Fs", "F_spr  : " + na("no spring")), ("Es", "E_spr  : " + na("no spring"))]
    it.append(("dS", f"S-S0   = {U.n('S', s['dS'], 4, True):>10s} {U.lab('S')}"))
    if sim.n >= 2:
        b = eb.compute(sim)
        it += [("e1", f"1st-law err  = {b['relFirstLaw']:.1e}"), ("e2", f"Work-bal err = {b['relMech']:.1e}")]
    else:
        it += [("e1", "1st-law err  : n/a (needs a run)"), ("e2", "Work-bal err : n/a (needs a run)")]
    return it


def readout_lines(sim, U=SI):
    """Property read-out block as plain text lines (numbers in the units of U)."""
    return [line for _, line in readout_items(sim, U)]


def report_text(sim, ind, mission=None, info=None, score=None, U=SI):
    """Human-readable performance report (list of lines)."""
    lines = []
    if mission is not None:
        lines.append(f"MISSION: {mission['name']}")
        if info is not None:
            lines.append(f"RESULT : {info['state'].upper()}")
            if info["message"]:
                lines.append("         " + info["message"])
        lines.append("")
    else:
        lines += ["FREE-PLAY RUN - PERFORMANCE FEEDBACK", ""]
    b = ind["balance"]
    lines += [
        "OPERATING SUMMARY",
        f"  Operating time              : {ind['tOp']:.2f} s",
        f"  Peak pressure / temperature : {U.s('P', ind['Pmax'], 1)} / {U.s('T', ind['Tmax'], 1)}",
        f"  Volume range                : {U.n('V', ind['Vmin'], 3)} - {U.s('V', ind['Vmax'], 3)}",
        f"  Heater energy consumed      : {U.s('E', ind['Eheat'], 2)}",
        f"  Energy removed by cooler    : {U.s('E', ind['Ecool'], 2)}",
        f"  Boundary work by the fluid  : {U.s('E', ind['Wb'], 2)}",
        f"  Useful work (load + weight) : {U.s('E', ind['Wuseful'], 2)}",
    ]
    if math.isnan(ind["etaTh"]):
        lines.append("  Thermal efficiency          : n/a (no heat input)")
    else:
        lines.append(f"  Thermal efficiency          : {100*ind['etaTh']:.2f} %  (useful work / heater energy)")
    lines += [
        f"  Spring energy stored        : {U.s('E', b['dEs'], 3)}",
        f"  Entropy generated (sudden load changes): {U.s('S', ind['Sgen'], 5)}  (lost work {U.s('E', ind['Wlost'], 3)})",
        f"  Times the piston reached a stop : {ind['nContacts']}",
        "",
        "ENGINEERING INDICATORS (0-100)",
        f"  Operating-limit compliance  : {ind['complianceIndex']:5.1f}   ({100*ind['fracViol']:.1f} % of time outside limits)",
        f"  Process reversibility       : {ind['reversibilityIndex']:5.1f}   (lost work {100*ind['lostFrac']:.1f} % of boundary work)",
        f"  Conservation accuracy       : {ind['conservationIndex']:5.1f}   (closure error {b['closureError']:.2e})",
        f"  Operating-quality index     : {ind['qualityIndex']:5.1f}   (mean of the three)",
    ]
    if score is not None:
        lines += ["", "MISSION SCORE (weighted engineering criteria)"]
        for nm, v, w, note in zip(score["names"], score["values"], score["weights"], score["notes"]):
            lines.append(f"  {nm:<28s} : {v:5.1f}  x weight {100*w:2.0f}%   {note}")
        lines.append(f"  TOTAL SCORE                  : {score['total']:5.1f} / 100")
        if info["state"] != "success":
            lines.append("  (mission failed: total score set to 0)")
    w = limit_warnings(sim, U)
    lines.append("")
    if not w["texts"]:
        lines.append("No operating-limit warnings at the end of the run.")
    else:
        lines.append("WARNINGS AT END OF RUN")
        lines += ["  " + t for t in w["texts"]]
    if sim.event_log:
        lines += ["", "EVENT LOG (last 8)"]
        lines += [f"  t = {t:7.3f} s  {txt}" for t, txt in sim.event_texts(U)[-8:]]
    return lines
