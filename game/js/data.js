/* data.js - components, upgrades, engineering theory text and the six voyages. All gameplay numbers live here. */
'use strict';
const SLOTS = 3;
const RHO_W = 1025, G0 = 9.81, P_ATM = 101325;
const pExt = (h) => P_ATM + RHO_W * G0 * h;                 // external pressure [Pa] at depth h [m]
const depthAt = (P) => (P - P_ATM) / (RHO_W * G0);

// stat modifiers: each upgrade has `fx(stats)` that changes the ship stats in place
const COMPONENTS = [
  { id: 'hull', letter: 'A', name: 'Pressure Hull', short: 'HULL', color: '#d68a3c', thermo: true },
  { id: 'temp', letter: 'B', name: 'Cabin Temperature', short: 'TEMP', color: '#e0583a', thermo: true },
  { id: 'oxygen', letter: 'C', name: 'Oxygen Supply', short: 'OXYGEN', color: '#4fb8d8', thermo: true },
  { id: 'lights', letter: 'D', name: 'Exterior Lighting', short: 'LIGHTS', color: '#e8d25a', thermo: false },
  { id: 'horn', letter: 'E', name: 'Acoustic Horn', short: 'HORN', color: '#b98ae0', thermo: false },
  { id: 'maint', letter: 'F', name: 'Maintenance', short: 'MAINT', color: '#8fbf6a', thermo: false },
  { id: 'buoy', letter: 'G', name: 'Buoyancy Control', short: 'BUOYANCY', color: '#58c7b3', thermo: true },
];
const COMP = Object.fromEntries(COMPONENTS.map((c) => [c.id, c]));

const UPGRADES = [
  // ---- A. Pressure hull ----
  { id: 'h_ribs', comp: 'hull', name: 'Reinforced Ring Ribs', cost: 600, desc: 'Internal ring frames stiffen the shell against buckling.', stat: '+16 MPa collapse pressure', fx: (s) => { s.hullMax += 16; } },
  { id: 'h_steel', comp: 'hull', name: 'Thick Steel Plate', cost: 900, desc: 'A thicker wall carries the same load at lower stress. Heavier hull: -5 % descent speed.', stat: '+22 MPa, -5 % speed', fx: (s) => { s.hullMax += 22; s.speed *= 0.95; } },
  { id: 'h_ti', comp: 'hull', name: 'Titanium Ti-6Al-4V Shell', cost: 1800, desc: 'High strength-to-weight alloy used in real deep-sea submersibles.', stat: '+34 MPa collapse pressure', fx: (s) => { s.hullMax += 34; } },
  { id: 'h_cf', comp: 'hull', name: 'Carbon-Fibre Winding', cost: 1500, desc: 'Filament-wound composite: light and very strong in compression.', stat: '+28 MPa collapse pressure', fx: (s) => { s.hullMax += 28; } },
  { id: 'h_ceramic', comp: 'hull', name: 'Ceramic Composite Shell', cost: 3000, desc: 'Ceramics are extremely strong in compression. The ultimate hull for the Challenger Deep.', stat: '+42 MPa collapse pressure', fx: (s) => { s.hullMax += 42; } },
  { id: 'h_seal', comp: 'hull', name: 'Hull Sealant & Gaskets', cost: 700, desc: 'Reduces micro-leaks and fatigue damage under high pressure.', stat: '+8 MPa, fatigue damage x0.6', fx: (s) => { s.hullMax += 8; s.hullDecay *= 0.6; } },
  { id: 'h_mon', comp: 'hull', name: 'Pressure Sensor Array', cost: 500, desc: 'Strain gauges on the shell warn you early and predict how long the hull will last at your current depth.', stat: 'Early pressure alarm + CRUSH TIMER', fx: (s) => { s.pMon = true; } },
  // ---- B. Temperature regulation (cabin climate: zones on the radar push the cabin hot or cold) ----
  { id: 't_insul', comp: 'temp', name: 'Aerogel Insulation', cost: 300, desc: 'Lower thermal conductance U·A through the cabin walls: the cabin drifts more slowly toward the water temperature.', stat: 'Cabin drift slower (x1.8)', fx: (s) => { s.tauMul *= 1.8; } },
  { id: 't_radar', comp: 'temp', name: 'Extended Thermal Radar', cost: 250, desc: 'A bigger antenna sees hot and cold zones further away, so you have time to steer toward them.', stat: 'Radar range x1.6', fx: (s) => { s.zoneR *= 1.6; } },
  { id: 't_radar2', comp: 'temp', name: 'Deep-Scan Phased Array', cost: 600, desc: 'A second, phased antenna array: the radar reaches much further ahead, so debris, treasure and hot or cold water show up earlier.', stat: 'Radar range x1.5 more', fx: (s) => { s.zoneR *= 1.5; } },
  { id: 't_wreck', comp: 'temp', name: 'Wreck-Detection Sonar', cost: 500, desc: 'A low-frequency sonar picks out the hulls of shipwrecks. Wrecks hold treasure, but the Gaunt and the Vigil are drawn to them.', stat: 'Shipwrecks appear on the radar', fx: (s) => { s.wreckScan = true; } },
  { id: 't_exch', comp: 'temp', name: 'Larger Heat Exchanger', cost: 350, desc: 'More surface area between the cabin air and the water or plume outside.', stat: 'Zone heating / cooling x1.35', fx: (s) => { s.zoneGain *= 1.35; } },
  { id: 't_buffer', comp: 'temp', name: 'Phase-Change Thermal Buffer', cost: 400, desc: 'Wax panels melt and freeze at room temperature, soaking up swings.', stat: 'Temperature disturbances x0.65', fx: (s) => { s.biasMul *= 0.65; } },
  { id: 't_heater', comp: 'temp', name: 'Backup Resistive Heater', cost: 200, desc: 'A small electric heater limits how cold the cabin can ever get.', stat: 'Cold disturbances -5 C weaker', fx: (s) => { s.coldFloor += 5; } },
  { id: 't_auto', comp: 'temp', name: 'Thermostat Controller', cost: 750, desc: 'A controller works against the drift on its own: it cancels part of every temperature disturbance.', stat: 'Cancels 45 % of drift', fx: (s) => { s.autoBias = 0.45; } },
  // ---- C. Oxygen supply ----
  { id: 'o_cyl', comp: 'oxygen', name: 'Larger Intake Cylinder', cost: 600, desc: 'A bigger swept volume traps more air in every stroke.', stat: 'Air per cycle x1.4', fx: (s) => { s.compVol *= 1.4; } },
  { id: 'o_inter', comp: 'oxygen', name: 'Intercooler Fins', cost: 800, desc: 'Removes heat during compression: lower temperature, lower work.', stat: 'Cooling UA x3.5', fx: (s) => { s.compUA *= 3.5; } },
  { id: 'o_batt', comp: 'oxygen', name: 'Lithium Battery Pack', cost: 900, desc: 'More stored electrical energy for the compressor, heater and lights.', stat: 'Battery +60 %', fx: (s) => { s.battery *= 1.6; } },
  { id: 'o_scrub', comp: 'oxygen', name: 'CO2 Scrubber', cost: 700, desc: 'Removes carbon dioxide so the crew breathes more slowly.', stat: 'Oxygen use x0.7', fx: (s) => { s.o2Use *= 0.7; } },
  { id: 'o_reserve', comp: 'oxygen', name: 'Reserve Oxygen Bottle', cost: 900, desc: 'An extra bottle gives a bigger oxygen buffer.', stat: 'Oxygen capacity 125 %', fx: (s) => { s.o2Cap = 125; } },
  { id: 'o_reg', comp: 'oxygen', name: 'Pressure Regulator', cost: 1200, desc: 'A lower tank pressure means a lower compression ratio per cycle.', stat: 'Tank pressure x0.8', fx: (s) => { s.tankP *= 0.8; } },
  // ---- D. Lighting ----
  { id: 'l_led', comp: 'lights', name: 'LED Array', cost: 500, desc: 'More lumens per watt: you see debris earlier.', stat: 'Visibility range x1.3', fx: (s) => { s.lightRange *= 1.3; } },
  { id: 'l_wide', comp: 'lights', name: 'Wide-Angle Reflector', cost: 600, desc: 'A wider beam covers the sides of the window.', stat: 'Beam width x1.4', fx: (s) => { s.lightWidth *= 1.4; } },
  { id: 'l_surge', comp: 'lights', name: 'Surge Protector', cost: 500, desc: 'Clamps voltage spikes so the fuse blows less often.', stat: 'Fuse life x1.8', fx: (s) => { s.fuseLife *= 1.8; } },
  { id: 'l_backup', comp: 'lights', name: 'Backup Lamp', cost: 800, desc: 'A second lamp stays lit when the main fuse blows.', stat: 'Blown fuse leaves 35 % light', fx: (s) => { s.backupLamp = true; } },
  { id: 'l_survey', comp: 'lights', name: 'Spectral Survey Lamp', cost: 900, desc: 'Ultraviolet makes biological samples fluoresce: they are easier to spot and worth more to the labs.', stat: 'Sample value +50 %', fx: (s) => { s.sampleMul *= 1.5; } },
  { id: 'l_sink', comp: 'lights', name: 'Heat Sink Housing', cost: 700, desc: 'A cooler lamp lasts longer and wastes less power.', stat: 'Lamp power x0.7', fx: (s) => { s.lightPower *= 0.7; } },
  // ---- E. Horn ----
  { id: 'e_dia', comp: 'horn', name: 'Wide Diaphragm', cost: 500, desc: 'A larger vibrating area makes a louder, more intimidating blast.', stat: 'Hold time 1.5 s -> 1.2 s', fx: (s) => { s.hornHold -= 0.3; } },
  { id: 'e_air', comp: 'horn', name: 'Compressed-Air Reservoir', cost: 700, desc: 'A bigger air reservoir means each blast wears the horn less.', stat: 'Wear per blast x0.75', fx: (s) => { s.hornCost *= 0.75; } },
  { id: 'e_tube', comp: 'horn', name: 'Resonant Horn Tube', cost: 800, desc: 'A tuned quarter-wave tube radiates much more sound.', stat: 'Hold time x0.85', fx: (s) => { s.hornHold *= 0.85; } },
  { id: 'e_rein', comp: 'horn', name: 'Reinforced Diaphragm', cost: 600, desc: 'Titanium foil survives more blasts.', stat: 'Wear per blast x0.8', fx: (s) => { s.hornCost *= 0.8; } },
  { id: 'e_cone', comp: 'horn', name: 'Directional Horn Cone', cost: 1000, desc: 'Focused sound drives the Gaunt away for longer.', stat: 'The Gaunt stays away x1.5', fx: (s) => { s.creatureAway *= 1.5; } },
  // ---- F. Maintenance ----
  { id: 'm_torque', comp: 'maint', name: 'Torque Wrench Set', cost: 400, desc: 'A calibrated wrench makes the correct torque easier to hit.', stat: 'Torque window x1.5', fx: (s) => { s.torqueWin *= 1.5; } },
  { id: 'm_ratchet', comp: 'maint', name: 'Ratchet Drive', cost: 600, desc: 'Fewer strokes are needed to seat each bolt.', stat: 'Strokes per bolt 2 -> 1', fx: (s) => { s.boltClicks = 1; } },
  { id: 'm_fuses', comp: 'maint', name: 'Spare Fuse Kit', cost: 500, desc: 'Pre-sorted fuses shorten the re-seating sequence.', stat: 'Fuse sequence -1', fx: (s) => { s.fuseSeq = Math.max(2, s.fuseSeq - 1); } },
  { id: 'm_scan', comp: 'maint', name: 'Diagnostic Scanner', cost: 900, desc: 'Shows a countdown to the next failure on the dashboard.', stat: 'Failure warnings', fx: (s) => { s.scanner = true; } },
  { id: 'm_arm', comp: 'maint', name: 'Sample Manipulator Arm', cost: 800, desc: 'A longer arm reaches samples that drift to the side of the window.', stat: 'Pickup reach x1.6, sample value +20 %', fx: (s) => { s.pickup *= 1.6; s.sampleMul *= 1.2; } },
  { id: 'm_patch', comp: 'maint', name: 'Self-Sealing Patches', cost: 1500, desc: 'Polymer patches slowly close hairline cracks in the hull.', stat: 'Hull heals 0.06 %/s', fx: (s) => { s.hullHeal += 0.06; } },
  // ---- G. Buoyancy (a sealed gas piston-cylinder whose volume sets how fast you sink) ----
  { id: 'b_heater', comp: 'buoy', name: 'Heating Element Upgrade', cost: 400, desc: 'A higher wattage resistive heater warms the gas faster, so the piston rises sooner.', stat: 'Heater +1000 W', fx: (s) => { s.Pheat += 1000; } },
  { id: 'b_hx', comp: 'buoy', name: 'Larger Cooling Coil', cost: 350, desc: 'More refrigerant surface area removes heat faster.', stat: 'Cooler +60 %', fx: (s) => { s.Pcool *= 1.6; } },
  { id: 'b_wall', comp: 'buoy', name: 'Reinforced Cylinder Walls', cost: 400, desc: 'A stronger working cylinder tolerates a higher gas pressure.', stat: 'Max pressure +100 kPa', fx: (s) => { s.Pmax += 100e3; } },
  { id: 'b_relief', comp: 'buoy', name: 'Pressure Relief Valve', cost: 250, desc: 'Vents gas before the safety shutdown trips.', stat: 'Overpressure grace 2 s -> 6 s', fx: (s) => { s.overGrace = 6; } },
  { id: 'b_big', comp: 'buoy', name: 'Larger Buoyancy Chamber', cost: 400, desc: 'More gas gives finer control: a wider range of piston positions counts as on target.', stat: 'Target band x1.4', fx: (s) => { s.buoyTol *= 1.4; } },
  { id: 'b_fins', comp: 'buoy', name: 'Trim Fins', cost: 300, desc: 'Control surfaces give sharper turns.', stat: 'Steering x1.3', fx: (s) => { s.steer *= 1.3; } },
  { id: 'b_pods', comp: 'buoy', name: 'Thruster Pods', cost: 550, desc: 'Powerful thrusters push the sub down faster but use battery.', stat: 'Speed x1.15, battery use +0.25 kW', fx: (s) => { s.speed *= 1.15; s.extraKW += 0.25; } },
  { id: 'b_damp', comp: 'buoy', name: 'Gas Cushion Damping', cost: 450, desc: 'A gas spring absorbs collision energy.', stat: 'Collision damage x0.8', fx: (s) => { s.armor *= 0.8; } },
];
const COST_MULT = 2;                                       // everything is twice as expensive as the first balance pass
for (const u of UPGRADES) u.cost = Math.round(u.cost * COST_MULT / 50) * 50;
const UPG = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
const upgradesOf = (cid) => UPGRADES.filter((u) => u.comp === cid);

function baseStats() {
  return {
    hullMax: 18, pMon: false, hullDecay: 1, hullHeal: 0, armor: 1, speed: 1.3, steer: 1,
    Pheat: 2500, Pcool: 1800, Pmax: 330e3, overGrace: 2, buoyTol: 1,
    tauMul: 1, wreckScan: false, zoneR: 1, zoneGain: 1, biasMul: 1, coldFloor: 0, autoBias: 0, sampleMul: 1, pickup: 1,
    compVol: 1, compUA: 14, battery: 3000, o2Use: 1, o2Cap: 100, tankP: 1,
    lightRange: 1, lightWidth: 1, fuseLife: 1, backupLamp: false, lightPower: 1,
    hornHold: 1.5, hornCost: 1, creatureAway: 1,
    torqueWin: 1, boltClicks: 2, fuseSeq: 4, scanner: false, extraKW: 0,
  };
}
function computeStats(installed) {                       // installed: {compId: [upgradeId|null,null,null]}
  const s = baseStats();
  for (const cid in installed) for (const uid of installed[cid]) if (uid && UPG[uid]) UPG[uid].fx(s);
  s.hornHold = Math.max(0.6, s.hornHold);
  return s;
}

// ------------------------------------------------------------------------------------------------
//  Voyages. depth [m], time [s] (the voyage is time-compressed: speed = depth/time), bonus [$]
// ------------------------------------------------------------------------------------------------
const VOYAGES = [
  // f = dangers and systems switched on in that voyage (they are introduced one voyage at a time, all of them from voyage 4)
  { n: 1, name: 'The Shelf Break', depth: 1000, time: 200, bonus: 1500, debris: 3.6, sample: 6.5, o2: 0.5, tank: 520e3, lampFail: 70, creature: [], lev: [], windup: 4.2, ambientUA: 1.0, sampleValue: 60, f: { o2: 0, fish: 0, lev: 0, buoy: 0, zones: 0 } },
  { n: 2, name: 'Twilight Slope', depth: 2400, time: 230, bonus: 2300, debris: 3.1, sample: 6.5, o2: 0.55, tank: 700e3, lampFail: 58, creature: [60, 150], lev: [], windup: 3.8, ambientUA: 1.1, sampleValue: 80, f: { o2: 1, fish: 1, lev: 0, buoy: 0, zones: 0 } },
  { n: 3, name: 'Midnight Zone', depth: 3800, time: 260, bonus: 3300, debris: 2.7, sample: 7, o2: 0.6, tank: 900e3, lampFail: 50, creature: [50, 125], lev: [85, 200], windup: 3.4, ambientUA: 1.2, sampleValue: 100, f: { o2: 1, fish: 1, lev: 1, buoy: 1, zones: 0 } },
  { n: 4, name: 'Abyssal Plain', depth: 5600, time: 290, bonus: 4500, debris: 2.55, sample: 7, o2: 0.65, tank: 1200e3, lampFail: 44, creature: [45, 110, 190], lev: [70, 150, 235], windup: 3.0, ambientUA: 1.35, sampleValue: 120, f: { o2: 1, fish: 1, lev: 1, buoy: 1, zones: 1 } },
  { n: 5, name: 'Hadal Edge', depth: 7400, time: 320, bonus: 6000, debris: 2.5, sample: 7.5, o2: 0.7, tank: 1500e3, lampFail: 38, creature: [40, 100, 165, 230], lev: [60, 130, 205, 280], windup: 2.6, ambientUA: 1.5, sampleValue: 150, f: { o2: 1, fish: 1, lev: 1, buoy: 1, zones: 1 } },
  { n: 6, name: 'Challenger Deep', depth: 10900, time: 360, bonus: 9000, debris: 2.8, sample: 8, o2: 0.75, tank: 1800e3, lampFail: 32, creature: [35, 90, 150, 215, 280], lev: [50, 120, 195, 270, 335], windup: 2.2, ambientUA: 1.7, sampleValue: 200, f: { o2: 1, fish: 1, lev: 1, buoy: 1, zones: 1 } },
];
// how the pressure limit looks for a voyage with the given stats: time spent below the hull rating, and the % of hull it costs (perfect steering, no debris)
function pressureMargin(V, st) {
  const sp = V.depth / V.time * st.speed, lim = st.hullMax * 1e6, safe = Math.max(0, (lim - P_ATM) / (RHO_W * G0));
  let h = 100, t = 0, over = 0;
  while (t < 2000) { const d = sp * t; if (d >= V.depth) break; const r = pExt(d) / lim; if (r > 0.8) over += 1; h -= Math.max(0, 0.04 * st.hullDecay * (r - 0.8)) - st.hullHeal; t += 1; if (h <= 0) return { safe, over, cost: 100, crushAt: t }; }
  return { safe, over, cost: 100 - Math.min(100, h), crushAt: Infinity };
}
const ALL_FEATURES = { o2: 1, fish: 1, lev: 1, buoy: 1, zones: 1 };

// water temperature [degC] versus depth, with warm hydrothermal plumes at the vent depths
function waterTemp(h, vents) {
  let T = 2 + 16 * Math.exp(-h / 700);
  for (const v of vents || []) T += 38 * Math.exp(-Math.pow((h - v) / 160, 2));
  return T;
}

// ------------------------------------------------------------------------------------------------
//  Theory shown in the upgrade menu (plain language first, equations second)
// ------------------------------------------------------------------------------------------------
const THEORY = {
  hull: {
    viz: 'depth',
    eng: `<p>A <b>pressure hull</b> is a thin shell that must survive the weight of the water above it. Every 10 m of sea water adds about 1 bar, so <i>P = P<sub>atm</sub> + &rho; g h</i>. At the bottom of the Challenger Deep (10.9 km) the pressure is about 110 MPa, over 1000 times the surface value.</p>
          <p>For a thin sphere of radius <i>r</i> and wall thickness <i>t</i> the membrane stress is <i>&sigma; = p r / (2t)</i>, and the shell must also not buckle. A stronger material, a thicker wall or stiffening ribs all raise the pressure at which the hull collapses.</p>`,
    thermo: `<p>The air a hull encloses (or any air pocket outside it) is a <b>closed system</b>. Squeezed by the sea, the gas follows the first law <i>Q &minus; W = &Delta;U</i>. If the process is slow and the walls conduct heat it is nearly <b>isothermal</b>, <i>P V = const</i>; if it is fast it is <b>adiabatic</b>, <i>P V<sup>k</sup> = const</i> and the gas heats up, <i>T<sub>2</sub> = T<sub>1</sub> (P<sub>2</sub>/P<sub>1</sub>)<sup>(k&minus;1)/k</sup></i>.</p>
             <p>Try it: the piston below is pushed by the sea. Drag the depth slider and watch the volume shrink and the P&ndash;V curve fill in.</p>`,
    benefit: 'Raises the collapse pressure. Below the hull rating the shell is slowly crushed, faster the deeper you are, so the hull sets how much TIME you have at depth. Any voyage can be done with the starting hull, but a stronger hull gives a bigger safety margin.',
  },
  temp: {
    viz: 'cabin',
    eng: `<p>People survive in a narrow band of cabin temperature. The cabin air loses or gains heat through the walls by conduction and convection, <i>Q&#775; = U A (T<sub>outside</sub> &minus; T<sub>cabin</sub>)</i>. Insulation lowers <i>U A</i>, so the cabin follows the outside temperature more slowly.</p>
          <p>The cabin is like a <b>first-order system</b>: <i>C dT/dt = U A (T<sub>eq</sub> &minus; T)</i>, so <i>T(t)</i> approaches the outside value <i>T<sub>eq</sub></i> exponentially with time constant <i>&tau; = C / (U A)</i>. A hot vent plume or a cold seep outside changes <i>T<sub>eq</sub></i>; steer into the opposite kind of zone to bring the cabin back.</p>`,
    thermo: `<p>Treat the cabin air as a <b>closed system of constant volume</b>. No boundary work is done, so the first law gives <i>Q = m c<sub>v</sub> &Delta;T</i>. Every joule of heat that leaks in raises the temperature of the air (and the walls and equipment that share it), every joule that leaks out lowers it.</p>
             <p>Thermal mass (phase-change wax, heavy walls) enlarges <i>C</i>, which lengthens <i>&tau;</i> just like better insulation. Try it: change the outside heat source and the time constant and watch the cabin temperature chase it.</p>`,
    benefit: 'Keeps the cabin inside the survivable band (14 to 26 degrees is comfortable, below 10 or above 30 for too long is fatal). From voyage 4, temperature disturbances push the cabin hot or cold; the radar shows hot and cold zones you can steer into to recover. Insulation and buffers slow the drift, a bigger radar finds zones sooner, and a thermostat cancels part of the drift.',
  },
  oxygen: {
    viz: 'compressor',
    eng: `<p>Breathing uses oxygen at a steady rate, so a submarine carries compressed gas in a tank. A <b>reciprocating compressor</b> raises the pressure of air from the surrounding level to the tank pressure, then pushes it in. It is driven by an electric motor, so the work comes from the battery.</p>
          <p>Compressing from <i>P<sub>1</sub></i> to <i>P<sub>2</sub></i> in one stage has a compression ratio <i>r = P<sub>2</sub>/P<sub>1</sub></i>. A high ratio makes the gas very hot, so real machines use several stages with intercoolers.</p>`,
    thermo: `<p>With both valves shut the gas is a <b>closed system</b>. For a polytropic process <i>P V<sup>n</sup> = const</i> the work is <i>W = (P<sub>2</sub>V<sub>2</sub> &minus; P<sub>1</sub>V<sub>1</sub>)/(1 &minus; n)</i>. An adiabatic stroke (<i>n = k = 1.4</i>) heats the gas, <i>T<sub>2</sub> = T<sub>1</sub> r<sup>(k&minus;1)/k</sup></i>; an isothermal stroke (<i>n = 1</i>) needs the least work, <i>W = P<sub>1</sub>V<sub>1</sub> ln(V<sub>1</sub>/V<sub>2</sub>)</i>.</p>
             <p>Cooling during the stroke moves the curve toward the isotherm: <b>less area on the P&ndash;V diagram, less battery used, lower temperature</b>.</p>`,
    benefit: 'Refills the oxygen supply. Better cooling means less battery use and less overheating; a larger cylinder moves more air per stroke; a scrubber and reserve bottle reduce how often you must run back to the compressor.',
  },
  lights: {
    viz: 'lamp',
    eng: `<p>Underwater light is absorbed and scattered. The intensity of a beam falls as <i>I = I<sub>0</sub> e<sup>&minus;&kappa; d</sup> / d<sup>2</sup></i>: spreading (inverse square) times <b>Beer&ndash;Lambert</b> absorption with attenuation coefficient <i>&kappa;</i> (about 0.04&ndash;0.1 m<sup>-1</sup> in clear ocean water). More lamp power and a good reflector extend the distance at which you can see debris.</p>
          <p>A <b>fuse</b> protects the circuit: it melts when <i>&int; I&sup2; dt</i> exceeds its rating. Surges blow weak fuses, so surge protection and good heat sinking make lights last.</p>`,
    thermo: '',
    benefit: 'Lets you see debris and samples earlier. With the lights off you are nearly blind, with them on you draw battery and wear fuses; wider reflectors show hazards at the sides.',
  },
  horn: {
    viz: 'horn',
    eng: `<p>The horn is an <b>acoustic resonator</b>: a driven diaphragm excites a tube whose length sets the pitch. A tube closed at one end resonates at a quarter wavelength, <i>f = c / (4 L)</i>, where <i>c</i> is the speed of sound (343 m/s in air, about 1500 m/s in sea water).</p>
          <p>Loudness is measured in decibels, <i>L = 20 log<sub>10</sub>(p/p<sub>0</sub>)</i>, and the reference pressure in water (1 &mu;Pa) is different from air (20 &mu;Pa). A resonant tube and a large diaphragm radiate more power for the same drive.</p>`,
    thermo: '',
    benefit: 'Scares the Gaunt away. Hold the horn button until the meter fills; it wears down with each blast and needs repair at the maintenance panel.',
  },
  maint: {
    viz: 'wrench',
    eng: `<p>Bolted joints hold the sub together. Tightening applies a <b>torque</b>, <i>T = K F d</i>, where <i>F</i> is the clamping (preload) force, <i>d</i> the bolt diameter and <i>K</i> &asymp; 0.2 the nut factor. Too little preload leaks; too much stretches the bolt past its yield point.</p>
          <p>Gaskets must be squeezed evenly, so bolts are tightened in a <b>star (criss-cross) pattern</b> and in several passes. A torque wrench clicks when the target torque is reached.</p>`,
    thermo: '',
    benefit: 'Makes repairs quicker: horn repair needs fewer wrench strokes, the fuse box is simpler, and with patches the hull slowly heals.',
  },
  buoy: {
    viz: 'thermal',
    eng: `<p><b>Archimedes:</b> the buoyant force equals the weight of the displaced water, <i>F<sub>b</sub> = &rho; g V</i>. A sub changes its net force by changing its displaced volume. If it is heavier than the water it displaces it sinks, and the faster it sinks the higher the drag, until drag balances the net weight at a terminal speed <i>v &prop; &radic;F<sub>net</sub></i>.</p>
          <p>Real vehicles usually pump seawater in and out. In this game the ballast is a <b>sealed gas chamber</b> with a piston: when the gas expands the piston pushes outward, more water is displaced, the sub gets lighter and sinks more slowly.</p>`,
    thermo: `<p>The gas in the chamber is a <b>closed system</b>. First law: <i>Q &minus; W = &Delta;U</i> with <i>W = &int; P dV</i>. The piston is pressed by the atmosphere, its own weight and the load you choose, so while it moves freely the pressure is constant: <i>P = P<sub>atm</sub> + (m<sub>p</sub> g + F)/A</i>. Heating at constant pressure (<b>isobaric</b>) expands the gas: <i>V = m R T / P</i>, <i>Q = m c<sub>p</sub> &Delta;T</i>.</p>
             <p>When the piston reaches a stop the volume is fixed (<b>isochoric</b>) and heat raises the pressure instead: <i>&Delta;P = m R &Delta;T / V</i>, <i>Q = m c<sub>v</sub> &Delta;T</i>. A heavier load means a higher pressure, so the same heat expands the gas less, but you get closer to the cylinder's pressure limit. Exceeding it trips the safety system.</p>`,
    benefit: 'Controls how fast you descend. When the ballast is wrong the panel tells you ("descending too quickly: expand the gas"). Too fast adds pressure surges to the hull, too slow wastes your oxygen. Failing here will not kill you directly, but it makes the pressure problem much worse, so you cannot simply rush to the target depth.',
  },
};

// ------------------------------------------------------------------------------------------------
//  Tutorial cards ("NEW MECHANIC UNLOCKED"): shown before the voyage in which each system appears
// ------------------------------------------------------------------------------------------------
const TUTORIALS = {
  1: [
    { icon: 'wheel', title: 'NEW MECHANIC UNLOCKED!', head: 'STEERING AND DIVING', body: 'The submersible only moves while you <b>click and hold the steering wheel</b> (or hold A / D). Hold it to dive and drag it left or right to turn. Let go to stop and think. Nothing falls on you while you are standing still, but your air, systems and monsters keep going.' },
    { icon: 'debris', title: 'NEW MECHANIC UNLOCKED!', head: 'DEBRIS AND THE HULL', body: 'Rocks, barrels and wreckage drift toward you. A hit damages the hull (see <b>HULL INTEGRITY</b> on the status screen). A <b>COLLISION</b> alarm beeps shortly before an impact: steer out of the way. You can steer as far as you like: there are no walls.' },
    { icon: 'pressure', title: 'NEW MECHANIC UNLOCKED!', head: 'PRESSURE', body: 'The deeper you go, the more the water squeezes the hull (<b>EXTERNAL PRESSURE</b> dial). Past the <b>hull rating</b> the hull slowly cracks: the deeper you are, the faster. You never need an upgrade to attempt a voyage, but a stronger Pressure Hull gives you far more time at depth. Collect glowing <b>samples</b> by steering into them: they pay money.' },
    { icon: 'lights', title: 'NEW MECHANIC UNLOCKED!', head: 'EXTERIOR LIGHTS', body: 'Debris is hard to see in the dark. Keep the lights on: press <b>L</b> or use the switch on the left panel. The lights run through <b>one fuse</b>. When it blows the output drops to <b>0 %</b>: look left and repair the fuse by repeating the breaker pattern.' },
  ],
  2: [
    { icon: 'oxygen', title: 'NEW MECHANIC UNLOCKED!', head: 'OXYGEN', body: 'From now on the crew uses oxygen. Press <b>RUN BACK</b> (or F) to enter the oxygen room on the left; a guided walkthrough shows every step. <b>1.</b> Open the blue INTAKE valve. <b>2.</b> Hold the flywheel to pull air in. <b>3.</b> Close the intake. <b>4.</b> Hold the flywheel to compress the air up to the TANK line (if it gets too hot, let go). <b>5.</b> Open the amber DISCHARGE valve and keep holding: the air flows into the tank. <b>6.</b> Open the green TANK valve: the cabin oxygen is filled back to the maximum.' },
    { icon: 'fish', title: 'NEW MECHANIC UNLOCKED!', head: 'THE GAUNT', body: 'Something pale and hungry the crews call <b>the Gaunt</b> will sometimes follow the sub. When it appears at the window, <b>press and hold the horn</b> (red button, or Space) until the signal bar is full. The horn wears down with every blast: repair it at the maintenance panel on the right.' },
  ],
  3: [
    { icon: 'buoy', title: 'NEW MECHANIC UNLOCKED!', head: 'BUOYANCY CONTROL', body: 'Use the <b>BUOYANCY</b> button on the right to enter the ballast room. A sealed gas chamber with a piston sets how fast you sink. The panel gives orders such as "descending too quickly". <b>Heat</b> the gas to expand it and slow down, <b>cool</b> it to speed up, and pick a piston <b>load</b>. Stay under the maximum pressure. If you ignore it you will not die, but the pressure on the hull surges.' },
    { icon: 'lev', title: 'NEW MECHANIC UNLOCKED!', head: 'THE VIGIL', body: 'Something far bigger, <b>the Vigil</b>, now keeps watch in the deep: you see its lure light first. The horn does not scare it. <b>Flash the exterior lights</b> (tap <b>L</b> quickly several times) when it gets close. A blown fuse means no flashing, so keep the lights healthy.' },
  ],
  4: [
    { icon: 'radar', title: 'NEW MECHANIC UNLOCKED!', head: 'CABIN TEMPERATURE', body: 'The cabin now warms and cools by itself. Between 14 and 26 degrees is comfortable; below 10 or above 30 for too long is fatal. The <b>THERMAL RADAR</b> on the left of the console shows <b>hot</b> (red) and <b>cold</b> (blue) zones. Steer into a hot zone to warm up and into a cold zone to cool down. All dangers are now active.' },
  ],
};
