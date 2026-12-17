/* audio.js - Web Audio wrapper: SFX buffers, loops, music with fades. Sounds are made with ElevenLabs
   (SFX + music) and a few seamless loops synthesised offline. Autoplay rules: the context starts on the first click. */
'use strict';
const Sound = (() => {
  let ctx = null, master = null, sfxBus = null, musBus = null;
  const buffers = {}, loops = {};
  let music = null, musicName = null, muted = false;
  const vol = { master: 0.9, sfx: 0.9, music: 0.6 };
  const names = ['horn', 'roar', 'sonar', 'impact', 'alarm', 'wrench', 'hiss', 'flicker', 'click', 'pickup', 'implode', 'creak', 'sting', 'cash', 'hum', 'compressor', 'bubbles', 'menu_theme', 'voyage_drone',
    'lev_roar', 'lev_hum', 'lev_flee', 'fish_spawn', 'fish_attack', 'lev_spawn', 'valve', 'install', 'gasp', 'sizzle', 'ice', 'popup'];
  // when a new sound file is missing, an older one stands in so that nothing is ever silent by accident
  const ALIAS_RATE = { lev_roar: 0.5, lev_flee: 0.55, install: 0.75, sizzle: 1.6, valve: 0.8 };   // a pitch change makes the stand-in sound different from the original
  const ALIAS = { fish_spawn: 'sonar', fish_attack: 'roar', lev_spawn: 'lev_hum', valve: 'wrench', lev_roar: 'roar', lev_flee: 'horn', install: 'impact', gasp: 'hiss', sizzle: 'hiss', ice: 'creak', popup: 'click' };

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = vol.master; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
    musBus = ctx.createGain(); musBus.gain.value = vol.music; musBus.connect(master);
    return ctx;
  }
  async function loadAll(onProgress) {
    const c = ensure();
    if (!c) return;
    let n = 0;
    await Promise.all(names.map(async (nm) => {
      const src = (window.ASSETS && window.ASSETS.audio && window.ASSETS.audio[nm]);
      if (!src) { n++; return; }
      try {
        const buf = await (await fetch(src)).arrayBuffer();
        buffers[nm] = await new Promise((res, rej) => c.decodeAudioData(buf, res, rej));
      } catch (e) { /* a missing sound must never stop the game */ }
      n++; if (onProgress) onProgress(n / names.length);
    }));
  }
  // synthesised blips (no file needed): warning beeps and heart thumps
  function beep(freq = 900, dur = 0.1, v = 0.5, type = 'square') {
    if (muted || !ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(v * 0.25, ctx.currentTime + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(sfxBus); o.start(); o.stop(ctx.currentTime + dur + 0.02);
  }
  function thump(v = 0.5, freq = 60) {
    if (muted || !ctx) return; for (const d of [0, 0.16]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(freq * 1.6, ctx.currentTime + d); o.frequency.exponentialRampToValueAtTime(freq * 0.6, ctx.currentTime + d + 0.14);
      g.gain.setValueAtTime(0, ctx.currentTime + d); g.gain.linearRampToValueAtTime(v, ctx.currentTime + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.16); o.connect(g); g.connect(sfxBus); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.2); }
  }
  // synthesised digital corruption: bursts of stepped noise (used by THE NULL). No sample file needed.
  function glitch(v = 0.5, dur = 0.35) {
    if (muted || !ctx) return; const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let h = 0, k = 0;
    for (let i = 0; i < n; i++) { if (k-- <= 0) { h = Math.random() * 2 - 1; k = 8 + Math.floor(Math.random() * 90); } const gate = Math.sin(i / n * Math.PI * (3 + Math.random() * 0.1)) > -0.2 ? 1 : 0.15; d[i] = h * gate * (1 - i / n); }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = v * 0.6; s.connect(g); g.connect(sfxBus); s.start();
  }
  // ---- synthesised chase music for the final ascent (no sample): kick, hats, a rising bass ostinato and tritone stabs. k = 0..1 intensity
  let chaseT = null, chaseI = 0, chaseK = 0;
  function _mv(type, f, t, dur, v, f2) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(musBus || sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function chase(on, k) {
    if (k != null) chaseK = k; if (!ctx) return;
    if (!on) { if (chaseT) { clearTimeout(chaseT); chaseT = null; } return; }
    if (chaseT) return; chaseI = 0;
    const NOTES = [0, 0, 3, 0, 5, 0, 3, 7, 0, 0, 3, 0, 6, 5, 3, 1];
    const tick = () => {
      const bpm = 138 + chaseK * 42, step = 60 / bpm / 2; chaseT = setTimeout(tick, step * 1000);
      if (muted || !ctx) return; const t = ctx.currentTime + 0.03, i = chaseI++, n = NOTES[i % 16];
      if (i % 2 === 0) _mv('sine', 130, t, 0.2, 0.9, 42);
      if (i % 4 === 2) _mv('square', 190, t, 0.07, 0.12 + chaseK * 0.1, 120);
      if (chaseK > 0.2 && i % 2 === 1) _mv('square', 5200, t, 0.03, 0.04, 4800);
      _mv('sawtooth', 55 * Math.pow(2, n / 12), t, step * 0.9, 0.22 + chaseK * 0.12);
      if (i % 16 === 0 || (chaseK > 0.6 && i % 8 === 6)) { _mv('sawtooth', 220, t, step * 3, 0.1 + chaseK * 0.08); _mv('sawtooth', 311, t, step * 3, 0.09 + chaseK * 0.08); }
      if (chaseK > 0.45 && i % 32 >= 24) _mv('triangle', 440 * Math.pow(2, ((i % 8) * 2) / 12), t, step * 0.8, 0.08);
    };
    tick();
  }
  function chaseSet(k) { chaseK = k; }
  function unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); }
  function play(name, o = {}) {
    if (!buffers[name] && ALIAS[name]) { if (!o.rate && ALIAS_RATE[name]) o = Object.assign({}, o, { rate: ALIAS_RATE[name] }); name = ALIAS[name]; }
    if (muted || !ctx || !buffers[name]) return null;
    const s = ctx.createBufferSource(); s.buffer = buffers[name];
    const g = ctx.createGain(); g.gain.value = (o.vol == null ? 1 : o.vol);
    let node = g;
    if (o.pan != null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p); node = p; }
    s.playbackRate.value = o.rate || 1;
    s.connect(g); node.connect(sfxBus); s.start(0, o.offset || 0);
    return { src: s, gain: g };
  }
  // looping sound that can be faded / retuned; returns a handle
  function loop(name, v = 0.5) {
    if (!ctx || !buffers[name]) return null;
    if (loops[name]) return loops[name];
    const s = ctx.createBufferSource(); s.buffer = buffers[name]; s.loop = true;
    const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(sfxBus); s.start();
    const h = { src: s, gain: g, target: v, set(vv, t = 0.3) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.linearRampToValueAtTime(muted ? 0 : vv, ctx.currentTime + t); }, rate(r) { s.playbackRate.value = r; } };
    h.set(v, 1.0); loops[name] = h; return h;
  }
  function stopLoop(name) { const h = loops[name]; if (h) { h.set(0, 0.3); setTimeout(() => { try { h.src.stop(); } catch (e) { /* */ } }, 400); delete loops[name]; } }
  function playMusic(name, v = 1, fade = 2) {
    if (!ctx || musicName === name) return;
    stopMusic(fade);
    if (!buffers[name]) return;
    const s = ctx.createBufferSource(); s.buffer = buffers[name]; s.loop = true;
    const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(musBus); s.start();
    g.gain.linearRampToValueAtTime(v, ctx.currentTime + fade);
    music = { src: s, gain: g }; musicName = name;
  }
  function stopMusic(fade = 1) {
    if (!music) return; const m = music; music = null; musicName = null;
    m.gain.gain.cancelScheduledValues(ctx.currentTime); m.gain.gain.setValueAtTime(m.gain.gain.value, ctx.currentTime);
    m.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
    setTimeout(() => { try { m.src.stop(); } catch (e) { /* */ } }, fade * 1000 + 100);
  }
  function stopAll() { chase(false); Object.keys(loops).forEach(stopLoop); stopMusic(0.5); }
  function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : vol.master; }
  function setVol(k, v) { vol[k] = v; if (k === 'sfx' && sfxBus) sfxBus.gain.value = v; if (k === 'music' && musBus) musBus.gain.value = v; if (k === 'master' && master && !muted) master.gain.value = v; }
  return { loadAll, unlock, glitch, chase, chaseSet, beep, thump, play, loop, stopLoop, playMusic, stopMusic, stopAll, setMuted, setVol, vol, get muted() { return muted; }, get ready() { return !!ctx; } };
})();
