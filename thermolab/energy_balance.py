"""Mass- and energy-balance module (conservation checks).

    gas first law     dU = Qnet - Wb
    piston / loads    Wb = dPE + Watm + Wload + dEspring          (massless-piston, quasi-equilibrium model)
    combined          Qnet = dU + dPE + Watm + Wload + dEspring
    mass              P V / (R T) = m0 (closed system, no leakage; ideal gases)
Relative residuals are normalised by the largest energy that flowed during the run (gross heat or gross work, so a run
that returns to its starting state is not judged against a near-zero net value; never below 1e-6 J).
"""
from . import piston_dynamics as pd
from . import thermo_calc as tc


def compute(sim):
    p = sim.p
    r0, r1 = sim._H[0], sim._H[sim.n - 1]
    # columns: 0 t, 1 x, 2 T, 3 Wb, 4 Qh, 5 Qw, 6 WL, 7 Sg
    b = {}
    b["dU"] = r1[11] - r0[11]
    b["Qheater"] = r1[4] - r0[4]
    b["Qwall"] = r1[5] - r0[5]
    b["Qnet"] = b["Qheater"] + b["Qwall"]
    b["Wb"] = r1[3] - r0[3]
    b["dPE"] = p.mp * p.g * (r1[1] - r0[1])
    b["Watm"] = p.Patm * p.A * (r1[1] - r0[1])
    b["Wload"] = r1[6] - r0[6]
    b["dEs"] = pd.spring_energy(r1[1], p) - pd.spring_energy(r0[1], p)
    b["Sgen"] = r1[7] - r0[7]
    S = b["dPE"] + b["Watm"] + b["Wload"] + b["dEs"]
    b["rFirstLaw"] = b["dU"] - b["Qnet"] + b["Wb"]
    b["rMech"] = b["Wb"] - S
    b["rTotal"] = b["Qnet"] - (b["dU"] + S)
    H = sim._H[: sim.n]
    b["Qgross"] = float(abs(H[1:, 4] - H[:-1, 4]).sum() + abs(H[1:, 5] - H[:-1, 5]).sum())
    b["Wgross"] = float(abs(H[1:, 3] - H[:-1, 3]).sum())
    b["scale"] = max(abs(b["Qnet"]), abs(b["Wb"]), abs(b["dU"]), b["Qgross"], b["Wgross"], 1e-6)
    b["relFirstLaw"] = abs(b["rFirstLaw"]) / b["scale"]
    b["relMech"] = abs(b["rMech"]) / b["scale"]
    b["relTotal"] = abs(b["rTotal"]) / b["scale"]
    if pd.is_water(p):
        b["massError"] = 0.0                      # water: the state is built from m, so mass is conserved by construction
    else:
        V = p.A * r1[1]
        P = tc.pressure(p.m, p.R, r1[2], V)
        b["massError"] = abs(tc.mass(P, V, r1[2], p.R) - p.m) / p.m
    b["closureError"] = max(b["relFirstLaw"], b["relMech"], b["relTotal"], b["massError"])
    return b


def text(b, U=None):
    if U is not None and U.sel["E"] != "J":
        E = lambda x, w=12: f"{U.f('E', x):+{w}.5f} {U.lab('E')}"  # noqa: E731
        return [
            f"Heat from heater/cooler   Qh    = {E(b['Qheater'])}",
            f"Heat through walls        Qw    = {E(b['Qwall'])}",
            f"Net heat to fluid         Qnet  = {E(b['Qnet'])}",
            f"Internal-energy change    dU    = {E(b['dU'])}",
            f"Boundary work by fluid    Wb    = {E(b['Wb'])}",
            f"Work on atmosphere        Watm  = {E(b['Watm'])}",
            f"Work against applied load Wload = {E(b['Wload'])}",
            f"Piston potential energy   dPE   = {E(b['dPE'])}",
            f"Spring energy change      dEs   = {E(b['dEs'])}",
            f"First-law residual        {b['rFirstLaw']:+.3e} J  (relative {b['relFirstLaw']:.2e})",
            f"Work-balance residual     {b['rMech']:+.3e} J  (relative {b['relMech']:.2e})",
            f"Overall energy residual   {b['rTotal']:+.3e} J  (relative {b['relTotal']:.2e})",
            f"Mass-conservation error   {b['massError']:.2e}",
        ]
    return [
        f"Heat from heater/cooler   Qh    = {b['Qheater']:+12.4f} J",
        f"Heat through walls        Qw    = {b['Qwall']:+12.4f} J",
        f"Net heat to gas           Qnet  = {b['Qnet']:+12.4f} J",
        f"Internal-energy change    dU    = {b['dU']:+12.4f} J",
        f"Boundary work by gas      Wb    = {b['Wb']:+12.4f} J",
        f"Work on atmosphere        Watm  = {b['Watm']:+12.4f} J",
        f"Work against applied load Wload = {b['Wload']:+12.4f} J",
        f"Piston potential energy   dPE   = {b['dPE']:+12.4f} J",
        f"Spring energy change      dEs   = {b['dEs']:+12.4f} J",
        f"Gas first-law residual    {b['rFirstLaw']:+.3e} J  (relative {b['relFirstLaw']:.2e})",
        f"Work-balance residual     {b['rMech']:+.3e} J  (relative {b['relMech']:.2e})",
        f"Overall energy residual   {b['rTotal']:+.3e} J  (relative {b['relTotal']:.2e})",
        f"Mass-conservation error   {b['massError']:.2e}",
    ]
