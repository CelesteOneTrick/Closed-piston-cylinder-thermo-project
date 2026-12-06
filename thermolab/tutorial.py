"""Tutorial text: what every control does to the piston-cylinder, and what every variable in the read-out means.

Plain data (no Streamlit code) so the same content can be shown in a pop-up or on its own page.
All mathematics is written as LaTeX between dollar signs ($...$ inline, $$...$$ displayed), which Streamlit typesets.
"""

# (control, what it is physically, what happens when you INCREASE it, why - the physics)
CONTROLS = [
    ("External force F",
     "An extra weight pressing down on the piston (on top of the atmosphere and the piston's own weight).",
     "Pressure rises and the fluid is squeezed (volume falls). If the load is changed suddenly the piston jumps to the new "
     "equilibrium: the gas is heated by the compression ($T$ rises) and the process is irreversible (entropy is generated).",
     "Force balance on the piston (the piston is massless in the sense of quasi-equilibrium):\n\n"
     "$$P\\,A=P_{atm}\\,A+m_p\\,g+F$$\n\n"
     "so $P=P_{atm}+\\dfrac{m_p\\,g+F}{A}$. For a gas $P\\,V=m\\,R\\,T$, so a higher $P$ at the same $T$ means a smaller $V$. "
     "For a sudden change the work done on the gas is stored as internal energy:\n\n"
     "$$m\\,c_v\\,(T_2-T_1)=-W$$"),
    ("Heater (+) / cooler (-) power Q",
     "Rate $\\dot Q$ at which heat is added to (or removed from) the fluid.",
     "The fluid warms up faster. A free piston lifts ($V$ grows, $P$ constant). A piston resting on a stop keeps its volume "
     "and the pressure rises instead. With a spring, $P$ and $V$ both rise together. Cooling ($\\dot Q<0$) does the opposite.",
     "First law for the closed system:\n\n"
     "$$\\dot Q=\\frac{dU}{dt}+P\\,\\frac{dV}{dt}$$\n\n"
     "Free piston (constant $P$): $V=\\dfrac{m\\,R\\,T}{P}$, so $V$ grows in proportion to $T$ and $\\dot Q=m\\,c_p\\,\\dfrac{dT}{dt}$. "
     "On a stop (constant $V$): $P=\\dfrac{m\\,R\\,T}{V}$, so $P$ grows in proportion to $T$ and $\\dot Q=m\\,c_v\\,\\dfrac{dT}{dt}$."),
    ("Initial pressure P0",
     "The pressure $P_0$ of the fluid at $t=0$.",
     "A higher starting pressure (with 'Auto-balance load' on) needs a heavier load; for a gas it also means more mass "
     "in the same volume. For water it changes the boiling temperature.",
     "For a gas the enclosed mass is\n\n"
     "$$m=\\frac{P_0\\,V_0}{R\\,T_0}$$\n\n"
     "For water the boiling (saturation) temperature $T_{sat}$ rises with pressure "
     "(about $100\\,^{\\circ}\\mathrm{C}$ at $101\\ \\mathrm{kPa}$ and $152\\,^{\\circ}\\mathrm{C}$ at $500\\ \\mathrm{kPa}$)."),
    ("Initial temperature T0",
     "The temperature $T_0$ of the fluid at $t=0$.",
     "For a gas at fixed $P_0$ and $V_0$: a higher $T_0$ means LESS mass. For water: above $T_{sat}$ the water starts as vapor, "
     "below it starts as liquid.",
     "$$m=\\frac{P_0\\,V_0}{R\\,T_0}$$\n\n"
     "For water the phase follows from comparing $T_0$ with $T_{sat}(P_0)$: $T_0<T_{sat}$ compressed liquid, $T_0>T_{sat}$ superheated vapor."),
    ("Initial volume V0 (gases)",
     "The volume $V_0$ of the gas at $t=0$.",
     "More gas is enclosed ($m$ grows in proportion), so the same heater warms it more slowly.",
     "$$m=\\frac{P_0\\,V_0}{R\\,T_0},\\qquad \\frac{dT}{dt}=\\frac{\\dot Q}{m\\,c_v}\\ \\ \\left(\\text{or }\\frac{\\dot Q}{m\\,c_p}\\text{ at constant pressure}\\right)$$"),
    ("Water mass (water)",
     "How much water $m$ is in the cylinder.",
     "More water needs proportionally more heat to warm up, boil and superheat, and takes proportionally longer. "
     "The steam also fills a taller cylinder.",
     "Heat needed to boil the water at constant pressure, and the volume of the vapor:\n\n"
     "$$Q_{boil}=m\\,h_{fg},\\qquad V_{vapor}=m\\,v_g$$"),
    ("Piston mass m_p",
     "The mass $m_p$ of the piston itself.",
     "A heavier piston presses harder on the fluid. With 'Auto-balance load' on, the load is re-adjusted so the starting "
     "state does not change; with a manual load, a heavier piston raises the pressure.",
     "$$P=P_{atm}+\\frac{m_p\\,g+F}{A}$$"),
    ("Working fluid",
     "The gas (air, nitrogen, helium ...) or water.",
     "For the same $P_0$, $V_0$, $T_0$ and heat, gases with simple molecules (helium, argon: monatomic) warm up faster than air or "
     "carbon dioxide. Water is the only fluid here that changes phase.",
     "The heat capacity of the enclosed gas is\n\n"
     "$$m\\,c_v=\\frac{P_0\\,V_0}{T_0\\,(k-1)},\\qquad k=\\frac{c_p}{c_v}$$\n\n"
     "with $k=1.67$ for monatomic gases, $1.40$ for air and $1.29$ for $\\mathrm{CO_2}$: a larger $k$ means a smaller heat capacity, "
     "so a larger temperature rise per joule."),
    ("Lower stop",
     "A block below the piston. It can hold the piston up (distance 0 = the piston rests on it).",
     "Moving it further below the start gives the piston room to move down. While the piston rests on it the volume is "
     "constant and heating only raises the pressure, until the pressure is high enough to lift the piston off.",
     "Lift-off happens when the fluid force equals the downward load:\n\n"
     "$$P\\,A=P_{atm}\\,A+m_p\\,g+F\\ (+\\,F_s)$$\n\n"
     "Until then the volume is constant and, for a gas, $\\dfrac{P_2}{P_1}=\\dfrac{T_2}{T_1}$."),
    ("Upper stop",
     "A block above the piston that limits how far it can rise.",
     "A far-away stop never matters; a close one is reached quickly. After the piston touches it the volume is constant again "
     "and further heating raises the pressure.",
     "Free expansion at constant $P$ ends at the stop; afterwards (gas)\n\n"
     "$$P=\\frac{m\\,R\\,T}{V_{stop}}$$"),
    ("Spring (in contact at start)",
     "A spring above the piston, already compressed by the amount you choose.",
     "The pressure at the start is higher (the spring pushes down too). Stiffer springs make $P$ climb faster with volume.",
     "Spring force and stored energy (compression $x-x_s$):\n\n"
     "$$F_s=k_s\\,(x-x_s),\\qquad E_s=\\tfrac12\\,k_s\\,(x-x_s)^2$$\n\n"
     "Force balance: $P\\,A=P_{atm}\\,A+m_p\\,g+F+F_s$."),
    ("Spring (not in contact: gap)",
     "A spring that the piston reaches only after rising by the gap you choose.",
     "Phase 1: the piston rises freely at constant pressure. Phase 2: it touches the spring and the pressure now rises "
     "with volume (a sloped line on the P-V diagram). A bigger gap delays phase 2; a stiffer spring makes the $P$ rise steeper.",
     "Before contact: $P=P_{atm}+\\dfrac{m_p\\,g+F}{A}$. After contact:\n\n"
     "$$P=\\frac{P_{atm}\\,A+m_p\\,g+F+k_s\\,(x-x_s)}{A}$$\n\n"
     "Heat supplied $=\\Delta U+{}$work on atmosphere, weight and load $+\\ \\tfrac12\\,k_s\\,(x-x_s)^2$."),
    ("Speed",
     "How fast simulated time runs compared with the clock.",
     "Only the pace of the animation changes; the physics is the same.",
     "The solver integrates the same equations over a longer time step per frame."),
]

# (variable, meaning)  - the lines of the property read-out; the first column is typeset
READOUT = [
    ("$t$", "Simulated time since the run started (seconds)."),
    ("piston", "What the piston is doing: free, resting on the LOWER or UPPER stop, or pushing the spring."),
    ("phase", "(water) Which state the water is in: compressed liquid, saturated liquid, liquid-vapor mixture, saturated vapor "
              "or superheated vapor."),
    ("$x$ (quality)", "(water) Mass fraction that is vapor: $x=\\dfrac{m_{vapor}}{m}$. $0$ = all liquid, $1$ = all vapor."),
    ("$P$", "Pressure of the fluid (force per area on the piston)."),
    ("$P_{ext}$", "The pressure that the atmosphere, piston weight and external load alone would exert, "
                  "$P_{ext}=P_{atm}+\\dfrac{m_p g+F}{A}$ (spring not included). A free piston settles at $P=P_{ext}$; "
                  "with a spring touching, $P$ is higher than $P_{ext}$."),
    ("$T$", "Temperature of the fluid. For water inside the mixture region this equals $T_{sat}$ (it stays put while the water boils)."),
    ("$V$", "Volume of the fluid (cylinder area times piston height): $V=A\\,x$."),
    ("$x$ (position)", "Piston height above the bottom of the cylinder, $V=A\\,x$."),
    ("$m$", "Mass of the fluid in the cylinder; it never changes (closed system)."),
    ("$T_{sat}$", "(water) Boiling temperature at the present pressure."),
    ("$v$", "Specific volume $v=\\dfrac{V}{m}$, the volume per kilogram (the inverse of density). Shown for every fluid."),
    ("$h$", "Specific enthalpy $h=u+P\\,v$, energy per kilogram including the flow-work term (water: steam-table value; gases: $h=c_p\\,T$ with $h=0$ at $0\\ \\mathrm{K}$)."),
    ("$U-U_0$", "Change in the fluid's internal energy since $t=0$ (the energy stored in molecular motion and bonds). "
                "For a gas, $U-U_0=m\\,c_v\\,(T-T_0)$."),
    ("$Q_{net}$", "Net heat added to the fluid since $t=0$ (heater plus wall exchange; negative = heat removed)."),
    ("$W_b$", "Boundary work done BY the fluid on the piston since $t=0$: $W_b=\\int P\\,dV$ (negative = work done on the fluid)."),
    ("$W_{load}$", "The part of that work that went into lifting the external load (force times distance)."),
    ("$F_{spr}$", "(n/a without a spring) Present force of the spring on the piston, $F_s=k_s\\,(x-x_s)$."),
    ("$E_{spr}$", "(n/a without a spring) Energy stored in the spring, $E_s=\\tfrac12\\,k_s\\,(x-x_s)^2$."),
    ("$S-S_0$", "Entropy change of the fluid since $t=0$. Heating raises it; a sudden load change raises it even without heat."),
    ("1st-law err", "How closely the numerical result obeys the first law $\\Delta U=Q-W$ (relative; about $10^{-15}$ is perfect, "
                    "anything below $10^{-6}$ is fine)."),
    ("Work-bal err", "How closely the boundary work equals the work absorbed by atmosphere, weight, load and spring."),
]

SYMBOLS = [
    ("$\\Delta U=Q-W$", "First law for a closed system: the change in internal energy equals the heat added minus the work done by the fluid."),
    ("$W=\\int P\\,dV$", "Boundary work: pressure times the change in volume (area under the P-V curve)."),
    ("$P\\,V=m\\,R\\,T$", "Ideal-gas law (used for the gases, not for water)."),
    ("$c_v,\\ c_p$", "Specific heats at constant volume / constant pressure; $c_p=c_v+R$ for an ideal gas."),
    ("$A$", "Piston cross-section area, $A=\\dfrac{\\pi D^2}{4}$."),
    ("$P_{atm}$", "Atmospheric pressure acting on the outside of the piston ($101.325\\ \\mathrm{kPa}$)."),
    ("$S_{gen}$", "Entropy generated by an irreversible process (sudden load change). Zero for a reversible process."),
]

WATER = [
    ("Compressed (subcooled) liquid", "$T<T_{sat}(P)$: water is liquid; adding heat raises $T$. Almost incompressible."),
    ("Saturated liquid", "$T=T_{sat}(P)$ and $x=0$: the last instant before boiling starts (the 'bubble point')."),
    ("Liquid-vapor mixture", "$0<x<1$ at $T=T_{sat}(P)$. Heat goes into evaporation, not into temperature: $T$ stays constant "
                             "while $x$ grows (if the pressure is constant). Properties: "
                             "$v=v_f+x\\,v_{fg}$, $u=u_f+x\\,u_{fg}$, $h=h_f+x\\,h_{fg}$."),
    ("Saturated vapor", "$x=1$ at $T=T_{sat}(P)$: the last drop has evaporated (the 'dew point')."),
    ("Superheated vapor", "$T>T_{sat}(P)$: pure vapor; adding heat raises $T$ again, and it behaves more and more like an ideal gas."),
]

WATER_NOTE = ("Water properties come from the IAPWS-IF97 formulation (the equations behind the textbook steam tables). "
              "$u$, $h$ and $s$ are measured from saturated liquid at the triple point ($0.01\\,^{\\circ}\\mathrm{C}$), as in the tables. "
              "Model range: $7\\,^{\\circ}\\mathrm{C}$ to $800\\,^{\\circ}\\mathrm{C}$ and up to $16\\ \\mathrm{MPa}$; the lab stops if the water leaves this range.")
