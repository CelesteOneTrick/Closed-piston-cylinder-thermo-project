"""Hand-calculation verification of the simulation against thermodynamic equations.

Each record re-computes, from the textbook equations and the case inputs ONLY, the quantity
the simulation reports, then compares the two:

    rec = dict(id, title, purpose, eqs=[latex], given=[text], steps=[latex], rows=[...], plot=...)
    row = dict(label (latex), hand, sim, unit, tol, err, ok)

run_all() returns the list of records. The Streamlit page and the PDF report both use it,
so the numbers in the report are exactly those the program produces.
"""
import math
from dataclasses import replace

import numpy as np

from . import energy_balance as eb
from . import piston_dynamics as pd
from .simulator import PistonSimulator


def fill(tpl, **kw):
    """Fill @name@ tokens in a LaTeX template (avoids brace clashes with str.format)."""
    for k, v in kw.items():
        tpl = tpl.replace(f"@{k}@", str(v))
    return tpl


def row(label, hand, sim, unit, tol):
    hand, sim = float(hand), float(sim)
    err = abs(sim - hand) / abs(hand) if hand != 0 else abs(sim - hand)
    return dict(label=label, hand=hand, sim=sim, unit=unit, tol=tol, err=err, ok=bool(err <= tol))


def rec(id_, title, purpose, eqs, given, steps, rows, plot=None, note=""):
    return dict(id=id_, title=title, purpose=purpose, eqs=eqs, given=given, steps=steps, rows=rows, plot=plot, note=note)


def _event_time(sim, key):
    for t, txt in sim.event_log:
        if key in txt:
            return t
    return float("nan")


def _spring_stage(C, ks, xs, m, cv, R, Q, T0, d0=0.0):
    """Hand solution of heating against a compressed spring. Returns spring compression delta [m].

    From  Q = m cv (T - T0) + C (d - d0) + 1/2 ks (d^2 - d0^2)   with   m R T = (C + ks d)(xs + d).
    """
    a = ks * (cv / R + 0.5)
    b = (cv / R) * (C + ks * xs) + C
    c = Q + m * cv * T0 - (cv / R) * C * xs + C * d0 + 0.5 * ks * d0 ** 2
    return (-b + math.sqrt(b * b + 4 * a * c)) / (2 * a)


# ----------------------------------------------------------------------
def case_equilibrium():
    d = pd.default_params()
    sim = PistonSimulator(d); sim.run_to(10, 0.1)
    h, q = sim.hist(), sim.p
    m = q.P0 * q.V0 / (q.R * q.T0)
    Pext = pd.external_pressure(q.Fext, q)
    steps = [
        fill(r"m=\frac{P_0V_0}{R\,T_0}=\frac{@P0@\cdot @V0@}{@R@\cdot @T0@}=@m@\ \mathrm{g}",
             P0=f"{q.P0:.0f}", V0=f"{q.V0:.4f}", R=f"{q.R:.0f}", T0=f"{q.T0:.0f}", m=f"{m*1e3:.4f}"),
        fill(r"P_{\mathrm{ext}}=P_{\mathrm{atm}}+\frac{m_pg+F_{\mathrm{ext}}}{A}=@Pa@+\frac{@w@+@F@}{@A@}=@Pe@\ \mathrm{kPa}",
             Pa=f"{q.Patm:.0f}", w=f"{q.mp*q.g:.2f}", F=f"{q.Fext:.2f}", A=f"{q.A:.6f}", Pe=f"{Pext/1e3:.3f}"),
    ]
    rows = [row(r"P\ (t=10\,\mathrm{s})", Pext / 1e3, h["P"][-1] / 1e3, "kPa", 1e-9),
            row(r"V\ (t=10\,\mathrm{s})", q.V0 * 1e3, h["V"][-1] * 1e3, "L", 1e-9),
            row(r"T\ (t=10\,\mathrm{s})", q.T0, h["T"][-1], "K", 1e-9),
            row(r"\frac{PV}{RT}\ \mathrm{(mass)}", m * 1e3, q.P0 * h["V"][-1] / (q.R * h["T"][-1]) * 1e3, "g", 1e-9)]
    return rec("V1", "Initial state and static equilibrium",
               "With the load balanced to P0 the piston must stay at rest and the gas mass must follow from the ideal-gas law.",
               [r"m=\frac{P_0V_0}{R\,T_0}", r"P_{\mathrm{ext}}=P_{\mathrm{atm}}+\frac{m_pg+F_{\mathrm{ext}}}{A}"],
               [f"Air, P0 = {q.P0/1e3:.0f} kPa, T0 = {q.T0:.0f} K, V0 = {q.V0*1e3:.1f} L, m_p = {q.mp:.0f} kg, no heating, 10 s"],
               steps, rows)


def case_sudden_load():
    d = pd.default_params()
    sim = PistonSimulator(d); sim.run_to(1.0, 0.1)
    dF = 2000.0
    sim.set_live(0.0, d.Fext + dF, 0.0); sim.run_to(3.0, 0.1)
    h, q = sim.hist(), sim.p
    P1, V1, T1 = d.P0, d.V0, d.T0
    Pe = pd.external_pressure(d.Fext + dF, q)
    T2 = T1 * (q.cv + q.R * Pe / P1) / q.cp
    V2 = q.m * q.R * T2 / Pe
    W = Pe * (V2 - V1)
    dS = q.m * (q.cp * math.log(T2 / T1) - q.R * math.log(Pe / P1))
    steps = [
        fill(r"P_{\mathrm{ext}}=P_{\mathrm{atm}}+\frac{m_pg+F_{\mathrm{ext}}}{A}=@Pe@\ \mathrm{kPa}", Pe=f"{Pe/1e3:.3f}"),
        fill(r"T_2=T_1\,\frac{c_v+R\,P_{\mathrm{ext}}/P_1}{c_p}=@T1@\cdot\frac{@cv@+@R@\cdot @r@}{@cp@}=@T2@\ \mathrm{K}",
             T1=f"{T1:.0f}", cv=f"{q.cv:.0f}", R=f"{q.R:.0f}", r=f"{Pe/P1:.4f}", cp=f"{q.cp:.0f}", T2=f"{T2:.3f}"),
        fill(r"V_2=\frac{m\,R\,T_2}{P_{\mathrm{ext}}}=@V2@\ \mathrm{L},\qquad W=P_{\mathrm{ext}}\left(V_2-V_1\right)=@W@\ \mathrm{J}",
             V2=f"{V2*1e3:.4f}", W=f"{W:.3f}"),
        fill(r"S_{\mathrm{gen}}=m\left[c_p\ln\frac{T_2}{T_1}-R\ln\frac{P_2}{P_1}\right]=@S@\ \mathrm{J/K}", S=f"{dS:.5f}"),
    ]
    rows = [row(r"T_2", T2, h["T"][-1], "K", 1e-9), row(r"V_2", V2 * 1e3, h["V"][-1] * 1e3, "L", 1e-9),
            row(r"P_2", Pe / 1e3, h["P"][-1] / 1e3, "kPa", 1e-9), row(r"W_b", W, h["Wb"][-1], "J", 1e-9),
            row(r"S_{\mathrm{gen}}", dS, h["Sg"][-1], "J/K", 1e-6)]
    return rec("V2", "Sudden load increase (constant external pressure)",
               "An abrupt change of the load is the textbook irreversible constant-external-pressure compression: the piston "
               "reaches P2 = P_ext at once and the first law fixes T2.",
               [r"m\,c_v\left(T_2-T_1\right)=-P_{\mathrm{ext}}\left(V_2-V_1\right),\qquad P_2=P_{\mathrm{ext}}",
                r"T_2=T_1\,\frac{c_v+R\,P_{\mathrm{ext}}/P_1}{c_p}",
                r"S_{\mathrm{gen}}=m\left[c_p\ln\frac{T_2}{T_1}-R\ln\frac{P_2}{P_1}\right]"],
               [f"Air, balanced start (200 kPa, 300 K, 5 L), load raised by {dF:.0f} N at t = 1 s, no heating, adiabatic"],
               steps, rows,
               note=f"The temperature rises to {T2:.1f} K, more than the {T1*(Pe/P1)**((q.k-1)/q.k):.1f} K of a reversible "
                    "(isentropic) compression to the same pressure, because the work is done at the full external pressure.")


def case_isobaric():
    d = pd.default_params()
    p = replace(d, Qdot=50.0)
    sim = PistonSimulator(p); sim.run_to(30, 0.1)
    h, q = sim.hist(), sim.p; t = h["t"][-1]
    Tan = q.T0 + 50.0 * t / (q.m * q.cp); Van = q.V0 * Tan / q.T0
    W = q.P0 * (Van - q.V0); Q = q.m * q.cp * (Tan - q.T0)
    steps = [fill(r"T_2=T_0+\frac{\dot{Q}\,t}{m\,c_p}=@T0@+\frac{@Q@\cdot @t@}{@m@\cdot @cp@}=@T@\ \mathrm{K}",
                  T0=f"{q.T0:.0f}", Q="50", t=f"{t:.0f}", m=f"{q.m:.5f}", cp=f"{q.cp:.0f}", T=f"{Tan:.3f}"),
             fill(r"V_2=V_0\frac{T_2}{T_0}=@V0@\cdot\frac{@T@}{@T0@}=@V@\ \mathrm{L}",
                  V0=f"{q.V0*1e3:.3f}", T=f"{Tan:.3f}", T0=f"{q.T0:.0f}", V=f"{Van*1e3:.4f}"),
             fill(r"W=P_0\left(V_2-V_0\right)=@P@\cdot\left(@V2@-@V0@\right)\cdot 10^{-3}=@W@\ \mathrm{J}",
                  P=f"{q.P0:.0f}", V2=f"{Van*1e3:.4f}", V0=f"{q.V0*1e3:.3f}", W=f"{W:.2f}"),
             fill(r"Q=m\,c_p\,\Delta T=@m@\cdot @cp@\cdot @dT@=@Q@\ \mathrm{J}",
                  m=f"{q.m:.5f}", cp=f"{q.cp:.0f}", dT=f"{Tan-q.T0:.3f}", Q=f"{Q:.2f}")]
    rows = [row(r"T_2", Tan, h["T"][-1], "K", 1e-8), row(r"V_2", Van * 1e3, h["V"][-1] * 1e3, "L", 1e-8),
            row(r"P_2", q.P0 / 1e3, h["P"][-1] / 1e3, "kPa", 1e-8),
            row(r"W_b", W, h["Wb"][-1], "J", 1e-8), row(r"Q", Q, h["Qh"][-1], "J", 1e-9),
            row(r"\Delta U=Q-W_b\ \mathrm{vs}\ m\,c_v\Delta T", q.m * q.cv * (Tan - q.T0), h["Qh"][-1] - h["Wb"][-1], "J", 1e-8)]
    return rec("V3", "Isobaric heating", "Slow heating of a freely moving piston under a constant load is a constant-pressure process.",
               [r"T_2=T_0+\frac{\dot{Q}\,t}{m\,c_p}", r"V_2=V_0\frac{T_2}{T_0},\qquad W=P_0\left(V_2-V_0\right)",
                r"Q=m\,c_p\left(T_2-T_1\right),\qquad \Delta U=Q-W"],
               [f"Air, balanced load, heater 50 W for {t:.0f} s, adiabatic walls, no stops, no spring"], steps, rows)


def case_isentropic():
    d = pd.default_params()
    p = pd.finalize(replace(d, V0=8e-3)); Fa = p.Fext
    sim = PistonSimulator(replace(p, FextFun=lambda t: Fa + 2000.0 * min(max(t / 20.0, 0.0), 1.0)))
    sim.run_to(30, 0.05)
    h, q = sim.hist(), sim.p
    V1, V2 = h["V"][0], h["V"][-1]
    T2 = q.T0 * (V1 / V2) ** (q.k - 1); P2 = q.P0 * (V1 / V2) ** q.k; W = q.m * q.cv * (q.T0 - T2)
    steps = [fill(r"k=\frac{c_p}{c_v}=\frac{@cp@}{@cv@}=@k@", cp=f"{q.cp:.0f}", cv=f"{q.cv:.0f}", k=f"{q.k:.4f}"),
             fill(r"T_2=T_1\left(\frac{V_1}{V_2}\right)^{k-1}=@T1@\left(\frac{@V1@}{@V2@}\right)^{@k1@}=@T2@\ \mathrm{K}",
                  T1=f"{q.T0:.0f}", V1=f"{V1*1e3:.3f}", V2=f"{V2*1e3:.4f}", k1=f"{q.k-1:.4f}", T2=f"{T2:.3f}"),
             fill(r"P_2=P_1\left(\frac{V_1}{V_2}\right)^{k}=@P1@\left(\frac{@V1@}{@V2@}\right)^{@k@}=@P2@\ \mathrm{kPa}",
                  P1=f"{q.P0/1e3:.0f}", V1=f"{V1*1e3:.3f}", V2=f"{V2*1e3:.4f}", k=f"{q.k:.4f}", P2=f"{P2/1e3:.3f}"),
             fill(r"W=m\,c_v\left(T_1-T_2\right)=@m@\cdot @cv@\cdot\left(@T1@-@T2@\right)=@W@\ \mathrm{J}",
                  m=f"{q.m:.5f}", cv=f"{q.cv:.0f}", T1=f"{q.T0:.0f}", T2=f"{T2:.3f}", W=f"{W:.3f}")]
    rows = [row(r"T_2", T2, h["T"][-1], "K", 1e-6), row(r"P_2", P2 / 1e3, h["P"][-1] / 1e3, "kPa", 1e-6),
            row(r"W_b\ \mathrm{(by\ gas)}", W, h["Wb"][-1], "J", 1e-5)]
    Vr = np.linspace(V2, V1, 100)
    pl = dict(V=h["V"] * 1e3, P=h["P"] / 1e3, Vref=Vr * 1e3, Pref=q.P0 * (V1 / Vr) ** q.k / 1e3, title="Isentropic compression")
    return rec("V4", "Adiabatic compression by a slow load ramp",
               "Smooth adiabatic compression of a uniform ideal gas must satisfy the isentropic relations.",
               [r"T_2=T_1\left(\frac{V_1}{V_2}\right)^{k-1},\qquad P_2=P_1\left(\frac{V_1}{V_2}\right)^{k}",
                r"W=m\,c_v\left(T_1-T_2\right)"],
               ["Air, V0 = 8 L, adiabatic walls, load raised by 2000 N smoothly over 20 s, 30 s"], steps, rows, pl)


def case_isothermal():
    d = pd.default_params()
    p = pd.finalize(replace(d, V0=8e-3, UA=200.0)); Fa = p.Fext
    sim = PistonSimulator(replace(p, FextFun=lambda t: Fa + 2000.0 * min(max(t / 80.0, 0.0), 1.0)))
    sim.run_to(90, 0.05)
    h, q = sim.hist(), sim.p
    P2 = pd.external_pressure(Fa + 2000.0, q); V1 = q.V0; V2 = V1 * q.P0 / P2
    W = q.m * q.R * q.T0 * math.log(V2 / V1)
    steps = [fill(r"P_2=P_{\mathrm{ext}}=@P2@\ \mathrm{kPa}\ \Rightarrow\ V_2=V_1\frac{P_1}{P_2}=@V1@\cdot\frac{@P1@}{@P2@}=@V2@\ \mathrm{L}",
                  P2=f"{P2/1e3:.3f}", V1=f"{V1*1e3:.3f}", P1=f"{q.P0/1e3:.0f}", V2=f"{V2*1e3:.4f}"),
             fill(r"W=m\,R\,T\ln\frac{V_2}{V_1}=@m@\cdot @R@\cdot @T@\cdot\ln\frac{@V2@}{@V1@}=@W@\ \mathrm{J}",
                  m=f"{q.m:.5f}", R=f"{q.R:.0f}", T=f"{q.T0:.0f}", V2=f"{V2*1e3:.4f}", V1=f"{V1*1e3:.3f}", W=f"{W:.3f}")]
    rows = [row(r"V_2", V2 * 1e3, h["V"][-1] * 1e3, "L", 2e-3), row(r"W_b", W, h["Wb"][-1], "J", 2e-3),
            row(r"Q_{\mathrm{wall}}=W_b", W, h["Qw"][-1], "J", 2e-3),
            row(r"\max|T-T_0|\ \mathrm{(must\ be\ small)}", 0.0, float(np.max(np.abs(h["T"] - q.T0))), "K", 1.0)]
    Vr = np.linspace(V2, V1, 100)
    pl = dict(V=h["V"] * 1e3, P=h["P"] / 1e3, Vref=Vr * 1e3, Pref=q.P0 * V1 / Vr / 1e3, title="Isothermal compression")
    return rec("V5", "Isothermal compression (large wall conductance)",
               "When the wall removes the heat as fast as the compression adds it, the gas stays at the ambient temperature.",
               [r"P_1V_1=P_2V_2", r"W=m\,R\,T\ln\frac{V_2}{V_1},\qquad Q=W"],
               ["Air, V0 = 8 L, UA = 200 W/K, load raised by 2000 N over 80 s, 90 s"], steps, rows, pl,
               note="The last row confirms that the gas temperature never departs from 300 K by more than 1 K (absolute difference shown).")


def case_isochoric():
    d = pd.default_params()
    p = pd.configure(d, lower_gap=0.0, upper_gap=0.2)
    p = replace(p, Qdot=60.0, Fext=pd.balancing_load(400e3, pd.finalize(p)))    # load needs 400 kPa to lift
    sim = PistonSimulator(p); sim.run_to(20, 0.1)
    h, q = sim.hist(), sim.p
    Tan = q.T0 + 60 * 20 / (q.m * q.cv); Pan = q.P0 * Tan / q.T0; Q = q.m * q.cv * (Tan - q.T0)
    steps = [fill(r"T_2=T_1+\frac{Q}{m\,c_v}=@T1@+\frac{@Q@}{@m@\cdot @cv@}=@T2@\ \mathrm{K}", T1=f"{q.T0:.0f}", Q=f"{60*20}",
                  m=f"{q.m:.5f}", cv=f"{q.cv:.0f}", T2=f"{Tan:.3f}"),
             fill(r"P_2=P_1\frac{T_2}{T_1}=@P1@\cdot\frac{@T2@}{@T1@}=@P2@\ \mathrm{kPa}", P1=f"{q.P0/1e3:.0f}", T2=f"{Tan:.3f}",
                  T1=f"{q.T0:.0f}", P2=f"{Pan/1e3:.3f}")]
    rows = [row(r"T_2", Tan, h["T"][-1], "K", 1e-8), row(r"P_2", Pan / 1e3, h["P"][-1] / 1e3, "kPa", 1e-8),
            row(r"Q=m\,c_v\Delta T", Q, h["Qh"][-1], "J", 1e-9),
            row(r"W_b\ \mathrm{(must\ be\ 0)}", 0.0, abs(h["Wb"][-1]), "J", 1e-9),
            row(r"\Delta V\ \mathrm{(must\ be\ 0)}", 0.0, abs(h["V"][-1] - h["V"][0]) * 1e3, "L", 1e-9)]
    return rec("V6", "Piston resting on the lower stop: isochoric heating",
               "While the piston is held by the lower stop (pressure still below the lift-off pressure) the volume is constant.",
               [r"\frac{P_2}{P_1}=\frac{T_2}{T_1},\qquad W=0", r"Q=m\,c_v\left(T_2-T_1\right)"],
               ["Air, lower stop at the starting height, load needs 400 kPa to lift the piston, heater 60 W for 20 s"], steps, rows,
               note="Work and volume change must be exactly zero; for rows whose hand value is zero the error column shows the absolute difference.")


def _staged_setup(t_end):
    d = pd.default_params()
    p = pd.configure(d, lower_gap=0.0, upper_gap=0.15, spring="gap", ks=20e3, spring_offset=0.06)
    p = pd.finalize(p)
    p.Fext = pd.balancing_load(300e3, p)
    p.Qdot = 300.0
    sim = PistonSimulator(p); sim.run_to(t_end, 0.25)
    return sim


def case_lift_spring():
    sim = _staged_setup(12.0)
    h, q = sim.hist(), sim.p
    Q = q.Qdot
    C = pd.load_base(q.Fext, q); xs = q.xs; x1 = q.x0
    Plift = C / q.A
    Tlift = q.T0 * Plift / q.P0; Q1 = q.m * q.cv * (Tlift - q.T0)
    Vc = q.A * xs; Tc = Plift * Vc / (q.m * q.R); Q2 = q.m * q.cp * (Tc - Tlift)
    t1, t2 = Q1 / Q, (Q1 + Q2) / Q
    Qtot = Q * h["t"][-1]
    dl = _spring_stage(C, q.ks, xs, q.m, q.cv, q.R, Qtot - Q1 - Q2, Tc)
    x = xs + dl; V = q.A * x; P = (C + q.ks * dl) / q.A; T = P * V / (q.m * q.R)
    Wb = C * (x - x1) + 0.5 * q.ks * dl ** 2
    steps = [
        fill(r"P_{\mathrm{lift}}=\frac{C}{A}=\frac{P_{\mathrm{atm}}A+m_pg+F_{\mathrm{ext}}}{A}=@P@\ \mathrm{kPa},\qquad T_{\mathrm{lift}}=T_0\frac{P_{\mathrm{lift}}}{P_0}=@T@\ \mathrm{K}",
             P=f"{Plift/1e3:.3f}", T=f"{Tlift:.3f}"),
        fill(r"Q_1=m\,c_v\left(T_{\mathrm{lift}}-T_0\right)=@Q1@\ \mathrm{J}\ \Rightarrow\ t_{\mathrm{lift}}=\frac{Q_1}{\dot{Q}}=@t1@\ \mathrm{s}", Q1=f"{Q1:.2f}", t1=f"{t1:.4f}"),
        fill(r"T_c=\frac{P_{\mathrm{lift}}V_c}{m\,R}=@Tc@\ \mathrm{K},\quad Q_2=m\,c_p\left(T_c-T_{\mathrm{lift}}\right)=@Q2@\ \mathrm{J}",
             Tc=f"{Tc:.3f}", Q2=f"{Q2:.2f}"),
        fill(r"t_{\mathrm{contact}}=\frac{Q_1+Q_2}{\dot{Q}}=@t2@\ \mathrm{s}", t2=f"{t2:.4f}"),
        fill(r"a\,\delta^{2}+b\,\delta-\left(Q-Q_1-Q_2\right)=0,\quad a=k_s\left(\frac{c_v}{R}+\frac{1}{2}\right),\ b=\frac{c_v}{R}\left(C+k_sx_s\right)+C",
             ),
        fill(r"\delta=@d@\ \mathrm{mm},\quad V=A\left(x_s+\delta\right)=@V@\ \mathrm{L},\quad P=\frac{C+k_s\delta}{A}=@P@\ \mathrm{kPa},\quad T=\frac{PV}{mR}=@T@\ \mathrm{K}",
             d=f"{dl*1e3:.3f}", V=f"{V*1e3:.4f}", P=f"{P/1e3:.3f}", T=f"{T:.3f}"),
        fill(r"W_b=C\left(x-x_1\right)+\frac{1}{2}k_s\delta^{2}=@W@\ \mathrm{J}", W=f"{Wb:.3f}"),
    ]
    rows = [row(r"t_{\mathrm{lift-off}}", t1, _event_time(sim, "LIFTED OFF"), "s", 1e-5),
            row(r"t_{\mathrm{spring\ contact}}", t2, _event_time(sim, "SPRING"), "s", 1e-5),
            row(r"V\ (t=12\,\mathrm{s})", V * 1e3, h["V"][-1] * 1e3, "L", 1e-7),
            row(r"P\ (t=12\,\mathrm{s})", P / 1e3, h["P"][-1] / 1e3, "kPa", 1e-7),
            row(r"T\ (t=12\,\mathrm{s})", T, h["T"][-1], "K", 1e-7),
            row(r"W_b", Wb, h["Wb"][-1], "J", 1e-7),
            row(r"E_s=\frac{1}{2}k_s\delta^{2}", 0.5 * q.ks * dl ** 2, h["Es"][-1], "J", 1e-7)]
    Vs = [q.V0, q.V0, Vc, V]; Ps = [q.P0, Plift, Plift, P]
    pl = dict(V=h["V"] * 1e3, P=h["P"] / 1e3, Vref=np.array(Vs) * 1e3, Pref=np.array(Ps) / 1e3, title="Heating: lift-off, expansion, spring")
    return rec("V7", "Heating from a lower stop through lift-off to a spring",
               "The piston starts on the lower stop. Heating raises the pressure at constant volume until the loads are balanced, "
               "then the piston rises at constant pressure until it touches the spring, after which P rises linearly with V.",
               [r"\mathrm{Stage\ 1\ (stop):}\quad P_{\mathrm{lift}}=\frac{C}{A},\qquad Q_1=m\,c_v\left(T_{\mathrm{lift}}-T_0\right)",
                r"\mathrm{Stage\ 2\ (free):}\quad P=P_{\mathrm{lift}},\qquad Q_2=m\,c_p\left(T_c-T_{\mathrm{lift}}\right)",
                r"\mathrm{Stage\ 3\ (spring):}\quad P\,A=C+k_s\delta,\qquad Q_3=m\,c_v\Delta T+C\,\delta+\frac{1}{2}k_s\delta^{2}"],
               ["Air, 200 kPa / 300 K / 5 L, piston on the lower stop, load balances 300 kPa, spring k = 20 kN/m touching after 6 cm, "
                "heater 300 W for 12 s, adiabatic walls"], steps, rows, pl)


def case_upper_stop():
    sim = _staged_setup(30.0)
    h, q = sim.hist(), sim.p
    Q = q.Qdot
    C = pd.load_base(q.Fext, q); xs = q.xs; x1 = q.x0; xh = q.x_hi
    Plift = C / q.A
    Tlift = q.T0 * Plift / q.P0; Q1 = q.m * q.cv * (Tlift - q.T0)
    Vc = q.A * xs; Tc = Plift * Vc / (q.m * q.R); Q2 = q.m * q.cp * (Tc - Tlift)
    dh = xh - xs
    Phi = (C + q.ks * dh) / q.A; Vh = q.A * xh; Th = Phi * Vh / (q.m * q.R)
    Q3 = q.m * q.cv * (Th - Tc) + C * dh + 0.5 * q.ks * dh ** 2
    t3 = (Q1 + Q2 + Q3) / Q
    Qtot = Q * h["t"][-1]
    Tf = Th + (Qtot - Q1 - Q2 - Q3) / (q.m * q.cv); Pf = q.m * q.R * Tf / Vh
    Wb = C * (xh - x1) + 0.5 * q.ks * dh ** 2
    steps = [
        fill(r"\delta_{\max}=x_{\mathrm{hi}}-x_s=@d@\ \mathrm{cm},\quad P_{\mathrm{hi}}=\frac{C+k_s\delta_{\max}}{A}=@P@\ \mathrm{kPa},\quad T_{\mathrm{hi}}=\frac{P_{\mathrm{hi}}V_{\mathrm{hi}}}{mR}=@T@\ \mathrm{K}",
             d=f"{dh*100:.2f}", P=f"{Phi/1e3:.3f}", T=f"{Th:.3f}"),
        fill(r"Q_3=m\,c_v\left(T_{\mathrm{hi}}-T_c\right)+C\,\delta_{\max}+\frac{1}{2}k_s\delta_{\max}^{2}=@Q3@\ \mathrm{J}\ \Rightarrow\ t_{\mathrm{stop}}=\frac{Q_1+Q_2+Q_3}{\dot{Q}}=@t@\ \mathrm{s}",
             Q3=f"{Q3:.2f}", t=f"{t3:.4f}"),
        fill(r"T_f=T_{\mathrm{hi}}+\frac{Q-Q_1-Q_2-Q_3}{m\,c_v}=@T@\ \mathrm{K},\qquad P_f=\frac{m\,R\,T_f}{V_{\mathrm{hi}}}=@P@\ \mathrm{kPa}",
             T=f"{Tf:.3f}", P=f"{Pf/1e3:.3f}"),
        fill(r"W_b=C\left(x_{\mathrm{hi}}-x_1\right)+\frac{1}{2}k_s\delta_{\max}^{2}=@W@\ \mathrm{J}", W=f"{Wb:.3f}"),
    ]
    rows = [row(r"t_{\mathrm{upper\ stop}}", t3, _event_time(sim, "UPPER stop"), "s", 1e-5),
            row(r"T_f\ (t=30\,\mathrm{s})", Tf, h["T"][-1], "K", 1e-7),
            row(r"P_f\ (t=30\,\mathrm{s})", Pf / 1e3, h["P"][-1] / 1e3, "kPa", 1e-7),
            row(r"V_f=V_{\mathrm{hi}}", Vh * 1e3, h["V"][-1] * 1e3, "L", 1e-9),
            row(r"W_b", Wb, h["Wb"][-1], "J", 1e-7),
            row(r"Q=\Delta U+W_b", Qtot, q.m * q.cv * (h["T"][-1] - q.T0) + h["Wb"][-1], "J", 1e-7)]
    return rec("V8", "Heating until the piston reaches the upper stop",
               "After the spring stage the piston reaches the upper stop and further heating is again at constant volume.",
               [r"Q_3=m\,c_v\left(T_{\mathrm{hi}}-T_c\right)+C\,\delta_{\max}+\frac{1}{2}k_s\delta_{\max}^{2}",
                r"T_f=T_{\mathrm{hi}}+\frac{Q-Q_1-Q_2-Q_3}{m\,c_v},\qquad P_f=\frac{m\,R\,T_f}{V_{\mathrm{hi}}}"],
               ["Same case as V7 with the upper stop 15 cm above the start, heater 300 W for 30 s"], steps, rows)


def case_spring_contact():
    d = pd.default_params()
    p = pd.configure(replace(d, Fext=float("nan")), spring="contact", ks=20e3, spring_offset=0.05)
    p = pd.finalize(p)                                  # load balances 200 kPa with the spring already compressed 5 cm
    p.Qdot = 100.0
    sim = PistonSimulator(p); sim.run_to(20, 0.1)
    h, q = sim.hist(), sim.p
    C = pd.load_base(q.Fext, q); xs = q.xs; d0 = q.x0 - xs
    Qtot = q.Qdot * h["t"][-1]
    dl = _spring_stage(C, q.ks, xs, q.m, q.cv, q.R, Qtot, q.T0, d0)
    x = xs + dl; V = q.A * x; P = (C + q.ks * dl) / q.A; T = P * V / (q.m * q.R)
    Wb = C * (x - q.x0) + 0.5 * q.ks * (dl ** 2 - d0 ** 2)
    Es = 0.5 * q.ks * dl ** 2
    steps = [
        fill(r"C=@C@\ \mathrm{N},\quad \delta_0=@d0@\ \mathrm{cm},\quad P_0=\frac{C+k_s\delta_0}{A}=@P0@\ \mathrm{kPa}", C=f"{C:.2f}",
             d0=f"{d0*100:.1f}", P0=f"{(C + q.ks*d0)/q.A/1e3:.3f}"),
        fill(r"Q=m\,c_v\left(T-T_0\right)+C\left(\delta-\delta_0\right)+\frac{1}{2}k_s\left(\delta^{2}-\delta_0^{2}\right)\ \Rightarrow\ \delta=@d@\ \mathrm{cm}", d=f"{dl*100:.4f}"),
        fill(r"V=@V@\ \mathrm{L},\quad P=@P@\ \mathrm{kPa},\quad T=@T@\ \mathrm{K},\quad W_b=@W@\ \mathrm{J}",
             V=f"{V*1e3:.4f}", P=f"{P/1e3:.3f}", T=f"{T:.3f}", W=f"{Wb:.3f}"),
    ]
    rows = [row(r"V_f", V * 1e3, h["V"][-1] * 1e3, "L", 1e-8), row(r"P_f", P / 1e3, h["P"][-1] / 1e3, "kPa", 1e-8),
            row(r"T_f", T, h["T"][-1], "K", 1e-8), row(r"W_b", Wb, h["Wb"][-1], "J", 1e-8),
            row(r"E_s", Es, h["Es"][-1], "J", 1e-8)]
    Vr = np.linspace(q.V0, V, 50)
    Pr = (C + q.ks * (Vr / q.A - xs)) / q.A
    pl = dict(V=h["V"] * 1e3, P=h["P"] / 1e3, Vref=Vr * 1e3, Pref=Pr / 1e3, title="Heating with the spring already in contact")
    return rec("V9", "Spring initially in contact with the piston",
               "With the spring already compressed, heating expands the gas along the straight line P = (C + k_s δ)/A.",
               [r"P\,A=C+k_s\delta,\qquad C=P_{\mathrm{atm}}A+m_pg+F_{\mathrm{ext}}",
                r"Q=m\,c_v\Delta T+C\,\Delta\delta+\frac{1}{2}k_s\left(\delta^{2}-\delta_0^{2}\right)"],
               ["Air, 200 kPa / 300 K / 5 L, spring k = 20 kN/m compressed 5 cm at the start (load balances), heater 100 W for 20 s, adiabatic"],
               steps, rows, pl)


def case_cycle():
    d = pd.default_params()
    p = replace(d, UA=0.5)
    F0 = d.Fext
    sim = PistonSimulator(p); sim.output_dt = 0.02
    for k in range(15000):
        t = k * 0.02
        sim.set_live(150.0 * (t < 15), F0 + 1500.0 * (8 <= t < 30), 0.5)
        sim.step(0.02)
    h = sim.hist(); b = eb.compute(sim)
    Qh = 150.0 * 15
    steps = [fill(r"Q_h=\dot{Q}\,\Delta t=@Q@\cdot @t@=@Qh@\ \mathrm{J}", Q="150", t="15", Qh=f"{Qh:.0f}"),
             fill(r"\oint dU=0\ \Rightarrow\ W_{\mathrm{net}}=Q_h+Q_w=@Qh@+\left(@Qw@\right)=@W@\ \mathrm{J}",
                  Qh=f"{Qh:.0f}", Qw=f"{h['Qw'][-1]:.3f}", W=f"{Qh + h['Qw'][-1]:.3f}")]
    rows = [row(r"W_{\mathrm{net}}=Q_h+Q_w", Qh + h["Qw"][-1], h["Wb"][-1], "J", 1e-3),
            row(r"|T_{\mathrm{end}}-T_{\mathrm{start}}|\ \mathrm{(must\ be\ 0)}", 0.0, abs(h["T"][-1] - h["T"][0]), "K", 1e-2),
            row(r"|V_{\mathrm{end}}-V_{\mathrm{start}}|\ \mathrm{(must\ be\ 0)}", 0.0, abs(h["V"][-1] - h["V"][0]) * 1e3, "L", 1e-3),
            row(r"\mathrm{work\ balance\ residual\ (must\ be\ 0)}", 0.0, b["relMech"], "-", 1e-9)]
    return rec("V10", "Closed cycle: net heat equals net work",
               "After heating, a load increase, load removal and cooling back to the starting state, the net heat must equal the net work.",
               [r"\oint dU=0\ \Rightarrow\ Q_{\mathrm{net}}=W_{\mathrm{net}}", r"Q_h=\dot{Q}\,\Delta t"],
               ["Air, UA = 0.5 W/K, heater 150 W for 15 s, load +1500 N for 8 s < t < 30 s, 300 s total"], steps, rows,
               note="For rows whose hand value is zero the error column shows the absolute difference (in the row unit).")



def _water_params(Q):
    from . import water as wat  # noqa: F401
    p = pd.Params(gas_name="Water", D=0.05, Lmin=1e-4, Lmax=2.0, P0=500e3, T0=298.15, q0=float("nan"), m_in=0.005,
                  mp=10.0, UA=0.0, Qdot=Q, Fext=float("nan"), limits=pd.Limits(Pmax=float("nan"), Tmax=float("nan"), Tmin=float("nan")))
    return pd.finalize(p)


def case_water_boiling():
    from . import water as wat
    Q = 1000.0
    p = _water_params(Q)
    m, P = p.m, p.P0
    Ts = wat.Tsat(P); sat = wat.sat(Ts)
    h0 = wat.state_PT(P, p.T0)["h"]
    t1 = m * (sat["hf"] - h0) / Q                    # reaches saturated liquid
    t2 = m * (sat["hg"] - h0) / Q                    # reaches saturated vapor
    tm = 0.5 * (t1 + t2)
    x = (h0 + Q * tm / m - sat["hf"]) / (sat["hg"] - sat["hf"])
    v = sat["vf"] + x * (sat["vg"] - sat["vf"])
    V0 = m * wat.state_PT(P, p.T0)["v"]
    W = P * (m * v - V0)
    sim = PistonSimulator(p); sim.run_to(tm, 0.05)
    sn = sim.snapshot()
    sim2 = PistonSimulator(p); sim2.run_to(t2, 0.05); sn2 = sim2.snapshot()
    steps = [fill(r"h_1=@h@\ \mathrm{kJ/kg},\quad T_{sat}(@P@\ \mathrm{kPa})=@T@\ \mathrm{K},\quad h_f=@hf@,\ h_g=@hg@\ \mathrm{kJ/kg}",
                  h=f"{h0/1e3:.2f}", P=f"{P/1e3:.0f}", T=f"{Ts:.2f}", hf=f"{sat['hf']/1e3:.2f}", hg=f"{sat['hg']/1e3:.2f}"),
             fill(r"t_{f}=\frac{m\,(h_f-h_1)}{\dot Q}=@t1@\ \mathrm{s},\qquad t_{g}=\frac{m\,(h_g-h_1)}{\dot Q}=@t2@\ \mathrm{s}",
                  t1=f"{t1:.3f}", t2=f"{t2:.3f}"),
             fill(r"x=\frac{h-h_f}{h_{fg}}=@x@\ (t=@t@\ \mathrm{s}),\qquad V=m\,(v_f+x\,v_{fg})=@V@\ \mathrm{L}",
                  x=f"{x:.5f}", t=f"{tm:.3f}", V=f"{m*v*1e3:.5f}")]
    rows = [row(r"x\ \mathrm{(mixture)}", x, sn["quality"], "-", 1e-6),
            row(r"T=T_{sat}", Ts, sn["T"], "K", 1e-6),
            row(r"V", m * v * 1e3, sn["V"] * 1e3, "L", 1e-6),
            row(r"W_b=P\,\Delta V", W, sn["Wb"], "J", 1e-5),
            row(r"Q=m\,\Delta h\ (\mathrm{isobaric})", Q * tm, sn["Qnet"], "J", 1e-9),
            row(r"x\ \mathrm{at\ } t_g", 1.0, sn2["quality"], "-", 1e-6)]
    return rec("V11", "Water: heating, boiling at constant pressure",
               "Isobaric heating of water through compressed liquid, saturated liquid and a liquid-vapor mixture, using steam-table values.",
               [r"Q=m\,(h_2-h_1)\ \text{(constant } P)", r"x=\frac{h-h_f}{h_{fg}},\qquad v=v_f+x\,v_{fg}"],
               [f"Water, m = {m*1e3:.1f} g, P = 500 kPa (free piston), T0 = 25 C, heater 1000 W"], steps, rows)


CASES = [case_equilibrium, case_sudden_load, case_isobaric, case_isentropic, case_isothermal, case_isochoric,
         case_lift_spring, case_upper_stop, case_spring_contact, case_cycle, case_water_boiling]


def run_all(progress=None):
    out = []
    for i, f in enumerate(CASES):
        out.append(f())
        if progress:
            progress((i + 1) / len(CASES), out[-1]["title"])
    return out
