# Deep Sea Explorer - a Virtual Thermodynamics Laboratory (AME 310)

A survival-horror submarine game in the Mariana Trench whose rules are real engineering thermodynamics. You descend six voyages,
spend your sample money on upgrades, and keep the sub alive with a closed-system piston-cylinder model, an oxygen compressor,
a cabin heat balance and external water pressure. Python + Streamlit shell; the game itself is a WebGL "pre-rendered pictures bent
by shaders" engine in the style of the Five Nights at Freddy's games (the pictures are 2D renders, warped into a room by a shader).

## Run (Windows)
1. Install Python from python.org (tick "Add Python to PATH").
2. Extract the zip, open the folder, double-click `RUN_ME.bat` (first start installs the packages; needs internet).
3. Your browser opens the game menu. (Manual: `pip install -r requirements.txt`, then `streamlit run app.py`.)
4. Click the picture once when the game opens (browsers only allow sound after a click). Headphones recommended.
5. Command-line tools (optional): `python make_report.py` (hand-verification PDF), `python make_source_pdf.py` (all source code PDF),
   `python tools/check_js_vs_python.py` (game physics vs the course Python model; needs Node.js).

## Main menu
NEW GAME / CONTINUE / FREE PLAY / EXTRAS, a book (TUTORIAL), a keyboard (KEYBINDS) and a gear (SETTINGS). The menu has its own music, and the
buttons tick when you hover them and click when pressed (the sound starts with your first click, a browser rule).
- **Voyage mode (New Game / Continue):** six voyages, each deeper. In the Marine Facility click the lettered hotspots on the submersible, buy upgrades
  (three install slots per component; sell for 60 %; refund this visit). Every installed upgrade is **bolted onto the submersible** (its own icon, fly-in
  with weld sparks and a clank). Every component has an engineering-theory page with a live simulation. Press DESCEND and run the control room.
- **The submersible only moves while you click and HOLD the wheel** (or hold W). The Gaunt, air, temperature and ballast keep running while you stand still.
- **Dangers arrive one voyage at a time**, each with a *NEW MECHANIC UNLOCKED* card: **V1** steering, debris (a warning alarm sounds a few metres before an
  impact), pressure, scientific samples (a coin counter pops up) and the exterior lights (one fuse: blown = 0 % light); **V2** the oxygen room (click the tanks
  and valves, the screen is information only) and the Gaunt (hold the horn); **V3** the buoyancy room (the ballast gas chamber is a closed piston-cylinder: heat or cool it,
  choose the load, stay under the maximum gas pressure) and the Vigil (flash the lights with four quick taps of L); **V4** the cabin-temperature zones on the radar (the radar itself works from V1: debris, treasure, wrecks with the sonar upgrade) (hot and cold
  zones); V5 and V6 combine everything. There is no HUD bar: every level is shown on the panel that belongs to it.
- **Money:** a finished voyage pays its bonus plus the samples; dying pays only 10 % of the sample money. Upgrades are expensive. Upgrades that raise sample value exist.
- Eight different death animations (flood, implosion, no air, heat, cold, the Gaunt, the Vigil, the Null).
- **Free Play:** the same game with unlimited money, every upgrade and every theory page unlocked, no depth goal and no pressure failure. All dangers are on and get harder every
  80 s; your best time is saved.
- **Extras:** Comparison Mode, Assumptions and Equations, Hand Verification, and the original Piston Lab (sandbox) described below.
- **Keys:** hold the wheel (or W) to dive, A / D steer, Q / E or the screen edges look around, **L** exterior lights (tap 4 times to flash), Space or H horn, **F** oxygen room (left),
  **B** buoyancy room (right), Esc pause, M mute, the square button bottom right for full screen. (Keys cannot be re-assigned.)

## Game files
| File | Role |
|---|---|
| game/index.html | Page shell and styling |
| game/js/thermo.js | Piston-cylinder model (first law, force balance, regimes), cabin thermal system, oxygen compressor |
| game/js/world.js | Game rules: hold-to-move, hull fatigue, oxygen tank, buoyancy chamber, cabin temperature and zones, fuse, the Gaunt, the Vigil, the Null, sea conditions, voyage grading, payout |
| game/js/data.js | Six voyages, seven components, every upgrade, costs and effects |
| game/js/warp.js | WebGL shader that bends the flat panorama into a room, plus film grain / bloom / flicker |
| game/js/room.js, panels.js | Control, oxygen and buoyancy rooms: input, highlights, minigames; the screens drawn on the walls |
| game/js/art.js | The procedural ocean (five biomes, hot / cold zones), sample models, the Gaunt, the Vigil, the Null |
| game/js/deaths.js, parts.js | Death animations; the icon of every upgrade shown on the submersible |
| game/js/facility.js | Marine Facility (upgrade shop, drag and drop, theory modal) |
| game/js/viz.js | Animated theory demonstrations |
| game/js/audio.js, main.js, util.js | Sound, game flow, helpers |
| game/assets/ | Rendered pictures (WebP), sound effects and music (MP3), anchors.json (where each screen sits in each picture), font |
| art_source/ | C ray-marching renderer and grading script that produced the pictures |
| thermolab/game_bundle.py | Packs the game into one HTML string for Streamlit |
| thermolab/menu_ui.py, menu_audio.py, howto.py | Menu styling; menu music and button sounds; tutorial and keybind text |
| tools/ | Test scripts: bot2.js (headless balance bot), pw_new.py (browser test of the whole game), check_menu_audio.py, physics cross-check |

Sound effects and music were generated with ElevenLabs. The Anton font is under the SIL Open Font Licence (game/assets/fonts/OFL.txt).
No passwords, API keys or other secrets are in this project.

# Original piston-cylinder laboratory (Extras > Piston Lab)

## What is in the lab
The lab, Comparison Mode, Assumptions and Equations and Hand Verification are reached from EXTRAS; the Tutorial from the book icon.
- Working fluid: five gases, or WATER (steam-table properties) with phase badge, liquid/vapor cylinder drawing and T-v / P-v diagrams.
- Units button (top right): SI, Metric or English presets, or choose each unit; sliders convert automatically.
- Tutorial button in the labs: what every control does and what every read-out variable means.
- Free-Play shows the LIMITS OF THE SETUP before you start (volume range, valid temperature/pressure, allowed load range, and a forecast of what happens at the present heater and load).
- Comparison Mode draws a cylinder for Case A and one for Case B, with a time slider.
- Missions: mild disturbances now and then (small load bumps, mild cold front, small heater loss), 3 s hold, 5 % tolerance. Going past a limit shows a warning and the run continues (time outside the limits lowers the score); a large banner shows success or failure.
- Every box is collapsible (click its title). In Free-Play the LIMITS box now sits under the read-out box and changes with every setup parameter (gas mass, ideal-gas accuracy check Z, heat needed to reach the stop, ...).
- Sliders show every digit their step allows (e.g. 0.0070 m3) and have much wider ranges; operating-limit warnings follow the chosen start state. Accuracy was checked at the slider extremes against a much tighter solver (agreement better than 1e-12 relative).
- RUN UNTIL A TARGET IS REACHED (Free-Play, under the live controls): choose a property (P, T, V, Q, Wb, dU, or vapor quality for water), a value, and optionally a steady heater or load ramp. The program first checks the target against the operating limits and model range, checks that it is reachable, and repeats the trial with a much tighter solver to confirm numerical accuracy; it tells you if anything fails. The run then stops exactly at the target (located by bisection to microseconds).
- Every slider has a box beside it for typing an exact value. The read-out box lists every variable of the tutorial (n/a where it does not apply) and hovering over a line explains the variable. Saving runs A/B in Free-Play and pasting them in Comparison Mode shows a confirmation.
- SETUP has a LIFT PRESSURE slider (P_lift = P_atm + m_p g / A, linked both ways to the piston mass) and a MASSLESS PISTON checkbox (m_p = 0; locks the lift-pressure and mass sliders at P_lift = P_atm).
- Slider limits are the physical limits (positive pressure/temperature/volume/mass, the validity range of each property model and the cylinder geometry), shown in the chosen units; Mission-mode sliders keep their mission-specific ranges.
- The initial volume can be as large as 10 m3. For volumes that do not fit the standard cylinder the diameter is widened automatically (the piston starts at most 4 m high); the SETUP box says so.
- Every initial-state parameter (P0, T0, quality x0 for water, specific volume v0, volume V0, mass) has a 'Given' tick box. Un-ticked parameters are greyed out and calculated from the given ones. If the given parameters are not enough (or contradict each other) the program shows an alert and does not run.
- Ammonia was added as an IDEAL-GAS working fluid (R = 488.2 J/kg-K, cv = 1.605 kJ/kg-K) with a condensation check against its saturation pressure. A real liquid-vapor ammonia model would need a property library (e.g. CoolProp).
- When the "Run until a target" check fails, the program proposes tested values (target, ramp rate, heater power or run length) and an "Apply the recommended values" button.
- Comparison Mode can be PLAYED (Play / Pause / Restart, speed) with cylinders and curves moving together.
- Live controls sit inside a Streamlit fragment, so moving a slider re-runs only the lab panel. Wall conductance is no longer a live control.

## Files
| File | Role |
|---|---|
| app.py | Streamlit pages: menu, game, extras, settings, tutorial, lab, comparison, equations, verification |
| thermolab/gas_properties.py | Fluid properties |
| thermolab/thermo_calc.py | Thermodynamic calculations |
| thermolab/energy_balance.py | Mass and energy balances |
| thermolab/piston_dynamics.py | Piston-motion calculations, ODEs, events, initial-condition checks |
| thermolab/numerical_solver.py | Numerical solution methods (SciPy RK45 / BDF with event location) |
| thermolab/simulator.py | Simulation engine (no UI code) |
| thermolab/performance.py | Performance indicators, warnings, reports |
| thermolab/missions.py | Game mechanics and missions |
| thermolab/comparison.py | Comparison mode |
| thermolab/visualization.py | Piston animation and plots (Matplotlib) |
| thermolab/theme.py | Dark theme CSS, icons, gauges, tiles |
| thermolab/assumptions.py | Modelling assumptions and equations (LaTeX) |
| thermolab/verify.py | Hand-calculation verification cases |
| thermolab/reports.py | PDF generation |
| thermolab/water.py, water_piston.py | Water properties (IAPWS-IF97) and the water piston model |
| thermolab/units.py, tutorial.py | Unit conversion; tutorial text |
| .streamlit/config.toml | Theme and layout settings |

## Verification status
The eleven hand-verification cases (verify.py, including water boiling) pass on this exact code. Water properties use an own
implementation of IAPWS-IF97 checked against the standard's published check values. The Streamlit interface was tested by driving
app.py against a stand-in for Streamlit (all pages, free play with gas and water, units, missions, comparison, verification);
it has not been viewed in a real browser by the author. Water model range: 7-800 C, up to 16 MPa.

## Model (current version)
- Quasi-equilibrium, massless piston: P*A = Patm*A + m_p*g + F_ext + spring force. No friction of any kind.
- Optional STOPS below and/or above the piston (distance from the starting position; 0 = piston resting on it).
- Optional SPRING: in contact at start (pre-compressed) or not in contact (gap); set stiffness k. Heating lifts the piston off a lower stop, then it touches the spring, then (optionally) reaches the upper stop.
- A sudden change of the external load moves the piston instantly (constant-external-pressure process, irreversible; entropy generated is reported).
- Six missions (mission 6: stops and spring); comparison presets 1-4 include "spring" and "stops".
- Spring constant can now be set up to 20000 kN/m (later raised, see below); accuracy checked against a tight-tolerance solver (energy balance closes to ~1e-15).
- Live controls now start at zero: the heater always starts at 0 W after Reset, a change of fluid, a quick setup or a mission start. In Free play with "balance the piston automatically" ON, the External force slider is the EXTRA force on top of the balancing load, so it starts at 0 N (label shows "extra, 0 = balanced at start"). With auto-balance OFF it is the absolute force; in missions it is the actual load.
- Spring constant limit raised again to 1,000,000 kN/m (1e9 N/m, i.e. up to 1000 kN/mm); a "kN/mm" unit was added to the spring-constant unit choices. Checked at 120 kN/mm and 1000 kN/mm: energy balance closes to ~1e-15.
- "Run until a target is reached" has a new option, "Any heating or cooling rate (the program picks the heater power)", with a Heating/Cooling direction switch. Use it for problems such as "Heating until P = 1.2 MPa", "Heating until V = 2 L" or "Cooling until it reaches P2 = 1200 kPa": you only enter the end condition. The program finds a steady heater power that reaches the target in a reasonable time, runs the same limit and accuracy checks as before (phase changes on the way are handled), puts that power on the heater slider and runs. If the target is only reachable in the opposite direction, it says so. For a freely moving piston under a constant load the pressure stays constant, so a pressure target needs stops or a spring (the message says this).
- "Run until a target is reached" now has a single "Run until target" button (no separate Check/Arm steps): it checks the target in the background, starts at once if it is physically possible, and otherwise shows a notice explaining why plus verified recommended values.
- "Run until target" now ALWAYS starts. If the checks find the target is not physically possible, the run still starts and a yellow notice explains why; it then stops at the first violated limit (red message) or at the end of the run length ("target NOT reached"), or stops at the target if it happens to be reached. Also fixed: reaching the end of the run length while a target run was armed now gives a clear message.
- Auto-balance fix: when the piston STARTS pressed on a stop that is holding it (upper stop with P0 above the float pressure, or lower stop with P0 below it), the load is now 0 instead of balancing at P0, so the piston stays on the stop until the pressure reaches the float (lift) pressure P_atm + m_p g / A (+ spring). Before, the load was set so that P0 itself was the float pressure and the piston moved the moment heating/cooling began.

## Testing status (read this)
- The game page was tested in headless Chromium with software WebGL: 22 end-to-end flow checks, 21 mouse-driven functional checks, 6 new-game / save checks
  (all pass, no console errors), plus a headless bot that flies the voyages to tune difficulty.
- The JS physics matches the course Python model: `tools/check_js_vs_python.py` runs 7 piston scenarios through both (free, spring, both stops, load ramp,
  wall conduction); worst difference 0.002 K / 0.001 %. The compressor matches the isentropic relation within 0.15 %.
- The Streamlit pages were run against a stand-in for Streamlit (`tools/fake_streamlit_check.py`: every page, no errors), but Streamlit could not be installed
  where this was built, so the new menu has not been seen in a real Streamlit session. Voyage times are compressed (minutes, not hours).

## Latest additions
- **Tutorial (main menu):** an interactive tour inside the real submarine on a calm practice dive: wheel, status, pressure, lights, fuse, the Gaunt (horn), the Vigil (flash the lights), oxygen room, ballast chamber, thermal radar, sea conditions, the Null, and the facility.
- **Sea conditions** (random, rare, unlimited per voyage): hydrothermal vents, rock formations, strong currents, sediment clouds, narrow passages.
- **Voyage report card:** grade A+ to F, performance bonus.
- **The Null:** a very rare glitching fish (any voyage). The thermal radar glitches with red dots first; if it swallows the sub, make the sub heavy in the ballast chamber to be spat out.
- **Piston lab and Comparison mode:** the cylinder picture is now much larger.
- **The upgrade facility is now a real dry dock** (floor, walls, pipes, crates, lamps, cradle) instead of an empty void.
- **Voyage 6 finale:** reaching the bottom no longer ends the dive. The Null comes to the window, the lights flicker, the pressure alarm sounds and the lost expedition's captain speaks on the radio. You then choose: **The Return** (ascend; a chase to the surface with an emergency ballast blow, debris, speed currents, a proximity gauge, a Null that smashes rocks, lunges, hides and goes ahead of you) or **The Discovery** (follow the sonar to an enormous structure; the lights go out). The grade report comes after the chase.
- **Radio transmissions** from the surface organisation in every voyage, ordinary at first and increasingly suspicious.
- **Debug mode** (Extras): all voyages unlocked and unlimited money; has its own save.
- **Oxygen guide:** it no longer points back at an earlier step (for example the intake valve) while you are compressing.
- **Finale retry and replay:** if the ascent fails you can retry it from the start of the chase; you can brake (S / Down / Space) to dodge debris, at the cost of the Null gaining on you. After seeing one ending, the facility (voyage 6, or Free Play / Debug mode) has a THE FINALE button for the other one. The pressure siren now stops after about 9 s.
- **The Null redesigned:** a human mouth with teeth that opens, and ten mismatched eyes that wander, look at the sub and blink. **THE RETURN** now ends with an aftermath cutscene and a cliffhanger. The rocks it throws are slower.
- Tests: `tools/pw_finale.py` (finale, radio, debug, oxygen hint), `tools/pw_env.py` (sea conditions, the Null, report), `tools/pw_tour.py` (tutorial tour).
