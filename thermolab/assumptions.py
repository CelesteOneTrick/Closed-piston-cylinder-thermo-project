"""Modeling assumptions, governing equations and indicator definitions.

Everything is stored as plain text plus LaTeX strings (a subset that works in both
Streamlit/KaTeX and Matplotlib mathtext), so the app and the PDF reports show the
same textbook-style equations.
"""

SYSTEM = (
    "A fixed mass $m$ of fluid (an ideal gas, or water that may change phase) is trapped in a vertical cylinder (bore $D$) under a "
    "movable piston of mass $m_p$. The piston is loaded by the atmosphere, its own weight and an operator-applied external force "
    "$F_{ext}$. A heater/cooler adds heat at a specified rate $\\dot Q_h$, and the cylinder wall may exchange heat with the ambient "
    "through a conductance $UA$ (used only inside the missions). Optionally, a lower stop and/or an upper stop limit the piston "
    "travel, and a spring above the piston (initially touching it or separated from it by a gap) pushes back once it is compressed."
)

ASSUMPTIONS = [
    ("Ideal gas", "$P\\,V=m\\,R\\,T$. Valid for the gases in the library at pressures below about $1\\ \\mathrm{MPa}$ and in the "
                  "$150$-$1000\\ \\mathrm{K}$ operating range of this laboratory."),
    ("Constant specific heats", "$c_v$ and $c_p$ are room-temperature values with $c_p=c_v+R$. The run stops as "
                                "physically invalid if $T$ leaves $50$-$3000\\ \\mathrm{K}$; operating-limit warnings appear earlier."),
    ("Closed system, no leakage", "The fluid mass is constant; mass conservation is verified on every run."),
    ("Uniform state", "Pressure and temperature are uniform in the fluid at every instant (lumped fluid)."),
    ("Quasi-equilibrium piston", "The piston is in force balance at every instant (its inertia is neglected; only its "
                                 "weight $m_p\\,g$ acts). Heating, cooling and smooth load changes are therefore quasi-equilibrium "
                                 "processes, as in the textbook treatment of piston-cylinder devices. There is no friction."),
    ("Sudden load change", "If the external force is changed abruptly, the piston moves instantly to the new equilibrium. "
                           "This is the constant-external-pressure process: the end state follows from the first law, "
                           "$m\\,c_v\\,(T_2-T_1)=-W$, and $P_2$ equals the new balancing pressure. The process is irreversible and "
                           "the entropy generated is reported."),
    ("Stops", "A stop is a rigid, frictionless limit on the piston position. While the piston rests on a stop the volume is "
              "constant (isochoric process, $dV=0$) and the stop exerts whatever reaction force is needed. A stop does no work. "
              "The piston leaves the stop when the fluid pressure reaches the value that balances the loads."),
    ("Spring", "A linear spring above the piston with constant $k_s$ touches the piston when its height reaches $x_s$. Beyond "
               "that the spring force is $F_s=k_s\\,(x-x_s)$ and it stores elastic energy $\\tfrac12\\,k_s\\,(x-x_s)^2$. The spring starts "
               "either already in contact (pre-compressed) or separated from the piston by a gap."),
    ("Heat-transfer model", "Heater/cooler power $\\dot Q_h$ is specified directly; wall heat transfer is Newtonian, "
                            "$\\dot Q_w=UA\\,(T_{amb}-T)$ ($UA=0$ means adiabatic walls)."),
    ("Energy of the fluid", "Kinetic and potential energy of the fluid are negligible; the piston has potential energy $m_p\\,g\\,x$ "
                            "and no kinetic energy (quasi-equilibrium)."),
    ("Surroundings", "Atmosphere ($101.325\\ \\mathrm{kPa}$), ambient temperature ($300\\ \\mathrm{K}$) and gravity ($9.81\\ \\mathrm{m/s^2}$) are constant "
                     "(missions may change the ambient temperature as a disturbance)."),
]

# (title, latex)
EQUATIONS = [
    ("Ideal gas and geometry", r"P=\frac{m\,R\,T}{A\,x},\qquad V=A\,x,\qquad A=\frac{\pi D^{2}}{4}"),
    ("Spring force and stored energy",
     r"F_s=k_s\left(x-x_s\right)\ \ \mathrm{for}\ x>x_s,\qquad F_s=0\ \ \mathrm{for}\ x\leq x_s,\qquad E_s=\frac{1}{2}\,k_s\left(x-x_s\right)^{2}"),
    ("Piston force balance (quasi-equilibrium)",
     r"P\,A=P_{\mathrm{atm}}\,A+m_p\,g+F_{\mathrm{ext}}+F_s"),
    ("Equivalent external pressure",
     r"P_{\mathrm{ext}}=P_{\mathrm{atm}}+\frac{m_p\,g+F_{\mathrm{ext}}}{A}"),
    ("Piston position, spring not touching",
     r"x=\frac{m\,R\,T}{C},\qquad C=P_{\mathrm{atm}}A+m_p\,g+F_{\mathrm{ext}}"),
    ("Piston position, spring compressed",
     r"k_s\,x^{2}+\left(C-k_s\,x_s\right)x-m\,R\,T=0"),
    ("Piston on a stop", r"x=x_{\mathrm{stop}},\qquad dV=0,\qquad P=\frac{m\,R\,T}{V_{\mathrm{stop}}}"),
    ("Gas energy balance (first law, closed system)",
     r"m\,c_v\,\frac{dT}{dt}=\dot{Q}_h+UA\left(T_{\mathrm{amb}}-T\right)-P\,A\,\frac{dx}{dt}"),
    ("Boundary work", r"W_b=\int P\,dV"),
    ("Internal energy (constant specific heats)", r"U-U_0=m\,c_v\left(T-T_0\right),\qquad c_p=c_v+R"),
    ("Wall heat transfer", r"\dot{Q}_w=UA\left(T_{\mathrm{amb}}-T\right)"),
    ("Sudden load change (end state)",
     r"m\,c_v\left(T_2-T_1\right)=-\left[C\left(x_2-x_1\right)+E_{s2}-E_{s1}\right],\qquad P_2A=C+F_{s2}"),
]

WATER_EQUATIONS = [
    ("Working fluid: water (IAPWS-IF97 steam-table properties, not an ideal gas)",
     r"v,\ u,\ h,\ s = f(T,P)\quad(\text{liquid and vapor regions}),\qquad u=h-Pv"),
    ("Phase of the water", r"T<T_{sat}(P):\ \text{compressed liquid};\quad 0<x<1:\ \text{mixture at }T_{sat};\quad T>T_{sat}(P):\ \text{superheated vapor}"),
    ("Quality and mixture properties",
     r"x=\frac{m_g}{m},\qquad v=v_f+x\,v_{fg},\quad u=u_f+x\,u_{fg},\quad h=h_f+x\,h_{fg}"),
    ("First law for water", r"Q=m\,(u_2-u_1)+W_b,\qquad \text{free piston (P const.): } Q=m\,(h_2-h_1)"),
    ("Boiling at constant pressure", r"Q_{boil}=m\,h_{fg}(P),\qquad t_{boil}=\frac{m\,h_{fg}}{\dot Q}"),
    ("Reference state", r"u=h=s=0\ \text{for saturated liquid at the triple point (0.01 }^{\circ}\mathrm{C})"),
]


CONSERVATION = [
    ("Gas first law", r"m\,c_v\left(T-T_0\right)=\left(Q_h+Q_w\right)-W_b"),
    ("Piston and load work balance",
     r"W_b=\Delta PE+P_{\mathrm{atm}}A\,\Delta x+W_{\mathrm{load}}+\Delta E_s"),
    ("Mass conservation", r"\frac{P\,V}{R\,T}=m_0"),
]

REFERENCE = [
    ("Isobaric heating", r"T_2=T_1+\frac{Q}{m\,c_p},\qquad W=P\left(V_2-V_1\right),\qquad Q=m\,c_p\left(T_2-T_1\right)"),
    ("Isentropic (adiabatic, reversible)",
     r"T_2=T_1\left(\frac{V_1}{V_2}\right)^{k-1},\qquad P_2=P_1\left(\frac{V_1}{V_2}\right)^{k},\qquad W=m\,c_v\left(T_1-T_2\right)"),
    ("Isothermal", r"W=m\,R\,T\,\ln\frac{V_2}{V_1},\qquad Q=W"),
    ("Isochoric (piston on a stop)", r"\frac{P_2}{P_1}=\frac{T_2}{T_1},\qquad Q=m\,c_v\left(T_2-T_1\right),\qquad W=0"),
    ("Constant external pressure (sudden load)",
     r"T_2=T_1\,\frac{c_v+R\,P_{\mathrm{ext}}/P_1}{c_p},\qquad P_2=P_{\mathrm{ext}},\qquad W=P_{\mathrm{ext}}\left(V_2-V_1\right)"),
    ("Heating against a spring",
     r"Q=m\,c_v\left(T_2-T_1\right)+C\left(x_2-x_1\right)+\frac{1}{2}\,k_s\left(x_2-x_s\right)^{2}"),
]

INDICATORS = [
    ("Thermal efficiency", r"\eta_{th}=\frac{W_{\mathrm{useful}}}{E_{\mathrm{heater}}}"),
    ("Second-law efficiency", r"\eta_{II}=\frac{\eta_{th}}{1-T_{\mathrm{amb}}/T_{\max}}"),
    ("Isentropic compression efficiency",
     r"\eta_{c}=\frac{T_{2s}-T_1}{T_2-T_1},\qquad T_{2s}=T_1\left(\frac{P_2}{P_1}\right)^{(k-1)/k}"),
    ("Entropy generated by a sudden load change",
     r"S_{\mathrm{gen}}=m\left[c_p\ln\frac{T_2}{T_1}-R\ln\frac{P_2}{P_1}\right]\geq 0"),
    ("Process reversibility index",
     r"I_{\mathrm{rev}}=100\left(1-\frac{T_{\mathrm{amb}}\,S_{\mathrm{gen}}/\sum\left|\Delta W_b\right|}{0.15}\right)"),
    ("Limit compliance", r"I_{\mathrm{comp}}=100\left(1-\frac{t_{\mathrm{outside\ limits}}}{t_{\mathrm{run}}}\right)"),
    ("Conservation accuracy", r"I_{\mathrm{cons}}=100\left(1-\frac{\epsilon_{\mathrm{closure}}}{10^{-3}}\right)"),
]

NUMERICS = (
    "The differential state is the fluid temperature (or, for water, the specific enthalpy or the quality, depending on the regime), "
    "plus work, heat and entropy accumulators. It is integrated with SciPy's adaptive Runge-Kutta methods "
    "(rtol $10^{-8}$, atol $10^{-9}$, maximum step $0.02\\ \\mathrm{s}$). The piston position "
    "comes from the force-balance equations (a closed-form expression, or the positive root of a quadratic when the spring "
    "is compressed). Terminal events locate the instants at which the piston leaves or reaches a stop, touches the spring or "
    "the water changes phase, so the change of slope never falls inside a step. A sudden load change is solved with a bracketing root finder "
    "(Brent's method) on the first-law end-state equation. The hand-verification cases demonstrate the agreement with "
    "textbook solutions."
)
