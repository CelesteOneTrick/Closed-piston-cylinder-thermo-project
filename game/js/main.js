/* main.js - ties the game together: loading, saves, intro, facility <-> voyage flow, tutorial cards, game loop, hints, pause, results. */
'use strict';
const SAVE_KEY = 'dse_voyage_save_v3', FREE_KEY = 'dse_free_save_v3', DEBUG_KEY = 'dse_debug_save_v3';
const emptyInstalled = () => { const o = {}; for (const c of COMPONENTS) o[c.id] = []; return o; };
// old saves had three fixed slots with nulls: now every owned upgrade is simply fitted
const normSave = (s) => { if (!s) return s; s.installed = s.installed || {}; for (const c of COMPONENTS) s.installed[c.id] = (s.installed[c.id] || []).filter(Boolean); for (const id of (s.owned || [])) { const c = UPG[id] && UPG[id].comp; if (c && !s.installed[c].includes(id)) s.installed[c].push(id); } s.guided = s.guided || {}; return s; };
const newSave = () => ({ mode: 'voyage', vi: 1, sel: 1, money: 0, owned: [], installed: emptyInstalled(), finished: false, wins: 0, tut: {}, guided: {} });
const newDebug = () => ({ mode: 'voyage', vi: 6, sel: 1, money: 99999999, owned: [], installed: emptyInstalled(), finished: false, wins: 0, tut: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }, guided: {}, debug: true });
const newFree = () => ({ mode: 'free', vi: 1, sel: 1, money: 0, owned: [], installed: emptyInstalled(), bestFree: 0, tut: {}, guided: {} });
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const INTRO = [
  ['THE MARIANA TRENCH', 'Eleven kilometres of black water lie between you and the deepest point on Earth.'],
  ['SIX VOYAGES', 'Each dive goes deeper than the last. You start with nothing. Collect samples for the labs, reach the target depth for the bonus, and spend it on the submersible.'],
  ['NEW DANGERS EACH DIVE', 'Voyage by voyage the trench shows you more: air, the Gaunt, the Vigil, ballast, hot and cold water, and sometimes things nobody has named. You will be taught each one the first time it appears.'],
];
const KEYBINDS = [
  ['Dive / steer', 'Click and HOLD the wheel (mouse left or right of its centre turns). Or hold W to dive, A / D to steer. The sub only moves while you hold.'],
  ['Look around', 'Move the mouse to the left or right edge of the screen, or press Q / E, or the arrow keys.'],
  ['Exterior lights', 'L: switch on / off. Tap L quickly (4 times) to FLASH the lights.'],
  ['Horn', 'Hold Space or H (or hold the red horn button) until the signal bar is full.'],
  ['Oxygen room', 'F: go to the oxygen room (left) and back. Click valves, tanks; hold the flywheel.'],
  ['Buoyancy room', 'B: go to the ballast room (right) and back. Click the heat / cool levers and the weights.'],
  ['Pause / sound', 'Esc: pause.  M: mute.'],
];

class App {
  constructor() {
    this.assets = { img: {}, src: (window.ASSETS && window.ASSETS.img) || {}, anchors: (window.ASSETS && window.ASSETS.anchors) || {} };
    this.state = 'loading'; this.paused = false; this.world = null; this.last = performance.now(); this.hudAcc = 0; this.ending = false; this.subT = 0;
    this.mode = window.GAME_MODE || 'new';
    this.stage = $('#stage'); this.cv = $('#gl'); this.tagEl = $('#tag');
    this.fit(); window.addEventListener('resize', () => this.fit());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'voyage' && !this.world.done) this.pause(true); });
  }
  fit() {
    const w = window.innerWidth, h = window.innerHeight, s = Math.min(w / 1280, h / 720);
    this.stage.style.transform = `scale(${s})`; this.scale = s;
  }
  stageRect() { return this.cv.getBoundingClientRect(); }
  setCursor(c) { if (this._cur !== c) { this._cur = c; this.cv.style.cursor = c; } }
  has(f) { const w = this.world; if (!w) return false; return f === 'o2room' ? !!w.F.o2 : f === 'buoyroom' ? !!w.F.buoy : false; }
  walletNow() { return (this.save ? this.save.money : 0) + (this.world ? this.world.earned : 0); }
  walletPop(v) { const el = $('#wallet'); el.innerHTML = `+$${fmt(v)}<small>WALLET $${fmt(this.walletNow())}</small>`; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  say(msg, t = 4) { const el = $('#subtitle'); el.textContent = msg; this.subT = t; }

  // ---------------------------------------------------------------------------------- start up
  async init() {
    const names = ['control', 'o2', 'buoy', 'side', 'front', 'top', 'menu', 'wheel', 's_rock', 's_barrel', 's_beam', 's_crate', 'n_eye', 'n_mouth'];
    const fill = $('#loadfill'); let n = 0;
    try {
      await Promise.all(names.map(async (k) => { const im = await loadImage(this.assets.src[k]); this.assets.img[k.replace(/^s_/, '')] = im; if (k.startsWith('s_')) this.assets.img[k] = im; fill.style.width = (++n / (names.length + 1) * 90) + '%'; }));
      await Sound.loadAll();
      fill.style.width = '96%';
      this.warp = new Warp(this.cv);
      this.room = new Room(this); this.facility = new Facility(this); this.guide = new Guide(this);
    } catch (e) {
      $('#loading').innerHTML = `<h1>COULD NOT START</h1><div style="max-width:640px;text-align:center;line-height:1.6">${String(e.message || e)}<br><br>This game needs a browser with WebGL (Chrome, Edge or Firefox with hardware acceleration on).</div>`;
      console.error(e); return;
    }
    this._bind(); this.loadSave();
    fill.style.width = '100%';
    $('#loading').innerHTML = `<h1>DEEP SEA EXPLORER</h1><div style="color:#9b8e72;margin-bottom:22px">${this.mode === 'debug' ? 'DEBUG MODE: ALL VOYAGES UNLOCKED, UNLIMITED MONEY' : this.mode === 'free' ? 'FREE PLAY' : this.mode === 'continue' ? 'CONTINUE' : this.mode === 'tour' ? 'TUTORIAL: SUBMARINE TOUR' : 'NEW GAME'}</div><button class="btn big" id="ld-go">CLICK TO ENTER</button><div style="margin-top:16px;color:#6a5b44;font-size:13px">headphones recommended</div>`;
    $('#ld-go').addEventListener('click', () => { Sound.unlock(); $('#loading').style.display = 'none'; this.begin(); });
    window.__game = this;
    this.frame = this.frame.bind(this); requestAnimationFrame(this.frame);
  }
  loadSave() {
    if (this.mode === 'tour') { this.save = newSave(); this.save.tut = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }; this.save.guided = {}; normSave(this.save); return; }
    if (this.mode === 'debug') { this.save = Store.get(DEBUG_KEY, null) || newDebug(); this.save.vi = 6; this.save.debug = true; if (this.save.money < 5e6) this.save.money = 99999999; }
    else if (this.mode === 'free') this.save = Store.get(FREE_KEY, null) || newFree();
    else if (this.mode === 'continue') { this.save = Store.get(SAVE_KEY, null); if (!this.save) { this.mode = 'new'; this.save = newSave(); } }
    else {                                                   // 'new': never wipe real progress without asking
      const old = Store.get(SAVE_KEY, null);
      this.existing = old && (old.wins > 0 || old.vi > 1 || (old.owned && old.owned.length > 0) || old.money > 0) ? old : null;
      this.save = this.existing || newSave(); if (!this.existing) Store.set(SAVE_KEY, this.save);
    }
    if (!this.save.sel) this.save.sel = this.save.vi; if (!this.save.tut) this.save.tut = {}; if (!this.save.guided) this.save.guided = {}; normSave(this.save);
    this.fresh = this.mode === 'new' && !this.existing;
  }
  persist() { if (this.mode === 'tour') return; Store.set(this.mode === 'debug' ? DEBUG_KEY : this.save.mode === 'free' ? FREE_KEY : SAVE_KEY, this.save); }
  begin() {
    if (this.mode === 'tour') { this.startTour(); return; }
    if (this.mode === 'new' && this.existing) { this.confirmNew(); return; }
    if (this.mode === 'new') this.intro(0); else this.toFacility();
  }
  confirmNew() {
    const el = $('#brief'), s = this.existing; el.style.display = 'flex'; el.onclick = null; this.state = 'intro';
    el.innerHTML = `<h2>SAVED GAME FOUND</h2><h1>START OVER?</h1><p>You have a saved expedition: voyage ${s.vi} of 6, $${fmt(s.money)}, ${s.owned.length} upgrade(s) owned.<br>Starting a new game erases it.</p>
      <div style="display:flex;gap:18px;margin-top:20px"><button class="btn big" id="cn-keep">CONTINUE SAVED GAME</button><button class="btn ghost" id="cn-new">ERASE AND START NEW</button></div>`;
    $('#cn-keep').onclick = () => { el.style.display = 'none'; this.mode = 'continue'; this.fresh = false; this.toFacility(); };
    $('#cn-new').onclick = () => { this.save = newSave(); this.existing = null; Store.set(SAVE_KEY, this.save); this.fresh = true; el.style.display = 'none'; this.intro(0); };
  }
  intro(i) {
    const el = $('#brief'); el.style.display = 'flex'; this.state = 'intro';
    if (i >= INTRO.length) { el.style.display = 'none'; this.toFacility(); return; }
    const [h, p] = INTRO[i];
    el.innerHTML = `<h2>${i + 1} / ${INTRO.length}</h2><h1>${h}</h1><p>${p}</p><p class="go">click to continue</p>`;
    el.onclick = () => { Sound.play('click', { vol: 0.5 }); this.intro(i + 1); };
    if (i === 0) Sound.playMusic('menu_theme', 0.7, 3);
  }
  toFacility() {
    Deaths.stop(); $('#brief').style.display = 'none'; $('#result').style.display = 'none'; $('#scare').style.display = 'none'; $('#hud').style.display = 'none'; $('#tag').style.display = 'none';
    this.state = 'facility'; this.room.world = null; Sound.stopAll(); this.facility.open();
    if (this.fresh) { this.fresh = false; this.facility.toast('Click a lettered dot on the submersible to inspect it. Buy upgrades, then DESCEND.'); }
  }

  // ---------------------------------------------------------------------------------- tutorial cards ("NEW MECHANIC UNLOCKED!")
  tutorialsFor(sel, free) { const out = []; const list = free ? [1, 2, 3, 4] : [sel]; for (const v of list) for (const c of (TUTORIALS[v] || [])) out.push(Object.assign({ v }, c)); return out; }
  unseen(sel, free) { const key = free ? 'free' : sel; return this.tutorialsFor(sel, free).length && !(this.save.tut && this.save.tut[key]); }
  showTutorial(cards, done, from = 0) {
    const el = $('#tut'); el.style.display = 'flex'; let i = from;
    const draw = () => {
      const c = cards[i], last = i === cards.length - 1;
      el.innerHTML = `<div class="tcard"><button class="tclose" id="tt-x" title="Close">&times;</button><div class="thd">${c.title}</div><div class="ticon"><canvas id="tt-ic" width="104" height="104"></canvas></div><div class="tsub">${c.head}</div><div class="tbody2" id="tt-body"></div>
        <div class="tfoot"><span class="tdots">${cards.map((_, k) => (k === i ? '&#9679;' : '&#9675;')).join(' ')}</span><span>${cards.length > 1 && !last ? '<button class="tskip" id="tt-skip">skip all</button> ' : ''}<button class="tgo" id="tt-go">${last ? 'GOT IT!' : 'NEXT'}</button></span></div></div>`;
      tutIcon($('#tt-ic'), c.icon); Sound.play('popup', { vol: 0.7 });
      // typewriter: the text appears letter by letter, but a click shows it all
      const body = $('#tt-body'), html = c.body, plain = html.replace(/<[^>]+>/g, ''); let n = 0, full = false;
      const finish = () => { full = true; body.innerHTML = html; };
      const tick = () => { if (full || !body.isConnected) return; n += 2; if (n >= plain.length) { finish(); return; } body.innerHTML = partial(html, n); setTimeout(tick, 16); };
      tick(); body.onclick = finish;
      const next = () => { if (!full) { finish(); return; } Sound.play('click', { vol: 0.5 }); if (last) { el.style.display = 'none'; done && done(); } else { i++; draw(); } };
      $('#tt-go').onclick = next; $('#tt-x').onclick = () => { el.style.display = 'none'; done && done(); }; const sk = $('#tt-skip'); if (sk) sk.onclick = () => { el.style.display = 'none'; done && done(); };
    };
    draw();
  }

  // ---------------------------------------------------------------------------------- a voyage
  startVoyage() {
    const s = this.save, free = s.mode === 'free', stats = computeStats(s.installed);
    this.world = new World({ mode: free ? 'free' : 'voyage', vi: s.sel, stats, seed: (Date.now() ^ (s.wins * 7919)) & 0xffffff });
    if (this.finale) { this.finale.stop(); this.finale = null; } $('#fin').style.display = 'none'; $('#radio').style.display = 'none'; $('#hud').style.display = '';
    this.ending = false; this.paused = false; this.state = 'brief'; this.facility.close(); Sound.stopAll(); Deaths.stop();
    const V = VOYAGES[s.sel - 1], el = $('#brief'); el.style.display = 'flex';
    const news = free ? 'Every danger is switched on and keeps growing.' : ['This is the first dive: learn to steer, dodge debris and watch the pressure. Collect samples for money.', 'NEW: oxygen and the horn. The Gaunt follows the sub in the dark.', 'NEW: ballast control in the buoyancy room, and the Vigil, far bigger than the Gaunt, in the deep.', 'NEW: hot and cold water zones. All dangers are active from now on.', 'Everything is active. Deeper means more pressure and more hunters in the deep.', 'The bottom of the world. Everything is active and faster.'][V.n - 1];
    const tips = free ? 'No depth target. No pressure limit. Survive as long as you can: the dangers keep growing.' : `${news}<br>Hull rating ${stats.hullMax.toFixed(0)} MPa. This dive reaches ${(pExt(V.depth) / 1e6).toFixed(1)} MPa: below the rating the hull is slowly crushed, so dive efficiently.`;
    el.innerHTML = free
      ? `<h2>FREE PLAY</h2><h1>SURVIVE</h1><p>${tips}</p><p class="go">click to dive</p>`
      : `<h2>VOYAGE ${V.n} OF 6</h2><h1>${V.name.toUpperCase()}</h1><p>Target depth ${fmt(V.depth)} m &nbsp;&middot;&nbsp; completion bonus $${fmt(V.bonus)}</p><p>${tips}</p><p class="go">click to dive</p>`;
    el.onclick = () => {
      el.onclick = null; el.style.display = 'none';
      const key = free ? 'free' : s.sel, cards = this.tutorialsFor(s.sel, free);
      if (cards.length && !(s.tut && s.tut[key])) { s.tut = s.tut || {}; s.tut[key] = true; this.persist(); this.showTutorial(cards, () => this.enterVoyage()); }
      else this.enterVoyage();
    };
  }
  // jump straight to the end of voyage 6 (free play, debug mode, or after one ending has been seen): the same finale, no reward
  startFinale() {
    const s = this.save, w = new World({ mode: 'voyage', vi: 6, stats: computeStats(s.installed), seed: (Date.now() & 0xffffff) });
    w.finaleOnly = true; w.depth = w.cfg.depth; w.fin = { t: 0 };
    if (this.finale) { this.finale.stop(); this.finale = null; } $('#result').style.display = 'none'; $('#death').style.display = 'none'; $('#radio').style.display = 'none';
    this.world = w; this.ending = false; this.paused = false; this.guide.reset(); this.facility.close(); Sound.stopAll(); this.enterVoyage();
  }
  // the Tutorial from the main menu: a calm dive in the real submarine with an interactive tour (see TOUR in guide.js)
  startTour() {
    const w = new World({ mode: 'voyage', vi: 4, stats: baseStats(), seed: 4242 }); w.tour = true;
    for (const k of ['dTimer', 'sTimer', 'fuseTimer', 'nextCreature', 'nextLev', 'biasTimer', 'buoyTimer', 'envTimer', 'gTimer', 'wTimer']) w[k] = 1e9;
    this.world = w; this.ending = false; this.paused = false; this.tourEnd = false; $('#brief').style.display = 'none'; $('#result').style.display = 'none'; this.guide.reset();
    this.facility.close(); Sound.stopAll(); this.enterVoyage(); $('#help').style.display = 'none';
  }
  tourFinished() {
    const el = $('#brief'); el.style.display = 'flex'; el.onclick = null; this.tourEnd = true;
    el.innerHTML = `<h2>TOUR COMPLETE</h2><h1>YOU ARE READY</h1><p>Wheel, pressure, lights, fuse, horn, oxygen, ballast, radar, the sea, and the three things that hunt in it. Go back to the menu and start your first voyage, or take the tour again.</p>
      <div style="display:flex;gap:18px;margin-top:20px"><button class="btn big" id="tr-again">TAKE THE TOUR AGAIN</button></div>`;
    $('#tr-again').onclick = () => { Sound.play('click'); this.startTour(); };
  }
  enterVoyage() {
    Sound.unlock(); this.state = 'voyage'; this.room.enter(this.world); $('#hud').style.display = 'block'; this.onView('front');
    if (!this.flagGuided('fuse') && (this.world.vi === 1 || this.world.free)) this.world.fuseTimer = Math.min(this.world.fuseTimer, 24);   // the fuse minigame is taught early, not at a random moment
    Sound.playMusic('voyage_drone', 0.5, 4); Sound.play('sonar', { vol: 0.4 });
    this.t0 = performance.now(); this.subT = 0; $('#subtitle').textContent = '';
  }
  flagGuided(id) { return !!(this.save && this.save.guided && this.save.guided[id]); }
  onView(v) {
    const L = $('#btn-left'), Rr = $('#btn-right');
    if (v === 'front') { L.style.display = this.has('o2room') ? 'block' : 'none'; Rr.style.display = this.has('buoyroom') ? 'block' : 'none'; L.innerHTML = '&#9664; OXYGEN ROOM [F]'; Rr.innerHTML = 'BUOYANCY ROOM [B] &#9654;'; }
    else if (v === 'o2') { L.style.display = 'none'; Rr.style.display = 'block'; Rr.innerHTML = 'CONTROL ROOM &#9654;'; }
    else { Rr.style.display = 'none'; L.style.display = 'block'; L.innerHTML = '&#9664; CONTROL ROOM'; }
    if (v !== 'front') this.setCursor('');
  }
  checkEnd() {
    const w = this.world; if (!w.done || this.ending) return; this.ending = true;
    if (w.win) { setTimeout(() => this.showResult(), 900); return; }
    const r = w.reason === 'heat' ? 'heat' : w.reason;
    $('#tag').style.display = 'none'; this.setCursor('');
    if (r === 'hull') { this.room.shake = 1.4; this.room.flash = 1; }
    Deaths.play(r, $('#death'), () => this.showResult());
  }
  showResult() {
    const w = this.world, s = this.save, el = $('#result'), free = s.mode === 'free', p = w.payout();
    this.state = 'result'; Sound.stopAll(); Deaths.stop(); this.guide && this.guide.reset(); $('#scare').style.display = 'none'; $('#hud').style.display = 'none'; $('#tag').style.display = 'none';
    if (w.finaleOnly) {
      const sn = s.endings || {}, both = sn.return && sn.discovery;
      el.innerHTML = w.win ? `<h1 class="win">${w.ending === 'discovery' ? 'THE DISCOVERY' : 'THE RETURN'}</h1><p>${both ? 'You have seen both endings.' : 'One ending is still waiting: open the facility, pick voyage 6 and press THE FINALE.'}</p><button class="btn big" id="rs-go">BACK TO THE FACILITY</button>` : `<h1 class="fail">THE FINALE ENDED</h1><p>No reward for a replay. You can try again from the facility.</p><button class="btn big" id="rs-go">BACK TO THE FACILITY</button>`;
      el.style.display = 'flex'; $('#rs-go').onclick = () => { Sound.play('click'); this.toFacility(); }; return;
    }
    let head, sub, rows = '', next = 'RETURN TO FACILITY';
    if (free) {
      const t = w.t, best = Math.max(s.bestFree || 0, t), newBest = t > (s.bestFree || 0); s.bestFree = best; this.persist();
      [head, sub] = FAIL_TEXT[w.reason] || ['SUBMERSIBLE LOST', ''];
      rows = `<div class="row"><span>SURVIVED</span><b>${mmss(t)}</b></div><div class="row"><span>DEPTH REACHED</span><b>${fmt(w.depth)} m</b></div><div class="row"><span>SAMPLES</span><b>${w.sampleCount}</b></div><div class="row"><span>BEST TIME</span><b>${mmss(best)} ${newBest ? ' NEW!' : ''}</b></div>`;
      el.innerHTML = `<h1 class="fail">${head}</h1><p>${sub}</p><div class="box">${rows}</div><button class="btn big" id="rs-go">${next}</button>`;
    } else {
      const V = VOYAGES[w.vi - 1], replay = w.vi < s.vi;
      let total = p.total; if (replay && w.win) total = Math.round(p.bonus * 0.5) + p.samples + Math.round((p.perf || 0) * 0.5);
      s.money += total;
      if (w.win) { s.wins++; if (w.vi === s.vi) { if (s.vi < 6) { s.vi++; } else s.finished = true; } s.sel = Math.min(s.vi, 6); }
      this.persist();
      if (w.win) {
        head = w.vi === 6 ? 'THE CHALLENGER DEEP' : 'VOYAGE COMPLETE'; sub = w.vi === 6 ? 'You touched the bottom of the world. The expedition is complete. You can keep replaying any dive.' : `${V.name}: reached ${fmt(V.depth)} m.`;
        Sound.play('cash', { vol: 0.8 });
      } else { [head, sub] = FAIL_TEXT[w.reason] || ['SUBMERSIBLE LOST', '']; }
      rows = `<div class="row"><span>DEPTH</span><b>${fmt(w.depth)} / ${fmt(V.depth)} m</b></div><div class="row"><span>SAMPLES</span><b>${w.sampleCount} ($${fmt(p.samples)}${w.win ? '' : ', only 10% kept'})</b></div>`
        + (w.win ? `<div class="row"><span>COMPLETION BONUS${replay ? ' (replay: half)' : ''}</span><b>$${fmt(replay ? Math.round(p.bonus * 0.5) : p.bonus)}</b></div>` : '')
        + `<div class="row"><span>EARNED</span><b>$${fmt(total)}</b></div><div class="row"><span>BALANCE</span><b>$${fmt(s.money)}</b></div><div class="row"><span>HITS / SCARES</span><b>${w.hits} / ${w.scares}</b></div>`;
      next = w.win ? (w.vi === 6 ? 'BACK TO THE FACILITY' : 'NEXT VOYAGE: UPGRADE THE SUB') : 'RETURN TO FACILITY AND RETRY';
      let rep = '';
      if (w.win && p.grade) {                                           // the voyage report card
        const G = p.grade, gc = G.letter[0] === 'A' ? '#7dff9a' : G.letter[0] === 'B' ? '#c9ff8a' : G.letter[0] === 'C' ? '#ffd24a' : '#ff7a5a';
        rep = `<div class="report"><div class="rp-head"><div><div class="rp-t">VOYAGE ${w.vi} COMPLETE</div><div class="rp-s">Successful</div></div><div class="rp-grade" style="color:${gc}">${G.letter}</div></div>
          <div class="rp-tab">${G.parts.map((q) => `<div class="row"><span>${q.label}</span><b>${q.val}</b></div>`).join('')}</div>
          <div class="rp-rew"><span>Rewards</span><b>+$${fmt(total)}</b></div><div class="rp-note">Completion reward $${fmt(replay ? Math.round(p.bonus * 0.5) : p.bonus)} + samples $${fmt(p.samples)} + performance bonus $${fmt(replay ? Math.round(p.perf * 0.5) : p.perf)}${replay ? ' (replay: half bonuses)' : ''}</div></div>`;
      }
      el.innerHTML = `<h1 class="${w.win ? 'win' : 'fail'}">${head}</h1><p>${sub}</p>${rep || ''}<div class="box">${rows}</div><button class="btn big" id="rs-go">${next}</button>`;
    }
    el.style.display = 'flex'; $('#rs-go').onclick = () => { Sound.play('click'); this.toFacility(); };
  }

  // ---------------------------------------------------------------------------------- pause / hints / input
  pause(on) {
    if (this.state !== 'voyage') return; this.paused = on; $('#pause').style.display = on ? 'flex' : 'none';
    if (on) { this.room.drag = null; this.room.keys = {}; }
  }
  hudTick(dt) {
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) $('#subtitle').textContent = ''; }
    this.hudAcc += dt; if (this.hudAcc < 0.1) return; this.hudAcc = 0;
    { const rd = this.world && this.world.radio, box = $('#radio'); if (rd && rd.t > 0 && !this.finale) { if (box.style.display !== 'block') { box.style.display = 'block'; Sound.glitch(0.2, 0.25); Sound.beep(1300, 0.05, 0.25); } box.firstChild.textContent = '\u25CF TRANSMISSION  //  SURFACE ORGANISATION'; box.lastChild.textContent = rd.txt; } else if (box.style.display !== 'none') box.style.display = 'none'; }
    const w = this.world, r = this.room, h = $('#hint'), c = w.creature, L = w.lev, front = r.view === 'front'; let t = '';
    if (!this.subT && w.panel.t > 0 && w.panel.msg && r.view !== 'buoy') $('#subtitle').textContent = w.panel.msg; else if (!this.subT && !(w.panel.t > 0)) $('#subtitle').textContent = '';
    if (L.state === 'windup' || (L.state === 'approach' && L.z < 40)) t = front ? (w.fuse ? 'THE VIGIL IS CLOSE: FLASH THE LIGHTS! TAP L, L, L, L' : 'FUSE BLOWN: REPAIR IT ON THE LEFT PANEL, THEN FLASH THE LIGHTS!') : 'IT IS HERE: GO BACK TO THE CONTROL ROOM!';
    else if (c.state === 'windup' || (c.state === 'approach' && c.z < 26)) t = front ? 'IT IS COMING: HOLD THE HORN!' : 'IT IS HERE: GO BACK TO THE CONTROL ROOM!';
    else if (c.state === 'approach' || L.state === 'approach') t = front ? 'SOMETHING IS IN THE WATER... BE READY' : '';
    else if (w.F.o2 && w.o2 < 30 && r.view !== 'o2') t = 'OXYGEN LOW: GO TO THE OXYGEN ROOM [F]';
    else if (w.dangerT > 1) t = w.Tcab < 19.5 ? 'CABIN TOO COLD: FIND A HOT ZONE ON THE RADAR' : 'CABIN TOO HOT: FIND A COLD ZONE ON THE RADAR';
    else if (w.F.buoy && w.alarm.buoy && r.view !== 'buoy') t = 'BALLAST OFF TARGET: BUOYANCY ROOM [B]';
    else if (!w.fuse && front) t = 'EXTERIOR LIGHTS OUT: REPAIR THE FUSE (LEFT PANEL)';
    else if (w.hornBroken && w.F.fish) t = 'HORN BROKEN: REPAIR IT AT THE MAINTENANCE PANEL';
    else if (front && w.hull < 30) t = 'HULL CRITICAL';
    else if (front && !w.free && w.depth < 1 && w.t > 3 && w.t < 40) t = 'CLICK AND HOLD THE WHEEL (OR HOLD W) TO DIVE';
    if (this.guide && this.guide.active) t = '';
    h.textContent = t; h.style.opacity = t ? 1 : 0;
  }
  _bind() {
    const cv = this.cv, R = this.room;
    cv.addEventListener('pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch (x) { /* */ } if (this.state === 'voyage' && !this.paused) R.down(e); });
    cv.addEventListener('pointermove', (e) => { if (this.state === 'voyage' && !this.paused) R.move(e); });
    cv.addEventListener('pointerup', (e) => { R.up(e); });
    cv.addEventListener('pointercancel', () => R.up());
    cv.addEventListener('pointerleave', () => R.leave());
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (this.state !== 'voyage') return;
      if (e.key === 'Escape') { this.pause(!this.paused); return; }
      if (this.paused) return;
      if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
      if (e.key === 'm' || e.key === 'M') { Sound.setMuted(!Sound.muted); return; }
      R.key(e.key, true);
    });
    window.addEventListener('keyup', (e) => { R.key(e.key, false); });
    window.addEventListener('blur', () => { R.keys = {}; });
    $('#b-full').addEventListener('click', () => { try { const r = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* not allowed here */ } });
    $('#btn-left').addEventListener('click', () => { if (this.state !== 'voyage' || this.paused) return; if (R.view === 'front') R.toggleRoom('o2'); else R.go('front'); });
    $('#btn-right').addEventListener('click', () => { if (this.state !== 'voyage' || this.paused) return; if (R.view === 'front') R.toggleRoom('buoy'); else R.go('front'); });
    $('#b-mute').addEventListener('click', () => Sound.setMuted(!Sound.muted));
    $('#b-pause').addEventListener('click', () => this.pause(true));
    $('#b-help').addEventListener('click', () => { this.pause(true); this.help(); });
    $('#pz-resume').addEventListener('click', () => this.pause(false));
    $('#pz-help').addEventListener('click', () => this.help());
    $('#pz-mute').addEventListener('click', () => Sound.setMuted(!Sound.muted));
    $('#pz-abort').addEventListener('click', () => { $('#pause').style.display = 'none'; this.paused = false; this.world.done = true; this.world.win = false; this.world.reason = 'hull'; this.world.hull = 0; this.ending = true; this.showResult(); });
  }
  help() {
    const el = $('#help'); el.style.display = 'flex'; const w = this.world, upto = w && !w.free ? w.vi : 4;
    el.innerHTML = `<div class="hbox"><h1>CONTROLS</h1><div class="hgrid">${KEYBINDS.map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('')}</div>
      <button class="btn" id="hp-tut">REPLAY THE TUTORIAL CARDS</button> <button class="btn" id="hp-gd">REPLAY ALL WALKTHROUGHS</button> <div id="hp-one" style="margin:10px 0">${[['fuse', 'LIGHT FUSE'], ['horn', 'THE GAUNT (HORN)'], ['repair', 'REPAIR'], ['o2', 'OXYGEN'], ['buoy', 'BUOYANCY'], ['temp', 'TEMPERATURE'], ['lev', 'THE VIGIL'], ['glitch', 'THE NULL']].map(([k, n]) => `<button class="btn small" data-gd="${k}">REPLAY: ${n}</button>`).join(' ')}</div> <div style="margin:6px 0"><button class="btn" id="hp-hl">MINIGAME HIGHLIGHTS: ${this.save.noHl ? 'OFF' : 'ON'}</button></div> <button class="btn ghost" id="hp-close">CLOSE</button><div id="hp-msg" style="margin-top:10px;color:#8fe39a;min-height:18px"></div></div>`;
    $('#hp-hl').onclick = () => { this.save.noHl = !this.save.noHl; this.persist(); $('#hp-hl').textContent = 'MINIGAME HIGHLIGHTS: ' + (this.save.noHl ? 'OFF' : 'ON'); $('#hp-msg').textContent = this.save.noHl ? 'The glowing rings and CLICK tags are hidden. The on-screen instructions still tell you what to do.' : 'Glowing rings and CLICK tags are back on.'; };
    $('#hp-close').onclick = () => { el.style.display = 'none'; };
    $('#hp-gd').onclick = () => { this.guide.replayAll(); $('#hp-msg').textContent = 'Done. Each minigame guide will start again the next time you open it (the fuse, horn, oxygen, buoyancy and temperature guides).'; };
    $$('#hp-one [data-gd]').forEach((b) => { b.onclick = () => { this.guide.replayOne(b.dataset.gd); $('#hp-msg').textContent = 'Done. Only the ' + b.textContent.replace('REPLAY: ', '').toLowerCase() + ' walkthrough will start again the next time it applies.'; }; });
    $('#hp-tut').onclick = () => { el.style.display = 'none'; const cards = []; for (let v = 1; v <= Math.min(4, upto); v++) for (const c of TUTORIALS[v] || []) cards.push(Object.assign({ v }, c)); this.showTutorial(cards, () => { el.style.display = 'flex'; }); };
  }

  // ---------------------------------------------------------------------------------- main loop
  frame(now) {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)); this.last = now;
    if (this.state === 'voyage') {
      if (!this.paused) { this.room.update(dt); if (this.world && this.world.fin && !this.finale) { this.finale = new Finale(this); this.finale.start(); } if (this.finale) this.finale.update(dt); this.checkEnd(); this.hudTick(dt); if (this.world && this.world.tour && this.world.tourDone && !this.tourEnd) this.tourFinished(); }
      this.room.render();
      $('#fadeov').style.opacity = this.room.fade;
    } else if (this.state === 'brief' || this.state === 'result') { $('#fadeov').style.opacity = 0; }
  }
}
// first n visible characters of an html string (tags are kept whole)
function partial(html, n) {
  let out = '', vis = 0, inTag = false, open = [];
  for (let i = 0; i < html.length; i++) { const ch = html[i];
    if (ch === '<') { inTag = true; const m = html.slice(i).match(/^<(\/?)(\w+)[^>]*>/); if (m) { if (m[1]) open.pop(); else if (!/br/i.test(m[2])) open.push(m[2]); } }
    out += ch; if (ch === '>' && inTag) inTag = false; else if (!inTag) { vis++; if (vis >= n) break; } }
  return out + open.reverse().map((t) => `</${t}>`).join('');
}
// the pictures on the tutorial cards
function tutIcon(cv, key) {
  const x = cv.getContext('2d'), s = 104, c = s / 2; x.clearRect(0, 0, s, s); x.lineCap = 'round'; x.lineJoin = 'round';
  const stroke = (col, w) => { x.strokeStyle = col; x.lineWidth = w; }, fill = (col) => { x.fillStyle = col; };
  if (key === 'wheel') { stroke('#ffe44a', 7); x.beginPath(); x.arc(c, c, 34, 0, TAU); x.stroke(); stroke('#fff', 5); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a) * 34, c + Math.sin(a) * 34); x.stroke(); } fill('#ffe44a'); x.beginPath(); x.arc(c, c, 9, 0, TAU); x.fill(); }
  else if (key === 'debris') { fill('#9a8a78'); x.beginPath(); x.moveTo(18, 70); x.lineTo(34, 30); x.lineTo(62, 22); x.lineTo(86, 52); x.lineTo(70, 80); x.lineTo(34, 84); x.closePath(); x.fill(); stroke('#fff', 4); x.stroke(); stroke('#ff5a4a', 6); x.beginPath(); x.moveTo(80, 14); x.lineTo(92, 26); x.moveTo(92, 14); x.lineTo(80, 26); x.stroke(); }
  else if (key === 'pressure') { stroke('#fff', 5); x.beginPath(); x.arc(c, c + 8, 36, Math.PI * 0.8, Math.PI * 2.2); x.stroke(); stroke('#ff5a4a', 5); x.beginPath(); x.arc(c, c + 8, 36, Math.PI * 1.85, Math.PI * 2.2); x.stroke(); stroke('#ffe44a', 6); x.beginPath(); x.moveTo(c, c + 8); x.lineTo(c + 22, c - 12); x.stroke(); fill('#fff'); x.beginPath(); x.arc(c, c + 8, 5, 0, TAU); x.fill(); }
  else if (key === 'lights') { fill('#ffe44a'); x.beginPath(); x.arc(28, c, 14, 0, TAU); x.fill(); x.globalAlpha = 0.55; x.beginPath(); x.moveTo(36, c - 10); x.lineTo(96, c - 38); x.lineTo(96, c + 38); x.lineTo(36, c + 10); x.closePath(); x.fill(); x.globalAlpha = 1; stroke('#fff', 4); x.beginPath(); x.arc(28, c, 14, 0, TAU); x.stroke(); }
  else if (key === 'oxygen') { fill('#6ad8ff'); rr(x, 34, 22, 36, 62, 14); x.fill(); stroke('#fff', 4); rr(x, 34, 22, 36, 62, 14); x.stroke(); fill('#fff'); x.fillRect(44, 12, 16, 12); x.font = 'bold 22px Anton, Impact, sans-serif'; x.textAlign = 'center'; fill('#08324a'); x.fillText('O2', c, 62); }
  else if (key === 'fish') { fill('#cfe3ff'); x.beginPath(); x.moveTo(12, c); x.quadraticCurveTo(48, 20, 86, c - 4); x.lineTo(96, c - 20); x.lineTo(96, c + 20); x.lineTo(86, c + 4); x.quadraticCurveTo(48, 84, 12, c); x.fill(); fill('#d33'); x.beginPath(); x.arc(34, c - 6, 5, 0, TAU); x.fill(); stroke('#fff', 3); x.beginPath(); x.moveTo(14, c + 6); x.lineTo(40, c + 10); x.stroke(); }
  else if (key === 'buoy') { stroke('#fff', 5); x.strokeRect(32, 16, 40, 72); fill('#ff8a40'); x.fillRect(35, 54, 34, 31); fill('#7a8a96'); x.fillRect(35, 42, 34, 10); fill('#ffe44a'); x.beginPath(); x.moveTo(c, 4); x.lineTo(c - 9, 14); x.lineTo(c + 9, 14); x.fill(); }
  else if (key === 'lev') { fill('#10202c'); x.beginPath(); x.ellipse(c, c + 12, 42, 28, 0, 0, TAU); x.fill(); stroke('#fff', 3); x.stroke(); stroke('#7affd8', 4); x.beginPath(); x.moveTo(c, c - 14); x.quadraticCurveTo(c + 8, 6, c + 26, 14); x.stroke(); fill('#bffff0'); x.beginPath(); x.arc(c + 26, 14, 8, 0, TAU); x.fill(); fill('#e8f3ee'); for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(26 + i * 9, c + 16); x.lineTo(31 + i * 9, c + 16); x.lineTo(28.5 + i * 9, c + 28); x.fill(); } }
  else if (key === 'radar') { stroke('#7dff9a', 4); x.beginPath(); x.arc(c, c, 38, 0, TAU); x.stroke(); x.beginPath(); x.arc(c, c, 22, 0, TAU); x.stroke(); fill('#ff6a3a'); x.beginPath(); x.arc(34, 38, 10, 0, TAU); x.fill(); fill('#6ad8ff'); x.beginPath(); x.arc(72, 68, 10, 0, TAU); x.fill(); stroke('#fff', 3); x.beginPath(); x.moveTo(c, c); x.lineTo(c + 30, c - 22); x.stroke(); }
}

window.addEventListener('DOMContentLoaded', () => { const app = new App(); app.init(); });
