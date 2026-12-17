/* parts.js - a small hand-drawn icon for every upgrade. When an upgrade is installed the facility bolts its part onto the
   submersible image next to the component it belongs to (fly-in, weld sparks, clank). Pure SVG strings, no image files. */
'use strict';
const Parts = (() => {
  // 40 x 40 drawings: stroke = currentColor, fill none unless stated
  const D = {
    ribs: '<ellipse cx="14" cy="20" rx="5" ry="14"/><ellipse cx="22" cy="20" rx="5" ry="14"/><ellipse cx="30" cy="20" rx="5" ry="14"/>',
    plate: '<rect x="6" y="8" width="28" height="9"/><rect x="6" y="19" width="28" height="9"/><circle cx="10" cy="12.5" r="1.3" fill="currentColor"/><circle cx="30" cy="12.5" r="1.3" fill="currentColor"/><circle cx="10" cy="23.5" r="1.3" fill="currentColor"/><circle cx="30" cy="23.5" r="1.3" fill="currentColor"/><path d="M6 32h28" />',
    weave: '<rect x="6" y="6" width="28" height="28" rx="3"/><path d="M6 14l14-8M6 22l22-16M6 30l28-24M14 34l20-12M24 34l10-6"/>',
    ceramic: '<path d="M6 12l8-6h12l8 6v16l-8 6H14l-8-6z"/><path d="M14 6l6 10 6-10M20 16v18M6 12l14 4 14-4"/>',
    seal: '<circle cx="20" cy="20" r="14"/><circle cx="20" cy="20" r="8" stroke-dasharray="3 2.5"/><circle cx="20" cy="20" r="2.5" fill="currentColor"/>',
    insul: '<rect x="6" y="7" width="28" height="26" rx="2"/><path d="M10 13q4-4 8 0t8 0 6 0M10 20q4-4 8 0t8 0 6 0M10 27q4-4 8 0t8 0 6 0"/>',
    radar: '<path d="M8 26a14 14 0 0 1 22-14z"/><path d="M19 19l-6 14M10 34h14"/><path d="M30 20a8 8 0 0 1-3 7M34 17a12 12 0 0 1-5 11"/>',
    exch: '<path d="M4 20h6M30 20h6"/><rect x="10" y="8" width="3" height="24"/><rect x="15" y="8" width="3" height="24"/><rect x="20" y="8" width="3" height="24"/><rect x="25" y="8" width="3" height="24"/>',
    wax: '<path d="M12 6l7 4v8l-7 4-7-4v-8zM26 14l7 4v8l-7 4-7-4v-8zM12 24l7 4v6"/>',
    coil: '<path d="M4 20h6l3-10 5 20 5-20 5 20 3-10h6"/>',
    thermostat: '<circle cx="20" cy="22" r="13"/><path d="M20 22l7-8"/><path d="M11 13l2 2M29 13l-2 2M20 7v3"/><circle cx="20" cy="22" r="2" fill="currentColor"/>',
    cyl: '<rect x="8" y="6" width="24" height="24" rx="2"/><rect x="11" y="14" width="18" height="5" fill="currentColor"/><path d="M20 4V0M20 19v8M16 34h8"/>',
    comb: '<path d="M6 8h28M6 14h28M6 20h28M6 26h28M6 32h28"/><path d="M12 6v28M28 6v28" stroke-dasharray="2 3"/>',
    batt: '<rect x="5" y="11" width="28" height="19" rx="2"/><path d="M33 17h3v7h-3"/><path d="M20 14l-5 8h6l-4 7" />',
    scrub: '<rect x="9" y="5" width="22" height="30" rx="4"/><path d="M13 12h14M13 18h14M13 24h14M13 30h14M20 5v30"/>',
    bottle: '<path d="M16 4h8v5q7 3 7 10v13q0 3-3 3H12q-3 0-3-3V19q0-7 7-10z"/><path d="M16 4h8M9 20h22"/>',
    reg: '<path d="M4 28h10M26 28h10"/><rect x="14" y="24" width="12" height="9" rx="1"/><path d="M20 24v-6"/><circle cx="20" cy="12" r="7"/><path d="M20 12l4-3"/>',
    led: '<rect x="6" y="8" width="28" height="24" rx="2"/><circle cx="13" cy="15" r="2.5" fill="currentColor"/><circle cx="20" cy="15" r="2.5" fill="currentColor"/><circle cx="27" cy="15" r="2.5" fill="currentColor"/><circle cx="13" cy="25" r="2.5" fill="currentColor"/><circle cx="20" cy="25" r="2.5" fill="currentColor"/><circle cx="27" cy="25" r="2.5" fill="currentColor"/>',
    reflector: '<path d="M6 8q16 24 28 0"/><path d="M10 4l-2 6M20 3v6M30 4l2 6"/><circle cx="20" cy="22" r="3" fill="currentColor"/><path d="M20 28v8M12 36h16"/>',
    fuse: '<rect x="4" y="14" width="32" height="12" rx="6"/><path d="M10 20l4-4 4 8 4-8 4 4h4"/>',
    lamp: '<circle cx="20" cy="15" r="9"/><path d="M15 24h10v6H15zM17 33h6"/><path d="M20 3v-3M7 7L5 5M33 7l2-2"/>',
    uv: '<circle cx="20" cy="15" r="9"/><path d="M15 24h10v6H15zM17 33h6"/><path d="M6 12L1 10M6 18L1 20M34 12l5-2M34 18l5 2" stroke-dasharray="2 2"/>',
    sink: '<rect x="6" y="28" width="28" height="6"/><path d="M9 28V8M15 28V8M21 28V8M27 28V8M33 28V8" stroke-width="3"/>',
    diaphragm: '<circle cx="20" cy="20" r="15"/><circle cx="20" cy="20" r="10"/><circle cx="20" cy="20" r="5"/><circle cx="20" cy="20" r="1.5" fill="currentColor"/>',
    tank: '<rect x="4" y="10" width="32" height="20" rx="10"/><path d="M12 10v20M28 10v20M20 4v6"/>',
    horntube: '<path d="M4 30h12a8 8 0 0 0 0-16H10a6 6 0 0 0 0 12h22"/><path d="M32 22l6-6v16l-6-6"/>',
    cone: '<path d="M4 15h8l22-10v30L12 25H4z"/><path d="M38 12q3 8 0 16" />',
    wrench: '<path d="M26 5a8 8 0 0 0-9 11L5 28l4 4 12-12a8 8 0 0 0 11-9l-5 5-4-1-1-4z"/>',
    ratchet: '<circle cx="12" cy="12" r="8"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/><path d="M18 18l16 16M30 30l4 4"/>',
    fusekit: '<rect x="5" y="9" width="30" height="22" rx="2"/><path d="M5 17h30"/><rect x="9" y="21" width="6" height="7" rx="2"/><rect x="17" y="21" width="6" height="7" rx="2"/><rect x="25" y="21" width="6" height="7" rx="2"/>',
    scanner: '<rect x="5" y="6" width="30" height="22" rx="2"/><path d="M8 20l5-6 5 8 5-10 5 6 4-3"/><path d="M15 33h10M20 28v5"/>',
    arm: '<path d="M6 34l10-14 10 4 8-16"/><circle cx="6" cy="34" r="3" fill="currentColor"/><circle cx="16" cy="20" r="2.5"/><circle cx="26" cy="24" r="2.5"/><path d="M34 8l3 4M34 8l-4 2"/>',
    patch: '<rect x="7" y="7" width="26" height="26" rx="4"/><path d="M20 13v14M13 20h14"/><circle cx="11" cy="11" r="1.2" fill="currentColor"/><circle cx="29" cy="11" r="1.2" fill="currentColor"/><circle cx="11" cy="29" r="1.2" fill="currentColor"/><circle cx="29" cy="29" r="1.2" fill="currentColor"/>',
    snow: '<path d="M20 4v32M6 12l28 16M6 28l28-16"/><path d="M16 6l4 3 4-3M16 34l4-3 4 3"/>',
    wall: '<rect x="4" y="6" width="32" height="28" rx="3"/><rect x="10" y="12" width="20" height="16" rx="1"/><path d="M4 20h6M30 20h6"/>',
    relief: '<path d="M10 34h20M20 34V18"/><path d="M13 18h14l-3-8H16z"/><path d="M20 8V2M16 5l4-4 4 4"/>',
    bigcyl: '<rect x="3" y="8" width="34" height="24" rx="12"/><path d="M13 8v24M27 8v24"/>',
    trim: '<path d="M4 22q14-18 30-6l-4 6z"/><path d="M12 22l4 10 4-10"/>',
    pod: '<ellipse cx="18" cy="20" rx="13" ry="8"/><path d="M31 20h5M34 12v16"/><path d="M8 20h18"/>',
    spring: '<path d="M20 3v5l-9 3 18 4-18 4 18 4-18 4 9 3v5"/>',
  };
  const KIND = {
    h_ribs: 'ribs', h_steel: 'plate', h_ti: 'weave', h_cf: 'weave', h_ceramic: 'ceramic', h_seal: 'seal',
    t_insul: 'insul', t_radar: 'radar', t_exch: 'exch', t_buffer: 'wax', t_heater: 'coil', t_auto: 'thermostat', t_radar2: 'radar', t_wreck: 'scanner',
    o_cyl: 'cyl', o_inter: 'comb', o_batt: 'batt', o_scrub: 'scrub', o_reserve: 'bottle', o_reg: 'reg',
    l_led: 'led', l_wide: 'reflector', l_surge: 'fuse', l_backup: 'lamp', l_survey: 'uv', l_sink: 'sink',
    e_dia: 'diaphragm', e_air: 'tank', e_tube: 'horntube', e_rein: 'plate', e_cone: 'cone',
    m_torque: 'wrench', m_ratchet: 'ratchet', m_fuses: 'fusekit', m_scan: 'scanner', m_arm: 'arm', m_patch: 'patch',
    b_heater: 'coil', b_hx: 'snow', b_wall: 'wall', b_relief: 'relief', b_big: 'bigcyl', b_fins: 'trim', b_pods: 'pod', b_damp: 'spring',
  };
  const svg = (id, size = 40) => `<svg viewBox="-2 -2 44 44" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${D[KIND[id]] || D.plate}</svg>`;
  return { svg, KIND };
})();
