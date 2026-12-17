/* guide.js - guided walkthroughs ("do this now") for every minigame, shown the first time it appears:
   oxygen compressor (voyage 2), the light fuse (voyage 1), the horn (voyage 2) and its repair, buoyancy (voyage 3), cabin temperature (voyage 4).
   A walkthrough follows the REAL game state: the box tells what to do next, the part to use glows, and the world is paused while the
   player is only reading. It can be skipped, and it can be replayed from the ? menu.
   Each guide is { title, view, start(room, w, g), step(room, w, g) } where step() returns what the box shows right now:
   { n, of, title, text, target: {id, hold} | {panel, lx, ly, tip}, freeze, button, onButton, done }                                 */
'use strict';
const GUIDES = {
  // ------------------------------------------------------------------------------------------------- oxygen compressor
  o2: {
    title: 'OXYGEN COMPRESSOR', view: 'o2',
    start(room, w, g) { g.intro = true; g.sawFeed = false; g.fed = false; g.f0 = w.fedCount || 0; w.o2 = Math.min(w.o2, 0.55 * w.S.o2Cap); w.feed = false; },
    step(room, w, g) {
      const OF = 8;
      if (g.intro) return { n: 1, of: OF, title: 'WHAT THIS MACHINE DOES', freeze: true, button: 'START', onButton: () => { g.intro = false; },
        text: 'The crew breathes the cabin air and your oxygen is running down. This room holds a <b>piston-cylinder compressor</b>: it traps ordinary air, <b>squeezes it</b> until its pressure is as high as the storage tank, then pushes it into the tank. From the tank you feed the cabin. Time is <b>stopped</b> while this guide runs. Just do what the glowing part asks.' };
      const s = w.o2Step(), c = w.comp;
      if (s.key === 'feed' || w.store > 2) g.sawFeed = true;
      if (g.sawFeed && (w.feed || (w.fedCount || 0) > g.f0)) g.fed = true;
      if (g.fed) return { n: 8, of: OF, title: 'DONE: AIR FLOWS INTO THE CABIN', freeze: false, done: true, button: 'FINISH',
        text: 'The <b>CABIN OXYGEN</b> bar is now <b>completely full</b>: finishing the compressor cycle and opening the tank valve refills the cabin to its maximum. Do this again whenever <b>OXYGEN</b> drops: press <b>F</b> to come back. You may open the discharge valve early: air only leaves once the pressure reaches the tank line, so nothing is wasted.' };
      const T = {
        open_in: ['OPEN THE INTAKE VALVE', 'Click the glowing <b>blue INTAKE valve</b>. The cylinder is now connected to the outside air.'],
        draw: ['FILL THE CYLINDER', '<b>Click and hold the flywheel</b> (or hold W). The piston pulls back and fresh air flows in. Keep holding until the cylinder is full.'],
        close_in: ['CLOSE THE INTAKE', 'The cylinder is full. Click the <b>blue INTAKE valve</b> again to close it. With both valves shut, the trapped air is a <b>closed system</b>: no air can enter or leave.'],
        compress: ['COMPRESS THE AIR', '<b>Hold the flywheel</b>. The piston squeezes the air: watch the <b>pressure bar</b> climb toward the amber <b>TANK line</b> and the gas <b>heat up</b> (squeezing does work on the gas). ' + (c.hot ? '<b>TOO HOT: let go for a moment, the walls cool it.</b>' : 'If it gets too hot the flywheel jams until it cools.')],
        open_out: ['OPEN THE DISCHARGE VALVE', 'The pressure has reached the <b>tank line</b>. Click the <b>amber DISCHARGE valve</b>. The compressed air can now flow into the tank.'],
        push: ['PUSH THE AIR INTO THE TANK', c.P >= c.cfg.Ptank * 0.995 ? '<b>Keep holding the flywheel.</b> The piston pushes the air into the tank (the <b>STORE</b> gauge rises). Hold until the piston reaches the end.' : '<b>Keep holding the flywheel.</b> The air enters the tank as soon as the pressure reaches the tank line.'],
        close_out: ['CLOSE THE DISCHARGE VALVE', c.cycleDelivered > 0 ? 'All the air is in the tank. Click the <b>amber DISCHARGE valve</b> again to close it.' : 'Not enough air was trapped to reach the tank pressure. Close the amber valve, then fill the cylinder <b>completely</b> and try again.'],
        feed: ['FEED THE CABIN', 'The tank now holds oxygen (see <b>STORE</b>). Click the <b>green TANK valve</b> (or the tank) to let it flow into the cabin.'],
      }[s.key];
      const n = [2, 3, 4, 5, 6, 7, 7, 8][['open_in', 'draw', 'close_in', 'compress', 'open_out', 'push', 'close_out', 'feed'].indexOf(s.key)];
      return { n, of: OF, title: T[0], text: T[1], target: s.id ? { id: s.id, hold: s.key === 'draw' || s.key === 'compress' || s.key === 'push' } : null, freeze: true };
    },
  },
  // ------------------------------------------------------------------------------------------------- light fuse
  fuse: {
    title: 'EXTERIOR LIGHT FUSE', view: 'front',
    start() { },
    step(room, w, g) {
      const OF = 4, f = room.fuseGame;
      if (w.fuse && !f) return { n: 4, of: OF, title: 'FUSE SEATED', done: true, button: 'FINISH', freeze: false, text: 'The lights are back. The fuse blows more often the harder the lights run (switched off, it almost never blows), so check the <b>EXTERIOR LIGHTS</b> panel now and then (look left). You can switch the lights off with <b>L</b> to save it.' };
      if (!room.panelOnScreen('fuse')) return { n: 1, of: OF, title: 'THE FUSE BLEW', freeze: true,
        text: 'The lights went out: output is <b>0 %</b> and you cannot see debris. <b>Look LEFT</b>: move the mouse to the left edge of the screen (or hold <b>Q</b> / the left arrow) until you see the <b>EXTERIOR LIGHTS</b> panel.' };
      if (!f) return { n: 2, of: OF, title: 'CLICK THE BLOWN FUSE', freeze: true, target: { panel: 'fuse', lx: 85, ly: 173, tip: 'BLOWN FUSE' },
        text: 'Click the flashing red <b>FUSE</b> on the panel. A pattern game starts.' };
      if (f.phase === 'show') return { n: 3, of: OF, title: 'WATCH THE PATTERN', freeze: true, text: 'The five breakers light up one after another. <b>Remember the order.</b>' };
      if (f.phase === 'bad') return { n: 3, of: OF, title: 'WRONG BREAKER', freeze: true, text: 'That was the wrong breaker, so the pattern plays again. Watch it carefully.' };
      if (f.phase === 'ok') return { n: 3, of: OF, title: 'CORRECT', freeze: true, text: 'Pattern complete.' };
      return { n: 3, of: OF, title: `REPEAT IT: ${Math.min(f.idx + 1, f.seq.length)} OF ${f.seq.length}`, freeze: true, target: { panel: 'fuse', lx: 33 + 56 * f.seq[f.idx], ly: 185, tip: 'NEXT BREAKER' },
        text: 'Click the breakers in the <b>same order</b>. The glowing one is next (the guide shows it; without the guide you must remember).' };
    },
  },
  // ------------------------------------------------------------------------------------------------- horn (fish)
  horn: {
    title: 'THE HORN', view: 'front',
    start(room, w, g) { g.held = false; g.s0 = w.scares; },
    step(room, w, g) {
      const OF = 3;
      if (w.scares > g.s0) return { n: 3, of: OF, title: 'IT FLED!', done: true, button: 'FINISH', freeze: false, text: 'The Gaunt is gone. Every blast <b>wears the horn down</b> (see <b>INTEGRITY</b>). The horn only scares the Gaunt: the Vigil and the Null ignore it. A repair guide comes next.' };
      if (room.view !== 'front') return { n: 1, of: OF, title: 'GO BACK TO THE CONTROL ROOM', freeze: true, text: 'The Gaunt is coming! Return to the <b>control room</b> (click the button at the bottom, or press <b>F</b> / <b>B</b>).' };
      if (room.hornIn || w.hornHeld) g.held = true;
      if (!g.held) return { n: 1, of: OF, title: 'THE GAUNT IS COMING', freeze: true, target: { id: 'horn', hold: true },
        text: '<b>The Gaunt</b> is swimming toward the window. It is <b>scared of loud sound</b>. <b>Click and HOLD the red horn button</b> (or hold <b>Space</b> / <b>H</b>) and watch the <b>SIGNAL</b> bar fill.' };
      return { n: 2, of: OF, title: 'KEEP HOLDING', freeze: false, target: { id: 'horn', hold: true }, text: 'Hold until the <b>SIGNAL</b> bar is <b>full</b> (about 1.5 s). If you let go, the bar drains again.' };
    },
  },
  // ------------------------------------------------------------------------------------------------- horn repair
  repair: {
    title: 'HORN REPAIR', view: 'front',
    start() { },
    step(room, w, g) {
      const OF = 4, r = room.repair;
      if (!r && w.hornInt >= 99) return { n: 4, of: OF, title: 'HORN REPAIRED', done: true, button: 'FINISH', freeze: false, text: 'Back to 100 %. Repair it whenever the integrity is low: below 25 % the horn needs longer to scare the Gaunt, and at 0 % it is broken.' };
      if (!room.panelOnScreen('maint')) return { n: 1, of: OF, title: 'THE HORN IS WORN', freeze: true,
        text: 'Each blast wears the horn down. Repair it at the <b>MAINTENANCE</b> panel: <b>look RIGHT</b> (mouse to the right edge, or <b>E</b> / the right arrow).' };
      if (!r) return { n: 2, of: OF, title: 'START THE REPAIR', freeze: true, target: { panel: 'maint', lx: 180, ly: 85, tip: 'REPAIR HORN' }, text: 'Click <b>REPAIR HORN</b>.' };
      const S = w.S, zw = 0.26 * S.torqueWin, inZone = Math.abs(r.needle - 0.5) <= zw / 2, bi = r.order[r.idx];
      const bx = MAINT_DIAL.cx + BOLT_POS[bi][0] * MAINT_DIAL.R, by = MAINT_DIAL.cy + BOLT_POS[bi][1] * MAINT_DIAL.R;
      return { n: 3, of: OF, title: `BOLT ${r.idx + 1} OF 4: ${inZone ? 'NOW!' : 'WAIT FOR GREEN'}`, freeze: true, target: { panel: 'maint', lx: bx, ly: by, tip: inZone ? 'CLICK NOW!' : 'NEXT BOLT' },
        text: 'The diaphragm bolts are tightened in a <b>cross pattern</b>, in the numbered order. Click the glowing bolt <b>only while the white needle is inside the green zone</b> (correct torque). ' + (r.need > 1 ? `Each bolt needs ${r.need} good strokes.` : '') + ' A wrong bolt only costs a moment.' };
    },
  },
  // ------------------------------------------------------------------------------------------------- buoyancy
  buoy: {
    title: 'BUOYANCY CONTROL', view: 'buoy',
    start(room, w, g) { g.phase = 0; g.t0 = 0; w.buoyTimer = 1e6; },
    step(room, w, g, dt) {
      const OF = 5, b = w.bs;
      if (g.phase === 0) return { n: 1, of: OF, title: 'THE BALLAST CHAMBER', freeze: true, button: 'NEXT', onButton: () => { g.phase = 1; w.buoyTarget = 0.9; w.buoyDelta = 0.9; },
        text: 'The cylinder holds a <b>sealed gas</b>: nothing enters or leaves, so it is a <b>closed system</b>. The piston height sets how much water the sub displaces. <b>Piston high</b>: lighter, you sink slowly. <b>Piston low</b>: heavier, you sink fast. The <b>TARGET</b> band shows where the piston should be. Time is paused.' };
      if (g.phase === 1) {
        if (b.heat > 0 || b.cool > 0) g.phase = 2;
        return { n: 2, of: OF, title: 'THE TARGET MOVED UP', freeze: true, target: { id: 'heat' },
          text: 'Now the sub is too heavy: the piston must <b>rise</b> into the target band. <b>Heat</b> the gas and it <b>expands</b> at constant pressure, pushing the piston up. Click the glowing <b>red HEAT lever</b> once (LOW).' };
      }
      if (g.phase === 2) {
        const h = w.buoyHint(), tol = 0.05 * w.S.buoyTol, onT = Math.abs(w.buoyXreq - b.x) <= tol;
        if (onT && b.heat === 0 && b.cool === 0) { g.phase = 3; g.t0 = 0; }
        let id = h.id, text;
        if (b.fault > 0) { id = null; text = `The safety system shut the controls for ${Math.ceil(b.fault)} s because the pressure went over MAX. Wait, then go on.`; }
        else if (b.P / b.cfg.Pmax > 0.9) text = '<b>Watch the PRESSURE bar on the right.</b> Over <b>MAX</b> the safety system shuts everything down. ' + h.msg;
        else if (onT) { id = b.heat ? 'heat' : 'cool'; text = '<b>The piston is in the target band.</b> Click the lever until it says <b>OFF</b> (it cycles OFF, LOW, HIGH) or the piston will keep rising.'; }
        else text = 'The gas is expanding and the piston rises. Watch the <b>pressure bar</b> and the <b>TARGET</b> band. When the piston is in the band, switch the heater <b>OFF</b>. ' + (b.heat === 2 ? 'HIGH heat is faster.' : '');
        return { n: 3, of: OF, title: 'HEAT UNTIL THE PISTON IS IN THE BAND', freeze: false, target: id ? { id } : null, text };
      }
      if (g.phase === 3) { g.t0 += dt || 0.016; return { n: 4, of: OF, title: 'ON TARGET', freeze: false, button: 'NEXT', onButton: () => { g.phase = 4; },
        text: 'The descent rate is now correct. Remember: <b>heat to slow down</b> (piston up), <b>cool to speed up</b> (piston down). The <b>LOAD</b> weights set the pressure: more weight, higher pressure. On the upper stop heat only raises pressure.' }; }
      return { n: 5, of: OF, title: 'WHEN TO COME BACK', done: true, button: 'FINISH', freeze: false,
        text: 'The panel on the control room wall and the <b>BALLAST</b> alarm tell you when the target moves ("descending too quickly..."). Press <b>B</b> to come here and nudge the piston back into the band. Overshooting the pressure limit damages the system.' };
    },
    after(room, w) { w.buoyTimer = 20; w.buoyTarget = 0; },
  },
  // ------------------------------------------------------------------------------------------------- leviathan
  lev: {
    title: 'THE VIGIL', view: 'front',
    start(room, w, g) { g.phase = 0; g.n0 = 0; w.fuse = true; if (!w.lamp.on) w.setLamp(true); w.flashLog = []; },
    step(room, w, g) {
      const OF = 4, c = w.lev;
      if (c.state === 'flee' || c.state === 'none') return { n: 4, of: OF, title: 'IT RETREATS', done: true, button: 'FINISH', freeze: false,
        text: 'The flashing lights dazzled it and it swam away. Remember: <b>the horn does not work on the Vigil</b>. Keep the <b>fuse</b> repaired so the lights work, and flash <b>4 times quickly</b> when the roar sounds. Use <b>L</b> or the lamp button.' };
      if (g.phase === 0) return { n: 1, of: OF, title: 'THE VIGIL IS COMING', freeze: true, button: 'NEXT', onButton: () => { g.phase = 1; },
        text: '<b>The Vigil</b> is swimming toward you out of the dark. It is far bigger than the Gaunt and the <b>horn does nothing to it</b>. The only thing it fears is a sudden <b>flashing light</b>. Its glowing lure is the first thing you see.' };
      if (room.view !== 'front') return { n: 2, of: OF, title: 'GO TO THE CONTROL ROOM', freeze: false, text: 'Return to the <b>control room</b> (click the button at the bottom) where the exterior lamp is.' };
      const n = (w.flashLog || []).length;
      return { n: 3, of: OF, title: `FLASH THE LIGHTS: ${Math.min(n, 4)} OF 4`, freeze: false, target: { id: 'lamp', tip: 'TAP QUICKLY' },
        text: 'Turn the exterior lights <b>off and on again, four times in under three seconds</b>: tap <b>L</b> (or click the glowing lamp button) fast. During this guide it waits at a safe distance. In a real dive you must do it before it winds up to strike.' };
    },
  },
  // ------------------------------------------------------------------------------------------------- the Null
  glitch: {
    title: 'THE NULL', view: 'front',
    start(room, w, g) { g.phase = 0; w.gl.hold = true; },
    step(room, w, g) {
      const OF = 6, c = w.gl;
      if (c.state === 'flee' || c.state === 'none') return { n: 6, of: OF, title: 'IT IS GONE', done: true, button: 'FINISH', freeze: false,
        text: 'The Null let go. <b>Remember:</b> when the radar <b>glitches and shows red dots all around you</b>, the Null is near. The horn and the lights do nothing. It will swallow the sub, and the <b>ballast chamber</b> is the way out: make the sub <b>heavy</b> (cool the gas) until it spits you out. Hull damage (acid) runs while you are inside, so be quick.' };
      if (g.phase === 0) return { n: 1, of: OF, title: 'THE RADAR IS CORRUPTED', freeze: true, button: 'NEXT', onButton: () => { g.phase = 1; },
        text: 'The thermal radar is <b>tearing and showing red dots all around the sub</b>. That is the sign of <b>the Null</b>, a huge corrupted creature that is very rare. Nothing scares it away: the horn and the lights do not work. It <b>will swallow the whole submersible</b>.' };
      if (g.phase === 1) return { n: 2, of: OF, title: 'WHAT TO DO WHEN IT SWALLOWS YOU', freeze: true, button: 'I UNDERSTAND', onButton: () => { g.phase = 2; w.gl.hold = false; },
        text: 'Inside its mouth the sub can not move. The way out is the <b>ballast chamber</b>: a heavier sub makes it choke and spit you out. In the <b>buoyancy room</b> click the blue <b>COOL lever</b>: the gas shrinks, the piston drops and the sub gets <b>heavy</b>. Hold it heavy for about two seconds. The stomach acid hurts the hull, so do not wait.' };
      if (c.state === 'approach' || c.state === 'omen' || c.state === 'charge') return { n: 3, of: OF, title: 'IT IS COMING', freeze: false,
        text: 'The Null is closing in. Brace yourself: you cannot outswim it. As soon as it swallows the sub, go to the <b>buoyancy room</b> (press <b>B</b>).' };
      if (room.view !== 'buoy') return { n: 4, of: OF, title: 'SWALLOWED: GO TO THE BUOYANCY ROOM', freeze: false, text: 'Press <b>B</b> (or click the button at the right of the screen) to reach the ballast chamber. The acid is eating the hull: hurry.' };
      const b = w.bs;
      if (!b.cool) return { n: 5, of: OF, title: 'MAKE THE SUB HEAVY', freeze: false, target: { id: 'cool' }, text: 'Click the glowing <b>blue COOL lever</b>. The gas shrinks and the piston sinks: the sub becomes heavy.' };
      return { n: 5, of: OF, title: 'HOLD IT HEAVY: ' + Math.round(100 * c.heavyT / 2.2) + '%', freeze: false, target: b.P / b.cfg.Pmax > 0.9 ? { id: 'relief' } : null, text: 'Keep cooling. When the piston is <b>far below the target line</b> the sub is heavy enough and the Null will spit you out. Watch the pressure bar: over MAX the system shuts down.' };
    },
    after(room, w) { w.gl.hold = false; },
  },
  // ------------------------------------------------------------------------------------------------- THE TOUR (main menu > Tutorial): the real submarine, a calm dive, every system in a few seconds
  tour: {
    title: 'SUBMARINE TOUR', view: 'front',
    start(room, w, g) { g.i = 0; g.s0 = 0; g.on = 0; g.lampN = 0; g.lampLast = w.lamp.on; const s = TOUR[0]; if (s.enter) s.enter(w, room, g); },
    step(room, w, g) {
      const s = TOUR[g.i]; if (!s) return null;
      if (s.view && room.view !== s.view && !room.pendingView) room.go(s.view);
      if (w.lamp.on !== g.lampLast) { g.lampLast = w.lamp.on; g.lampN++; }
      const ok = !!(s.done && s.done(w, room, g)), last = g.i === TOUR.length - 1;
      const tg = s.target ? s.target(w, room, g) : null;
      return { n: g.i + 1, of: TOUR.length, title: (ok ? '&#10003; ' : '') + s.title, text: s.text(w, room, g) + (ok ? '<br><b style="color:#7dff9a">Nicely done.</b>' : ''), target: tg, freeze: false, note: 'practice dive: nothing can hurt you', button: last ? 'FINISH' : 'NEXT',
        onButton: () => { if (s.leave) s.leave(w, room, g); g.i++; const nx = TOUR[g.i]; if (nx) { if (nx.enter) nx.enter(w, room, g); } else { w.tourDone = true; } } };
    },
    after(room, w) { w.tourDone = true; },
  },
  // ------------------------------------------------------------------------------------------------- cabin temperature
  temp: {
    title: 'CABIN TEMPERATURE', view: 'front',
    start(room, w, g) { g.phase = 0; },
    step(room, w, g) {
      const OF = 4;
      if (g.phase === 0) return { n: 1, of: OF, title: 'THE CABIN HAS ITS OWN TEMPERATURE', freeze: true, target: { panel: 'therm', tip: 'THERMAL RADAR' }, button: 'NEXT',
        onButton: () => { g.phase = 1; w.biasTimer = 1e6; w.biasTarget = -9; w.zones.push({ d: w.depth + 170, x: w.shipX + 14, hot: true, rx: 24, ry: 80 }); w.say('THE CABIN IS COOLING. FIND A HOT ZONE ON THE RADAR.', 9); },
        text: 'The cabin air exchanges heat with the water outside, so it can drift. <b>14 to 26 C</b> is comfortable. Below <b>10</b> or above <b>30 C</b> for 15 seconds is <b>fatal</b>. The <b>THERMAL RADAR</b> (left of the console) shows <b>red HOT zones</b> and <b>blue COLD zones</b> ahead, plus the cabin temperature. Time is paused.' };
      if (room.view !== 'front') return { n: 2, of: OF, title: 'GO TO THE CONTROL ROOM', freeze: false, text: 'Return to the <b>control room</b> (click the button at the bottom).' };
      const inZone = w.zoneNear && Math.abs(w.zoneHeat) > 3;
      if (inZone) g.visited = true;
      if (g.visited && !inZone) { w.biasTarget = 0; w.biasTimer = 25; return { n: 4, of: OF, title: 'WELL DONE', done: true, button: 'FINISH', freeze: false,
        text: 'You steered into a hot zone and the cabin warmed up. <b>Cold cabin: find a HOT zone. Hot cabin: find a COLD zone.</b> Stay inside until the number is near the middle. Insulation upgrades slow the drift and a better radar sees further.' }; }
      if (inZone) return { n: 3, of: OF, title: 'YOU ARE IN THE ZONE', freeze: false, text: `The hot water warms the cabin (now <b>${w.Tcab.toFixed(1)} C</b>). Stay a little longer (keep holding the wheel), then carry on.` };
      return { n: 2, of: OF, title: 'THE CABIN IS COOLING: FIND THE RED ZONE', freeze: false, target: { panel: 'therm', tip: 'RED = HOT ZONE' },
        text: 'A cold current is cooling the cabin (<b>' + w.Tcab.toFixed(1) + ' C</b>). The radar shows a <b>red HOT zone</b> ahead. <b>Hold the wheel</b> (or hold <b>W</b>) to dive and steer with <b>A / D</b> (or drag the wheel) until your sub is inside it.' };
    },
    after(room, w) { w.biasTarget = 0; w.biasTimer = 25; },
  },
};

// the tour steps: { view, title, text(), target(), done(), enter(), leave() }
const TOUR = [
  { view: 'front', title: 'WELCOME ABOARD', text: () => 'This is your <b>submersible</b>, seen from the pilot\'s seat. Everything you click here works exactly as in a real dive, but nothing can hurt you. Press <b>NEXT</b> at any time to move on. You can look around by moving the mouse to the screen edges.' },
  { view: 'front', title: 'THE WHEEL: DIVE AND STEER', target: () => ({ id: 'wheel', hold: true }), done: (w) => w.depth > 14,
    text: () => 'The sub only moves <b>while you hold the wheel</b> (or hold <b>W</b>). Click and hold it to dive. Drag left or right (or use <b>A</b> / <b>D</b>) to steer. Let go and the sub stops: everything else keeps running, so stopping is how you get time to think.' },
  { view: 'front', title: 'THE STATUS SCREEN', target: () => ({ panel: 'status', tip: 'HULL, AIR, BATTERY' }),
    text: () => 'The green bars show your <b>hull</b>, your cabin <b>oxygen</b> and your <b>battery</b>. If the hull reaches 0 or the air runs out, the dive is over. Debris, pressure and creatures damage the hull; the oxygen room (later in this tour) refills the air.' },
  { view: 'front', title: 'PRESSURE: THE TIME LIMIT', target: () => ({ panel: 'pdial', tip: 'WATER PRESSURE' }),
    text: () => 'The dial shows the <b>water pressure</b> pressing on the hull. Deeper means more pressure. Past your hull\'s rating the hull slowly crushes, so you have a <b>time limit</b>: dive efficiently, and buy hull upgrades at the facility to stay longer.' },
  { view: 'front', title: 'THE EXTERIOR LIGHTS', target: () => ({ id: 'lamp', tip: 'LIGHTS (L)' }), done: (w, r, g) => g.lampN >= 2,
    text: () => 'Click the glowing lamp button (or press <b>L</b>) to switch the lights off and on. Lights show the way but drain the battery, and with the lights off the fuse is under far less strain. Try it.' },
  { view: 'front', title: 'THE FUSE', target: (w) => w.fuse ? null : ({ id: 'fuse', tip: 'BLOWN FUSE' }), enter: (w) => { w.fuse = false; w.push('fuse'); }, done: (w) => w.fuse,
    text: (w) => w.fuse ? 'Fixed. One fuse feeds all the lights. It can blow at any time: when it does, the light is gone.' : 'The fuse just <b>blew</b> and the light is out. Click the glowing <b>fuse panel</b> on the left and repeat the pattern of lights to repair it.' },
  { view: 'front', title: 'THE GAUNT: USE THE HORN', target: () => ({ id: 'horn', hold: true }), done: (w, r, g) => w.scares > g.s0,
    enter: (w, r, g) => { g.s0 = w.scares; w.creature = { state: 'approach', z: 62, x: 0, windup: 0, t: 0, fleeing: 0, dir: 1 }; w.push('creature_near'); w.say('THE GAUNT IS APPROACHING.', 5); },
    leave: (w) => { w.nextCreature = 1e9; if (w.creature.state === 'approach') w.creature.state = 'none'; },
    text: () => 'A pale predator called <b>the Gaunt</b> is swimming toward the window. It hates loud noise. <b>Click and hold the red horn button</b> (or hold <b>Space</b>) until the signal bar fills and it flees. Each blast wears the horn down: it is repaired at the maintenance panel.' },
  { view: 'front', title: 'THE VIGIL: FLASH THE LIGHTS', target: () => ({ id: 'lamp', tip: 'TAP 4 TIMES FAST' }), done: (w) => w.lev.state === 'flee' || w.lev.state === 'none',
    enter: (w) => { w.fuse = true; if (!w.lamp.on) w.setLamp(true); w.flashLog = []; w.lev = { state: 'approach', z: 80, x: 0, windup: 0, t: 0, fleeing: 0 }; w.push('lev_near'); },
    leave: (w) => { w.nextLev = 1e9; if (w.lev.state === 'approach') w.lev.state = 'none'; },
    text: () => 'Something far bigger watches from the dark: <b>the Vigil</b>. You see its lure light first. The horn does nothing to it. Tap the lights <b>off and on four times quickly</b> (tap <b>L</b>) and the flashing drives it away.' },
  { view: 'o2', title: 'THE OXYGEN ROOM', target: (w) => w.comp.intake ? { id: 'flywheel', hold: true } : { id: 'valve_in' }, done: (w) => w.comp.x > 0.35,
    text: () => 'The crew breathes the cabin air and it slowly runs out. Here a <b>piston-cylinder compressor</b> makes more: open the blue <b>intake valve</b>, then <b>hold the flywheel</b> (or <b>W</b>) and watch the piston draw air in. Squeezing that air into the storage tank and feeding the cabin is taught step by step in voyage 2.' },
  { view: 'buoy', title: 'THE BALLAST CHAMBER', target: (w, r, g) => ({ id: g.seenH ? 'cool' : 'heat' }), done: (w, r, g) => { if (w.bs.heat > 0) g.seenH = true; if (w.bs.cool > 0) g.seenC = true; return g.seenH && g.seenC; },
    leave: (w) => { w.bs.heat = 0; w.bs.cool = 0; },
    text: () => 'A sealed gas cylinder sets how <b>heavy</b> the sub is. Click the red <b>HEAT</b> lever: the gas expands, the piston rises and the sub gets lighter and sinks slower. Then click the blue <b>COOL</b> lever: the gas shrinks and the sub gets heavier and sinks faster. Switch them back to OFF when you are done.' },
  { view: 'front', title: 'THE THERMAL RADAR', target: () => ({ panel: 'therm', tip: 'RADAR' }),
    enter: (w) => { w.zones.push({ d: w.depth + 70, x: w.shipX + 14, hot: true, rx: 24, ry: 80 }); w.zones.push({ d: w.depth + 160, x: w.shipX - 20, hot: false, rx: 24, ry: 80 }); },
    text: () => 'The radar shows what is ahead: <b>red squares</b> are debris to steer around, <b>gold diamonds</b> are samples to collect, and the red and blue blobs are <b>hot and cold water</b>. A cold cabin needs a hot zone and a hot cabin needs a cold zone. Dive into one and watch the cabin temperature move.' },
  { view: 'front', title: 'WHAT THE SEA CAN THROW AT YOU', target: () => null,
    enter: (w) => { w.spawnEnv('current'); },
    leave: (w) => { w.curT = 0; w.curTarget = 0; w.siltT = 0; w.ventT = 0; w.debris = []; },
    text: () => 'The trench is never the same twice. <b>Hydrothermal vents</b> heat the cabin. <b>Rock formations</b> and <b>narrow passages</b> need careful steering. <b>Strong currents</b> push you sideways (you can feel one now: steer against it). <b>Sediment clouds</b> hide everything but the radar.' },
  { view: 'front', title: 'THE NULL: IF THE RADAR GLITCHES', target: () => ({ panel: 'therm', tip: 'FALSE CONTACTS' }),
    enter: (w) => { w.gl.state = 'omen'; w.gl.t = 0; },
    leave: (w) => { w.gl.state = 'none'; },
    text: () => 'Very rarely, the radar <b>tears and fills with red dots all around you</b>. That is <b>the Null</b>, a vast glitching fish. Nothing scares it. It swallows the whole sub. Inside, go to the ballast chamber and make the sub <b>heavy</b> (COOL) until it spits you out.' },
  { view: 'front', title: 'BETWEEN DIVES: THE MARINE FACILITY', target: () => null,
    text: () => 'After every voyage you return to the <b>Marine Facility</b>. Click a lettered dot on the submarine to see what that part does, buy upgrades with your earnings, and watch the sub change. A graded <b>voyage report</b> and a bonus pay you for diving well. That is everything: good luck in the trench.' },
];

class Guide {
  constructor(app) { this.app = app; this.el = $('#guide'); this.cur = null; this.s = null; this.sig = ''; this.doneT = 0; this.blockT = 0; }
  get active() { return !!this.cur; }
  get frozen() { return !!(this.cur && this.s && this.s.freeze); }
  get target() { return this.s && this.s.target ? this.s.target : null; }
  flags() { const s = this.app.save; if (!s) return {}; if (!s.guided) s.guided = {}; return s.guided; }
  reset() { this.cur = null; this.s = null; this.sig = ''; this.el.style.display = 'none'; this.doneT = 0; this.blockT = 0; }
  // replay ONE walkthrough: only that guide is switched back on
  replayOne(id) { const s = this.app.save; if (s && GUIDES[id]) { if (!s.guided) s.guided = {}; s.guided[id] = false; delete s.guided[id]; this.app.persist(); } }
  replayAll() { const s = this.app.save; if (s) { s.guided = {}; this.app.persist(); } }
  begin(id, room, w) {
    const d = GUIDES[id]; if (!d) return; this.cur = { id, d }; this.s = null; this.sig = ''; this.doneT = 0; d.start(room, w, this.cur);
    Sound.play('popup', { vol: 0.6 });
  }
  finish(room, w) {
    const g = this.cur; if (!g) return; this.flags()[g.id] = true; this.app.persist();
    if (g.d.after) g.d.after(room, w);
    this.reset(); this.blockT = 4;
  }
  skip(room, w) { this.finish(room, w); }
  // which guide should start now?
  _trigger(room, w) {
    if (w.tour) { if (!this.cur && !w.tourDone && room.fade < 0.5) this.begin('tour', room, w); return; }
    if (w.done || this.blockT > 0 || room.pendingView || room.fade > 0.3) return;
    const f = this.flags(), view = room.view, front = view === 'front';
    const calm = !w.creatureThere() && !w.levThere() && w.gl.state === 'none';
    if (calm && view === 'o2' && !f.o2 && w.F.o2) return this.begin('o2', room, w);
    if (calm && view === 'buoy' && !f.buoy && w.F.buoy && !w.glBallast && w.gl.state === 'none') return this.begin('buoy', room, w);
    if (front && !f.fuse && !w.fuse && calm) return this.begin('fuse', room, w);
    if (!f.glitch && (w.gl.state === 'omen' || w.gl.state === 'approach' || w.gl.state === 'charge' || w.gl.state === 'swallowed')) return this.begin('glitch', room, w);
    if (!f.lev && w.F.lev && w.lev.state === 'approach' && w.lev.z > 40 && w.fuse) return this.begin('lev', room, w);
    if (!f.horn && w.F.fish && w.creature.state === 'approach' && w.creature.z > 30) return this.begin('horn', room, w);
    if (front && f.horn && !f.repair && w.F.fish && w.hornInt < 92 && !w.creatureThere() && !w.levThere()) return this.begin('repair', room, w);
    if (front && !f.temp && w.F.zones && w.t > 8 && !w.creatureThere() && !w.levThere()) return this.begin('temp', room, w);
  }
  update(dt, room, w) {
    if (this.blockT > 0) this.blockT -= dt;
    if (!this.cur) { this._trigger(room, w); if (!this.cur) return; }
    const g = this.cur, s = g.d.step(room, w, g, dt);
    this.s = s;
    if (!s) { this.finish(room, w); return; }
    if (s.done) { this.doneT += dt; if (this.doneT > 6) { this.finish(room, w); return; } }
    this._render(s, g);
  }
  _render(s, g) {
    const sig = g.id + '|' + s.n + '|' + s.title + '|' + s.text + '|' + (s.button || '') + '|' + (s.done ? 1 : 0);
    if (sig === this.sig) return; this.sig = sig;
    const dots = Array.from({ length: s.of }, (_, i) => (i + 1 < s.n ? '&#9679;' : i + 1 === s.n ? '<span class="gcur">&#9679;</span>' : '&#9675;')).join(' ');
    this.el.style.display = 'block';
    this.el.innerHTML = `<div class="gh"><span>GUIDED WALKTHROUGH: ${g.d.title}</span><span>STEP ${s.n} / ${s.of} &nbsp; ${dots}</span></div><div class="gt">${s.title}</div><div class="gx">${s.text}</div>
      <div class="gf"><span class="gnote">${s.note || (s.freeze ? 'time is paused' : 'time is running')}</span><span>${s.button ? `<button class="gbtn" id="gd-go">${s.button}</button> ` : ''}<button class="gskip" id="gd-skip">skip guide</button></span></div>`;
    const go = $('#gd-go'), sk = $('#gd-skip'), room = this.app.room, w = this.app.world;
    if (go) go.onclick = () => { Sound.play('click', { vol: 0.5 }); if (s.done) this.finish(room, w); else if (s.onButton) s.onButton(); };
    sk.onclick = () => { Sound.play('click', { vol: 0.4 }); this.skip(room, w); };
  }
}
