/* facility.js - the marine facility: inspect the submersible from three angles, click a hotspot to see a component,
   buy / sell / drag-and-drop upgrades into slots, read the theory with a live simulation, refund, and DESCEND. */
'use strict';
class Facility {
  constructor(app) {
    this.app = app; this.root = $('#facility'); this.view = 'side'; this.sel = 'hull'; this.dragId = null; this.pick = null; this._fresh = new Set(); this.viz = null; this.vizRaf = 0;
    this.root.addEventListener('click', (e) => this._click(e)); this._dnd();
  }
  get save() { return this.app.save; }
  open() {
    const s = this.save; this.snapshot = JSON.stringify({ money: s.money, owned: s.owned, installed: s.installed });
    this.root.style.display = 'block'; this.render(); Sound.playMusic('menu_theme', 0.7, 2);
  }
  close() { this.root.style.display = 'none'; this.closeTheory(); }
  free() { return this.app.save.mode === 'free'; }
  money() { return this.free() ? Infinity : this.save.money; }
  fmtMoney() { return this.free() ? '∞' : '$' + fmt(this.save.money); }
  stats() { return computeStats(this.save.installed); }
  owned(id) { return this.save.owned.includes(id); }
  installedOf(cid) { return this.save.installed[cid]; }
  isInstalled(id) { const u = UPG[id]; return this.save.installed[u.comp].includes(id); }

  // ------------------------------------------------------------------------------------------ actions
  buy(id) {
    const u = UPG[id], s = this.save; if (this.owned(id)) return;
    if (!this.free()) { if (s.money < u.cost) { this.toast('Not enough money'); Sound.play('impact', { vol: 0.3, rate: 2 }); return; } s.money -= u.cost; }
    s.owned.push(id); Sound.play('cash', { vol: 0.7 });
    s.installed[u.comp].push(id); this._fresh.add(id); setTimeout(() => Sound.play('install', { vol: 0.8 }), 350);            // every upgrade is fitted at once: there is no slot limit
    this.app.persist(); this.render();
  }
  sell(id) {
    const u = UPG[id], s = this.save; if (!this.owned(id)) return;
    s.owned = s.owned.filter((x) => x !== id); s.installed[u.comp] = s.installed[u.comp].filter((x) => x !== id);
    if (!this.free()) s.money += Math.round(u.cost * 0.6); Sound.play('click', { vol: 0.7 }); this.app.persist(); this.render();
  }
  install(id, slot) {
    const u = UPG[id], slots = this.save.installed[u.comp]; if (!this.owned(id) || u.comp !== this.sel && false) return;
    const k = slots.indexOf(id); if (k >= 0) slots[k] = null; slots[slot] = id; this._fresh.add(id); setTimeout(() => Sound.play('install', { vol: 0.8 }), 350); this.app.persist(); this.render();
  }
  uninstall(cid, slot) { this.save.installed[cid][slot] = null; Sound.play('click', { vol: 0.6 }); this.app.persist(); this.render(); }
  refund() {
    const o = JSON.parse(this.snapshot); const s = this.save; s.money = o.money; s.owned = o.owned; s.installed = o.installed; Sound.play('cash', { vol: 0.5, rate: 0.7 });
    this.app.persist(); this.render(); this.toast('All changes this session undone');
  }
  toast(t) { const el = $('#fac-toast'); el.textContent = t; el.style.opacity = 1; clearTimeout(this._tt); this._tt = setTimeout(() => { el.style.opacity = 0; }, 1800); }
  descend() {
    const s = this.save, st = this.stats();
    this._warned = false; this.close(); this.app.startVoyage();
  }

  // ------------------------------------------------------------------------------------------ rendering
  render() {
    const s = this.save, st = this.stats(), C = COMP[this.sel], free = this.free();
    const V = free ? null : VOYAGES[s.sel - 1], need = free ? 0 : pExt(V.depth) / 1e6;
    const M = free ? null : pressureMargin(V, st), ok = free || M.cost < 45;
    const a = this.app.assets.anchors[this.view];
    const imgSrc = this.app.assets.src[this.view], sc = 760 / 1920;
    let html = `
    <div class="fac-top">
      <div class="fac-title">MARINE FACILITY</div>
      <div class="fac-sub">${free ? 'FREE PLAY &mdash; every upgrade is free, survive as long as you can' : `<span class="vsel"><button class="tab" data-act="vsel" data-d="-1" ${s.sel <= 1 ? 'disabled' : ''}>&#9664;</button> VOYAGE ${V.n}: ${V.name.toUpperCase()} <button class="tab" data-act="vsel" data-d="1" ${s.sel >= s.vi ? 'disabled' : ''}>&#9654;</button></span><br>target ${fmt(V.depth)} m &mdash; bonus $${fmt(V.bonus)}${s.sel < s.vi ? ' (replay: half bonus)' : ''}`}</div>
      <div class="fac-money" title="money">${this.fmtMoney()}</div>
      <button class="btn ghost" data-act="refund">REFUND</button>
      <button class="btn ghost" data-act="menu-help">?</button>
      ${(free || (s.sel === 6 && (s.debug || (s.endings && (s.endings.return || s.endings.discovery))))) ? '<button class="btn ghost" data-act="finale" title="Go straight to the end of voyage 6 and play either ending">THE FINALE</button>' : ''}
      <button class="btn big" data-act="descend">DESCEND &#9654;</button>
    </div>
    <div class="fac-main">
      <div class="fac-left">
        <div class="subview"><canvas class="subcv" width="1920" height="1080"></canvas>
          ${COMPONENTS.map((c) => { const p = a[c.id].p; return `<div class="hot ${c.id === this.sel ? 'sel' : ''}" data-act="sel" data-id="${c.id}" style="left:${p[0] * sc}px;top:${p[1] * sc}px;--c:${c.color}"><span>${c.letter}</span><em>${c.name}</em></div>`; }).join('')}
          ${this._parts(a, sc)}
          <div class="viewtabs">
            <button class="tab" data-act="rot" data-d="-1">&#9664;</button>
            ${['side', 'front', 'top'].map((v) => `<button class="tab ${this.view === v ? 'on' : ''}" data-act="view" data-v="${v}">${v.toUpperCase()}</button>`).join('')}
            <button class="tab" data-act="rot" data-d="1">&#9654;</button>
          </div>
          <div class="hullbar ${ok ? '' : 'bad'}">HULL RATING <b>${st.hullMax.toFixed(0)} MPa</b> (full strength to ~${fmt(Math.round(M ? M.safe : depthAt(st.hullMax * 1e6)))} m) ${free ? '' : `&nbsp;|&nbsp; THIS DIVE: <b>${M.over} s</b> below the rating, ~<b>${Math.round(M.cost)} %</b> of the hull lost to pressure &mdash; ${M.cost < 1 ? 'SAFE' : M.cost < 30 ? 'COMFORTABLE MARGIN' : M.cost < 60 ? 'TIGHT: FASTER DIVING OR A STRONGER HULL HELPS' : 'DANGEROUS: UPGRADE THE HULL'}`}</div>
        </div>
      </div>
      <div class="fac-right">${this._panel(st, C)}</div>
    </div>
    <div id="fac-toast"></div>`;
    this.root.innerHTML = html; this._paintSub(); this._bindDrag(); this._fresh.clear();
  }
  // the installed upgrades, bolted onto the submersible next to the component they belong to (pushed outward from the hull's centre)
  _paintSub() { const cv = this.root.querySelector('.subcv'), im = this.app.assets.img[this.view]; if (cv && im) SubArt.paint(cv, this.view, this.save.installed, im); }
  _parts(a, sc) {
    let n = 0; for (const cid in this.save.installed) for (const id of this.save.installed[cid]) if (id) n++;
    return `<svg class="modsvg" viewBox="0 0 1920 1080" preserveAspectRatio="none">${SubArt.render(this.view, this.save.installed, this._fresh)}</svg><div class="partcount">UPGRADES FITTED: ${n}</div>`;
  }
  _tray() {
    const s = this.save, ids = s.owned.filter((id) => !this.isInstalled(id));
    if (!ids.length) return '<div class="empty">empty</div>';
    return ids.map((id) => `<div class="chip ${this.pick === id ? 'pick' : ''}" draggable="true" data-act="pick" data-id="${id}" style="--c:${COMP[UPG[id].comp].color}">${COMP[UPG[id].comp].letter} &middot; ${UPG[id].name}</div>`).join('');
  }
  summary(cid, st) {
    const f = (a, b, u, d = 0) => `${a.toFixed(d)} &rarr; <b>${b.toFixed(d)}</b> ${u}`, B = baseStats();
    switch (cid) {
      case 'hull': return `Collapse pressure ${f(B.hullMax, st.hullMax, 'MPa')} (max depth ~${fmt(Math.max(0, depthAt(st.hullMax * 1e6)))} m). Fatigue x${st.hullDecay.toFixed(2)}.`;
      case 'temp': return `Cabin drift slower x${(1 / st.tauMul).toFixed(2)} &middot; radar range x${st.zoneR.toFixed(2)} &middot; zone pull x${st.zoneGain.toFixed(2)} &middot; disturbances x${st.biasMul.toFixed(2)} &middot; ${st.autoBias ? 'thermostat ' + Math.round(st.autoBias * 100) + ' %' : 'no thermostat'}`;
      case 'oxygen': return `Air per cycle x${st.compVol.toFixed(2)} &middot; cooling UA ${st.compUA.toFixed(0)} W/K &middot; battery ${fmt(st.battery)} kJ &middot; use x${st.o2Use.toFixed(2)} &middot; capacity ${st.o2Cap}% &middot; tank P x${st.tankP.toFixed(2)}`;
      case 'lights': return `Range x${st.lightRange.toFixed(2)} &middot; beam width x${st.lightWidth.toFixed(2)} &middot; fuse life x${st.fuseLife.toFixed(2)} &middot; ${st.backupLamp ? 'backup lamp (35 % if the fuse blows)' : 'no backup: a blown fuse = 0 %'} &middot; sample value x${st.sampleMul.toFixed(2)}`;
      case 'horn': return `Hold time ${f(B.hornHold, st.hornHold, 's', 2)} &middot; wear per blast x${st.hornCost.toFixed(2)} &middot; the Gaunt stays away x${st.creatureAway.toFixed(2)}`;
      case 'maint': return `Torque window x${st.torqueWin.toFixed(2)} &middot; strokes per bolt ${st.boltClicks} &middot; fuse sequence ${st.fuseSeq} &middot; scanner ${st.scanner ? 'yes' : 'no'} &middot; hull heal ${st.hullHeal.toFixed(2)} %/s`;
      case 'buoy': return `Heater ${f(B.Pheat, st.Pheat, 'W')} &middot; cooler x${(st.Pcool / B.Pcool).toFixed(2)} &middot; max gas P ${f(B.Pmax / 1e3, st.Pmax / 1e3, 'kPa')} &middot; target band x${st.buoyTol.toFixed(2)} &middot; steering x${st.steer.toFixed(2)} &middot; speed x${st.speed.toFixed(2)} &middot; armor x${st.armor.toFixed(2)}`;
    } return '';
  }
  _panel(st, C) {
    const slots = this.installedOf(C.id), free = this.free();
    const fitted = slots.filter(Boolean), slotHtml = fitted.length ? fitted.map((id) => `<div class="slot full" style="--c:${C.color}"><b>${UPG[id].name}</b><i>${UPG[id].stat}</i></div>`).join('') : '<div class="slot" style="--c:' + C.color + '"><span>NOTHING FITTED YET</span><i>buy an upgrade: it is fitted right away</i></div>';
    const rows = upgradesOf(C.id).map((u) => {
      const own = this.owned(u.id), inst = own && this.isInstalled(u.id);
      const action = own ? `<button class="btn small ghost" data-act="sell" data-id="${u.id}">SELL +$${fmt(Math.round(u.cost * 0.6))}</button>` : `<button class="btn small" data-act="buy" data-id="${u.id}" ${(!free && this.save.money < u.cost) ? 'disabled' : ''}>BUY ${free ? 'FREE' : '$' + fmt(u.cost)}</button>`;
      return `<div class="urow ${own ? 'own' : ''}" style="--c:${C.color}"><div class="uinfo"><span class="ubadge">${C.name.toUpperCase()}</span> <b>${u.name}</b> <span class="tagstat">${u.stat}</span><br><small>${u.desc}</small></div><div class="uact">${inst ? '<em>FITTED</em>' : ''}${action}</div></div>`;
    }).join('');
    return `<div class="phead" style="--c:${C.color}"><div class="pletter">${C.letter}</div><div><div class="pname">${C.name.toUpperCase()}</div><div class="psum">${this.summary(C.id, st)}</div></div></div>
      <button class="btn wide" data-act="theory" data-id="${C.id}">&#9881; THEORY &amp; LIVE SIMULATION</button>
      <div class="plabel">FITTED ON THE SUB (${fitted.length}) &mdash; no limit</div><div class="slots">${slotHtml}</div>
      <div class="plabel">UPGRADES</div><div class="ulist">${rows}</div>`;
  }

  // ------------------------------------------------------------------------------------------ events
  _click(e) {
    const t = e.target.closest('[data-act]'); if (!t) return; const act = t.dataset.act, id = t.dataset.id; Sound.unlock();
    if (act === 'sel') { this.sel = id; Sound.play('click', { vol: 0.5 }); this.render(); }
    else if (act === 'vsel') { const s = this.save; s.sel = clamp(s.sel + +t.dataset.d, 1, s.vi); this._warned = false; this.app.persist(); this.render(); }
    else if (act === 'view') { this.view = t.dataset.v; this.render(); }
    else if (act === 'rot') { const L = ['side', 'front', 'top']; this.view = L[(L.indexOf(this.view) + +t.dataset.d + 3) % 3]; this.render(); }
    else if (act === 'buy') this.buy(id); else if (act === 'sell') this.sell(id);
    else if (act === 'pick') { this.pick = this.pick === id ? null : id; this.sel = UPG[id].comp; this.render(); }
    else if (act === 'slot') { const cid = t.dataset.comp, i = +t.dataset.slot; if (this.pick && UPG[this.pick].comp === cid) { this.install(this.pick, i); this.pick = null; this.render(); } else if (this.save.installed[cid][i]) this.uninstall(cid, i); }
    else if (act === 'refund') this.refund(); else if (act === 'descend') this.descend(); else if (act === 'finale') { this.close(); this.app.startFinale(); }
    else if (act === 'theory') this.openTheory(id);
    else if (act === 'menu-help') this.toast('Click the lettered dots on the sub. Buy upgrades (they are fitted at once, no slot limit), read the theory, then press DESCEND.');
    else if (act === 'close-theory') this.closeTheory();
  }
  _dnd() { /* handlers are attached after every render by _bindDrag */ }
  _bindDrag() {
    $$('.chip', this.root).forEach((ch) => { ch.addEventListener('dragstart', (e) => { this.dragId = ch.dataset.id; e.dataTransfer.setData('text/plain', this.dragId); e.dataTransfer.effectAllowed = 'move'; }); ch.addEventListener('dragend', () => { this.dragId = null; }); });
    $$('.slot', this.root).forEach((sl) => {
      sl.addEventListener('dragover', (e) => { if (this.dragId && UPG[this.dragId].comp === sl.dataset.comp) { e.preventDefault(); sl.classList.add('over'); } });
      sl.addEventListener('dragleave', () => sl.classList.remove('over'));
      sl.addEventListener('drop', (e) => { e.preventDefault(); const id = this.dragId || e.dataTransfer.getData('text/plain'); if (id && UPG[id] && UPG[id].comp === sl.dataset.comp) { this.install(id, +sl.dataset.slot); } sl.classList.remove('over'); });
    });
  }

  // ------------------------------------------------------------------------------------------ theory modal
  openTheory(cid) {
    const T = THEORY[cid], C = COMP[cid]; const m = $('#theory'); m.style.display = 'flex';
    const thermoTitle = C.thermo ? 'THERMODYNAMICS (CLOSED SYSTEM)' : '';
    m.innerHTML = `<div class="tbox" style="--c:${C.color}">
      <div class="thead"><div class="pletter">${C.letter}</div><div class="pname">${C.name.toUpperCase()} &mdash; THEORY</div><button class="btn small" data-act="close-theory" id="tclose">CLOSE &#10005;</button></div>
      <div class="tbody"><div class="tleft">
        <h4>${C.thermo ? 'ENGINEERING THEORY' : 'ENGINEERING FUNCTION'}</h4>${T.eng}
        ${T.thermo ? `<h4>${thermoTitle}</h4>${T.thermo}` : ''}
        <h4>GAMEPLAY BENEFIT</h4><p>${T.benefit}</p>
        <h4>UPGRADES IN THIS GROUP</h4><ul>${upgradesOf(cid).map((u) => `<li><b>${u.name}</b>: ${u.stat}</li>`).join('')}</ul>
      </div><div class="tright"><canvas id="tcv" width="620" height="400"></canvas><div id="tctl"></div><div class="tnote">LIVE SIMULATION &mdash; move the sliders and watch the physics respond.</div></div></div></div>`;
    $('#tclose').addEventListener('click', () => this.closeTheory());
    const cv = $('#tcv'); this.viz = new TheoryViz(T.viz, cv);
    const ctl = $('#tctl'); ctl.innerHTML = this.viz.controls.map((c) => `<label>${c.label}<input type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${this.viz.v[c.id]}" data-cid="${c.id}"><span data-out="${c.id}">${Number(this.viz.v[c.id]).toFixed(c.dec)}${c.unit}</span></label>`).join('');
    $$('input[type=range]', ctl).forEach((inp) => inp.addEventListener('input', () => { const c = this.viz.controls.find((k) => k.id === inp.dataset.cid); this.viz.v[c.id] = +inp.value; $(`[data-out=${c.id}]`, ctl).textContent = Number(inp.value).toFixed(c.dec) + c.unit; }));
    let last = performance.now(); const loop = (now) => { if (!this.viz) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; this.viz.tick(dt); this.viz.draw(); this.vizRaf = requestAnimationFrame(loop); };
    this.vizRaf = requestAnimationFrame(loop);
  }
  closeTheory() { cancelAnimationFrame(this.vizRaf); this.viz = null; const m = $('#theory'); if (m) { m.style.display = 'none'; m.innerHTML = ''; } }
}
