# Virtual Thermodynamics Laboratory - Closed-System Piston-Cylinder (Python / Streamlit)

## Run (Windows)
1. Install Python from python.org (tick "Add Python to PATH").
2. Extract the zip, open the folder, double-click `RUN_ME.bat` (first start installs the packages; needs internet).
3. Your browser opens the app. (Manual: `pip install -r requirements.txt`, then `streamlit run app.py`.)
4. Command-line tools (optional):
   - `python make_report.py`      - hand-verification report -> VirtualThermoLab_Verification_Report.pdf
   - `python make_source_pdf.py`  - all source code -> VirtualThermoLab_Source_Code.pdf

## What is in the app
Main menu (no sidebar) with six modules: Free-Play Lab, Mission Mode (6 missions), Comparison Mode,
Assumptions and Equations, Hand Verification (hand calculations vs simulation, PDF export), Tutorial.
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
| app.py | User-interface controls (Streamlit) only |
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
