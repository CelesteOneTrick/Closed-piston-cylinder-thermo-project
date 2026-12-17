"""Text of the Tutorial page: how to play and the physics behind the game."""

GOAL = """
You command a small research submersible in the **Mariana Trench**. There are **six voyages**, each deeper than the last
(1 200 m, 2 800 m, 4 500 m, 6 500 m, 8 500 m and the 10 900 m **Challenger Deep**). You start with **$0**.

* **Before a dive** you are in the *Marine Facility*: inspect the submersible, buy upgrades and press **DESCEND**. Every upgrade you install is
  bolted onto the submersible so you can see it.
* **During a dive** you sit in the *control room*. **The submersible only moves while you click and HOLD the wheel** (or hold W). Everything else
  (the Gaunt, air, cabin temperature, ballast) keeps running while you stand still, so you decide when to dive and when to deal with a problem.
* **Dangers are introduced one voyage at a time**, and every new minigame opens with a *NEW MECHANIC UNLOCKED* card that explains it:
  **Voyage 1** steering, debris, pressure and the exterior lights; **Voyage 2** the oxygen room and the Gaunt (horn); **Voyage 3** the buoyancy room and the
  the Vigil (flash the lights); **Voyage 4** the cabin-temperature radar. From Voyage 4 on, everything can happen at once.
* **Money** comes from the completion bonus of each voyage and from the **scientific samples** you collect (a coin counter pops up after each one).
  Dying pays only 10 % of the sample money, so farming deaths is not worth it. Upgrades are expensive; a finished voyage pays far more.
* **Free Play** (main menu) is the same game with **infinite money, every upgrade and every theory page unlocked, no depth target and no pressure limit**.
  You just survive as long as you can: the dangers keep growing and your best time is saved.
"""

CONTROL_ROOM = [
    ("Dive and steer", "Click and **hold the wheel**: the submersible moves forward and down. Move the mouse left or right of the wheel's centre to steer (or use W, A and D). "
                       "Let go and it stops. There is no sideways limit: the debris is placed to match where you are heading."),
    ("Look around", "Move the mouse to the **left or right edge** of the screen (or press Q / E, or the arrow keys). The picture bends like a real room because it is a prerendered panorama warped by a shader."),
    ("Status, depth and pressure panels", "Hull, oxygen and battery bars, the pressure dial with the hull limit, and the depth read-out. Levels live on the panel that belongs to them instead of on a HUD."),
    ("Exterior lights (L)", "One fuse feeds the lights. If it blows the light is **0 %**: click the fuse panel and repeat the pattern to fix it. Press **L** to switch the lights on and off. **Tap L four times quickly to FLASH them**, which drives off the leviathan."),
    ("Horn (Space / H)", "Click and **hold the red horn button** until the signal bar fills. It scares **the Gaunt only**. Maintenance: strike the bolts in the order shown, inside the green torque zone."),
    ("Warning alarm", "A few metres before an imminent debris impact the console beeps, the window frame flashes red and the status screen shows COLLISION and the distance."),
    ("Oxygen room (F, left)", "Click the **tanks and valves** (the screen is only information). A wrench cursor and a pulsing highlight show what to press next."),
    ("Buoyancy room (B, right)", "Heat or cool the ballast gas, choose the piston load and keep the pressure under the limit. Read the screen: it tells you whether to speed up or slow down your descent."),
    ("Wall diagram", "The piston-cylinder on the right wall of the control room is the ballast chamber. The caption under it says what it is, and a TARGET mark shows where the piston should be."),
    ("Thermal radar", "The radar works on every voyage and shows debris (red), treasure (amber) and, with the Wreck-Detection Sonar upgrade, shipwrecks. From Voyage 4 it also maps hot and cold water zones: steer into a hot zone to warm the cabin, a cold zone to cool it. Two upgrades extend its range."),
    ("Shipwrecks", "Rarely a wreck lies ahead. Steering through it pays a large treasure, but monsters are drawn to wrecks: near one the odds of the Gaunt or the Vigil go up (it is never certain)."),
    ("Sea conditions", "Randomly, and any number of times per voyage: **hydrothermal vents** heat the cabin, **rock formations** and **narrow passages** need careful steering, **currents** push the sub sideways and **sediment clouds** cut your visibility."),
    ("Voyage report", "After a successful voyage you get a grade (A+ to F) from hull left, oxygen, temperature control, collisions, discoveries and dive time, and a performance bonus on top of the completion reward."),
    ("Sea life", "Fish schools, jellyfish, mantas, whales, squid and glowing lanternfish swim by for atmosphere. They are harmless."),
    ("Pause and others", "Esc pauses, M mutes. The **?** button lists every key and replays the tutorial cards."),
]

KEYBINDS = [
    ("Click and hold the wheel, or W", "Dive. The submersible only moves while you hold."),
    ("A / D (or mouse left / right of the wheel)", "Steer while diving."),
    ("Q / E, arrow keys, or mouse at the screen edge", "Look left and right."),
    ("L", "Exterior lights on / off. Tap four times quickly to flash them."),
    ("Space or H", "Hold to sound the horn."),
    ("F", "Go to the oxygen room (left) and back."),
    ("B", "Go to the buoyancy room (right) and back."),
    ("Esc", "Pause."),
    ("M", "Mute."),
]

FAILS = [
    ("Hull integrity 0 %", "Debris hits and, deep down, fatigue from the water pressure wear the hull. Steer well and buy armour or hull upgrades. A hull collapse plays a flooding animation."),
    ("Oxygen 0 %", "Air is used steadily. Compress air into the storage tank in the oxygen room and feed it into the cabin before the oxygen runs out."),
    ("Cabin temperature out of range", "Below 10 C or above 30 C for 15 seconds is fatal (the green band is 14-26 C). Zones in the trench push the cabin hot or cold from Voyage 4."),
    ("External pressure above the hull rating", "The hull is slowly crushed, faster the deeper you are. It is a **time limit**, not a gate: every voyage can be done with the starting hull, and upgrades (stronger hull, pressure sensor) give more time at depth. (Not in Free Play.)"),
    ("The Gaunt", "A pale, shark-like silhouette cruises in, turns and winds up its jaws. Sound the horn before the strike."),
    ("The Vigil (Voyage 3+)", "A huge predator whose lure light is the first thing you see. The horn does not work on it: flash the exterior lights (tap L four times) while it is close."),
    ("The Null (any voyage, extremely rare)", "A huge, glitching fish. You know it is coming when the **thermal radar tears and shows red dots all around the sub**. It cannot be scared off: it swallows the whole sub. Inside, go to the buoyancy room and make the sub **heavy** (cool the gas) until it spits you out. Stomach acid wears the hull meanwhile."),
]

MINIGAMES = [
    ("Exterior lights (Voyage 1)",
     "One fuse feeds the lights. When it blows, the light drops to zero at once, so you cannot see debris. Click the fuse panel and repeat the breaker pattern. "
     "Fuses blow more often the longer and harder the lights run."),
    ("Oxygen compressor (Voyage 2, thermodynamics)",
     "1) open the intake valve and hold the flywheel to draw air into the cylinder; 2) close the intake: the trapped air is now a **closed system**; "
     "3) hold the flywheel to compress it and watch pressure and temperature rise; 4) open the discharge valve **only when the cylinder pressure reaches the tank pressure**, "
     "otherwise tank gas leaks back; 5) click the tank to feed the stored air to the cabin. Compressing too fast overheats the gas and wastes battery. A better cooling jacket helps."),
    ("Buoyancy control (Voyage 3, thermodynamics)",
     "The ballast tank is a **closed piston-cylinder**. Heating the gas makes it expand at constant pressure (the piston rises, the sub gets lighter); cooling makes it shrink. "
     "The screen tells you whether the descent is too fast or too slow. Move the piston to the target mark without exceeding the **maximum gas pressure**. "
     "If you do, the buoyancy system is damaged: it locks for a while and your hull takes far more fatigue damage, so it cannot be abused to speedrun."),
    ("Cabin temperature (Voyage 4)",
     "The cabin is a thermal mass that drifts toward the temperature around it. A hot vent plume or a cold current pushes it away from the 18-21 C comfort value. "
     "Use the radar to steer into the opposite kind of zone. Insulation slows the drift (a larger time constant)."),
    ("Horn repair", "Strike the bolts in a cross pattern inside the green torque zone."),
]

COMPONENTS = [
    ("A  Pressure Hull", "Collapse pressure (how deep you may go) and fatigue.", "Hydrostatic pressure; closed system of the air pocket"),
    ("B  Cabin Temperature", "Insulation, radar range, zone heating, thermostat.", "First-order heat transfer, thermal mass, time constant"),
    ("C  Oxygen Supply", "Air per stroke, cooling, battery, tank, consumption.", "Compression of a closed gas (polytropic / adiabatic), work"),
    ("D  Exterior Lighting", "Visibility range, beam width, fuse life, backup lamp, sample value.", "Inverse-square law, Beer-Lambert absorption, fuse I^2 t"),
    ("E  Acoustic Horn", "Hold time, wear per blast, how long the Gaunt stays away.", "Quarter-wave resonator f = c / 4L"),
    ("F  Maintenance", "Torque window, bolts per repair, scanner, sample arm.", "Torque and bolt preload T = K F d"),
    ("G  Buoyancy Control", "Heater power, cooling coil, maximum gas pressure, trim fins, thrusters.", "Closed-system piston-cylinder: first law, constant-pressure heating, P V = m R T"),
]

PHYSICS_INTRO = """
Everything you see in the control room is computed by the same equations as the original piston-cylinder laboratory. The cabin heat exchanger and the oxygen
compressor are literally piston-cylinders, and the simulation uses the same first-law model (quasi-equilibrium, regimes of *free piston / spring / on a stop*).
"""

PHYSICS = [
    ("Water pressure (why the hull matters)", r"P_{ext}=P_{atm}+\rho g h", "At 10 900 m the pressure is about 110 MPa. The hull collapses when P_ext reaches its collapse rating."),
    ("Closed system and the first law", r"Q-W=\Delta U,\qquad W=\int P\,dV,\qquad U=m\,c_v\,T", "No mass crosses the boundary. For an ideal gas P V = m R T."),
    ("Heat exchanger, piston free", r"Q=m\,c_p\,\Delta T\ \ (\text{constant pressure})", "The gas expands and does boundary work, so only part of the heat becomes temperature rise."),
    ("Heat exchanger, piston on the stop", r"Q=m\,c_v\,\Delta T\ \ (\text{constant volume}),\quad P=\frac{mRT}{V}", "No volume change: all the heat goes into temperature and therefore pressure."),
    ("Cabin temperature (first-order lag)", r"\tau\,\frac{dT_{cab}}{dt}=T_{eq}-T_{cab},\qquad T_{eq}=19.5+\Delta T_{event}+\Delta T_{zone}", "The cabin relaxes toward the temperature set by the water, a disturbance or a hot / cold zone. More insulation = a larger time constant tau."),
    ("Compressor stroke (closed, valves shut)", r"m c_v\frac{dT}{dt}=-P\frac{dV}{dt}+UA\,(T_{in}-T)", "Without wall cooling (UA = 0) the process is adiabatic: T2 = T1 (P2/P1)^((k-1)/k)."),
    ("Compressor discharge", r"W_{\text{delivered}}=P_{tank}\,\Delta V,\qquad W_{\text{battery}}=W/\eta", "Gas leaves at the tank pressure; the electric motor pays the work divided by its efficiency."),
    ("Buoyancy chamber (closed piston-cylinder)", r"Q-W=\Delta U,\quad P_{gas}=\frac{F_{load}+P_{atm}A}{A}", "Heating at constant pressure raises the piston (more volume, more lift); a heavier load raises the pressure. The pressure limit protects the chamber."),
    ("Lights", r"I=\frac{\eta P}{4\pi d^2}e^{-\kappa d}", "Spreading (inverse square) times absorption (Beer-Lambert)."),
    ("Horn", r"f=\frac{c}{4L}", "A tube closed at one end resonates at a quarter wavelength. Sound is about 4.4x faster in sea water."),
    ("Maintenance bolts", r"T=K\,F\,d", "Torque T needed for a preload F in a bolt of diameter d (K about 0.2)."),
]
