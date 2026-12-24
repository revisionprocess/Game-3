/* MushMash III — game controller. Owns the state machine (menus, card selection, targeting,
   inspection, resolution, modals), wires input to the engine and the engine to the renderer. */
(function () {
  'use strict';
  const MM = window.MM;
  const cfg = MM.CONFIG, LEVELS = MM.LEVELS, E = MM.Engine.create(cfg);
  const $ = id => document.getElementById(id);
  const esc = v => String(v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

  /* ---------------- persistence ---------------- */
  const STORE = {
    get(k, d) { try { const v = localStorage.getItem('mm3.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mm3.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };
  const settings = Object.assign({ danger: true, forecast: true, speed: 'normal', sound: true }, STORE.get('settings', {}));
  const DEV = location.hash === '#dev';

  const renderer = MM.Renderer($('board'), cfg);
  const applySettings = () => {
    renderer.setSpeed(settings.speed === 'fast' ? cfg.anim.fastMultiplier : 1);
    renderer.setOverlay({ danger: settings.danger });
    if (MM.Sound) MM.Sound.enabled = settings.sound;
    STORE.set('settings', settings);
  };
  applySettings();

  const CARD_ORDER = MM.Engine.CARD_ORDER; // 1-6, then D=7, C=8, B=9, A=10

  const G = {
    mode: 'screen', screen: 'menu', run: null, s: null,
    sel: 0, armed: null, focus: null, kbd: false, reach: null, inspect: 0, threat: null, pv: null,
    menus: {}, modalMenu: null, modalBack: null, levelStartCarry: [], drawnId: null, devPaths: false
  };

  /* ---------------- generic keyboard menu ---------------- */
  function Menu(container, onAct) {
    const m = { i: 0 };
    m.items = () => [...container.querySelectorAll('.opt')];
    m.render = () => m.items().forEach((b, k) => b.classList.toggle('sel', k === m.i));
    m.move = d => { const n = m.items().length; m.i = (m.i + d + n) % n; m.render(); m.onMove && m.onMove(m.i); };
    m.ok = () => { const b = m.items()[m.i]; if (b) onAct(b); };
    container.addEventListener('click', e => {
      const b = e.target.closest('.opt'); if (!b) return;
      m.i = m.items().indexOf(b); m.render(); b.blur(); onAct(b);
    });
    return m;
  }
  function menuKey(m, cmd, back) {
    if (cmd === 'up' || cmd === 'left') m.move(-1);
    else if (cmd === 'down' || cmd === 'right') m.move(1);
    else if (cmd === 'ok') m.ok();
    else if (cmd === 'back' && back) back();
  }

  /* ---------------- screens ---------------- */
  function showScreen(name) {
    document.querySelectorAll('.screen').forEach(el => el.classList.toggle('active', el.id === 'screen-' + name));
    G.screen = name;
    G.mode = name === 'game' ? G.mode : 'screen';
    const m = G.menus[name];
    if (m) m.render();
    if (name === 'menu') requestAnimationFrame(drawTitleArt);
    if (name === 'scores') renderScores();
    if (name === 'settings') renderSettings();
  }

  G.menus.menu = Menu(document.querySelector('#screen-menu [data-menu]'), b => {
    const a = b.dataset.act;
    if (a === 'play') startRun();
    else showScreen(a);
  });
  G.menus.howto = Menu(document.querySelector('#screen-howto [data-menu]'), () => showScreen('menu'));
  G.menus.scores = Menu(document.querySelector('#screen-scores [data-menu]'), b => {
    if (b.dataset.act === 'reset-scores') { STORE.set('best', null); renderScores(); } else showScreen('menu');
  });
  G.menus.settings = Menu(document.querySelector('#screen-settings [data-menu]'), b => {
    const k = b.dataset.set;
    if (!k) return showScreen('menu');
    if (k === 'speed') settings.speed = settings.speed === 'fast' ? 'normal' : 'fast';
    else settings[k] = !settings[k];
    applySettings(); renderSettings();
  });

  function renderSettings() {
    const lab = {
      danger: ['Danger zones', settings.danger ? 'On' : 'Off'],
      forecast: ['Enemy forecast', settings.forecast ? 'On' : 'Off'],
      speed: ['Animation', settings.speed === 'fast' ? 'Fast' : 'Normal'],
      sound: ['Sound effects', settings.sound ? 'On' : 'Off']
    };
    document.querySelectorAll('#screen-settings [data-set]').forEach(b => {
      const [a, v] = lab[b.dataset.set]; b.innerHTML = `<span>${a}</span><span>${v}</span>`;
    });
  }
  function renderScores() {
    const best = STORE.get('best', null);
    $('score-table').innerHTML = best
      ? `<dt>Best score</dt><dd>${esc(best.score)}</dd><dt>Highest level</dt><dd>${esc(best.level)}</dd><dt>Enemies defeated</dt><dd>${esc(best.kills)}</dd>`
      : '<dt>No adventures yet.</dt><dd></dd>';
  }

  /* ---------------- art for menus ---------------- */
  function fitCanvas(cv) {
    const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d));
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    return { c, w: r.width, h: r.height };
  }
  function drawTitleArt() {
    const { c, w, h } = fitCanvas($('title-art'));
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1a3340'); sky.addColorStop(0.6, '#d97a45'); sky.addColorStop(1, '#f0b35a');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,236,190,.9)'; MM.Art.ellipse(c, w * 0.72, h * 0.34, h * 0.09, h * 0.09); c.fill();
    // far hill and the Red Castle
    c.fillStyle = '#5b2f33';
    c.beginPath(); c.moveTo(0, h * 0.7); c.quadraticCurveTo(w * 0.35, h * 0.45, w * 0.62, h * 0.55); c.quadraticCurveTo(w * 0.85, h * 0.62, w, h * 0.58); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    const cx = w * 0.36, base = h * 0.53, u = Math.min(w, h * 1.6) * 0.012;
    c.fillStyle = '#a3241f';
    const tower = (x, tw, th) => { c.fillRect(x - tw / 2, base - th, tw, th); for (let i = 0; i < 3; i++) c.fillRect(x - tw / 2 + i * tw / 2.5, base - th - u * 1.4, tw / 5, u * 1.4); };
    tower(cx - 7 * u, 4 * u, 13 * u); tower(cx + 7 * u, 4 * u, 13 * u); c.fillRect(cx - 7 * u, base - 8 * u, 14 * u, 8 * u); tower(cx, 5 * u, 19 * u);
    c.fillStyle = '#ffd66b'; c.fillRect(cx - 0.8 * u, base - 15 * u, 1.6 * u, 2.4 * u);
    c.beginPath(); c.moveTo(cx, base - 19 * u - 1.4 * u); c.lineTo(cx, base - 25 * u); c.lineTo(cx + 4 * u, base - 23.5 * u); c.lineTo(cx, base - 22 * u); c.fillStyle = '#f2c14e'; c.stroke(); c.fill();
    // forest layers
    const trees = (y, col, sz, seed) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
      for (let x = -sz; x <= w + sz; x += sz * 0.8) { const k = Math.sin(x * 0.07 + seed) * 0.5 + 0.5; c.lineTo(x, y - sz * (0.6 + k * 0.7)); c.lineTo(x + sz * 0.4, y - sz * (0.2 + k * 0.3)); }
      c.lineTo(w, h); c.fill();
    };
    trees(h * 0.66, '#23402a', h * 0.07, 1);
    // the ground in cross-section: tunnels below, where the journey begins
    const gy = h * 0.62;
    c.fillStyle = '#3d2a1a'; c.fillRect(0, gy, w, h - gy);
    c.fillStyle = '#4f8a35'; c.fillRect(0, gy - 4, w, 8);
    c.fillStyle = '#5a3d25';
    for (let i = 0; i < 40; i++) { MM.Art.ellipse(c, (i * 71) % w, gy + 12 + (i * 37) % (h - gy - 16), 3 + (i % 3), 2); c.fill(); }
    c.fillStyle = '#6f4d30';
    c.beginPath(); c.moveTo(-10, h * 0.9); c.quadraticCurveTo(w * 0.3, h * 0.78, w * 0.55, h * 0.88); c.quadraticCurveTo(w * 0.8, h * 0.98, w + 10, h * 0.84);
    c.lineTo(w + 10, h * 0.97); c.quadraticCurveTo(w * 0.8, h * 1.1, w * 0.55, h * 1.0); c.quadraticCurveTo(w * 0.3, h * 0.9, -10, h * 1.02); c.fill();
    c.strokeStyle = '#7d5a33'; c.lineWidth = 2;
    for (let i = 0; i < 6; i++) { c.beginPath(); const x = w * (0.1 + i * 0.16); c.moveTo(x, gy); c.bezierCurveTo(x + 10, gy + 20, x - 12, gy + 34, x + 6, gy + 50); c.stroke(); }
    const S = Math.min(h * 0.2, w * 0.15);
    MM.Art.player(c, w * 0.13, h * 0.78, S * 1.15, {});
    MM.Art.creature(c, w * 0.88, h * 0.84, S * 0.85, 'hunter', {});
    MM.Art.creature(c, w * 0.66, h * 0.7, S * 0.6, 'guardian', {});
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,238,180,${0.3 + (i % 5) / 8})`; MM.Art.ellipse(c, (i * 97) % w, (i * 53) % (h * 0.7) + h * 0.1, 1.6, 1.6); c.fill(); }
  }
  function drawModalArt(kind) {
    const cv = $('modal-art');
    cv.style.display = kind ? '' : 'none';
    if (!kind) return;
    const { c, w, h } = fitCanvas(cv);
    c.clearRect(0, 0, w, h);
    const S = h * 0.95;
    if (kind === 'gate') MM.Art.exitGate(c, w / 2, h * 0.58, S * 0.8, 1, MM.Art.exitStyle(G.s));
    else if (kind === 'key') {
      c.strokeStyle = '#1d1512'; c.lineWidth = 4; c.fillStyle = '#f2c14e';
      MM.Art.ellipse(c, w * 0.36, h / 2, h * 0.22, h * 0.22); c.fill(); c.stroke();
      c.fillStyle = '#1d2a1f'; MM.Art.ellipse(c, w * 0.36, h / 2, h * 0.09, h * 0.09); c.fill(); c.stroke();
      c.fillStyle = '#f2c14e'; c.fillRect(w * 0.48, h / 2 - 6, w * 0.3, 12); c.strokeRect(w * 0.48, h / 2 - 6, w * 0.3, 12);
      c.fillRect(w * 0.68, h / 2, 10, 18); c.strokeRect(w * 0.68, h / 2, 10, 18);
      c.fillRect(w * 0.6, h / 2, 10, 14); c.strokeRect(w * 0.6, h / 2, 10, 14);
    } else {
      const spent = kind === 'fallen';
      c.globalAlpha = spent ? 0.55 : 1;
      MM.Art.player(c, w / 2, h * 0.5, S * 0.95, { squash: spent ? 0.5 : 0 });
      c.globalAlpha = 1;
    }
  }

  /* ---------------- modal ---------------- */
  function modal({ art, kick, title, html, options, back }) {
    $('modal-body').innerHTML = (kick ? `<p class="kick">${esc(kick)}</p>` : '') + (title ? `<h2>${esc(title)}</h2>` : '') + (html || '');
    const nav = $('modal-menu');
    nav.innerHTML = options.map((o, i) => `<button class="opt" data-i="${i}">${esc(o.label)}</button>`).join('');
    const fresh = nav.cloneNode(true); nav.replaceWith(fresh);
    G.modalMenu = Menu(fresh, b => options[+b.dataset.i].act());
    G.modalMenu.render();
    G.modalBack = back || null;
    $('modal').hidden = false;
    G.mode = 'modal';
    drawModalArt(art);
  }
  function closeModal(mode) { $('modal').hidden = true; G.mode = mode || 'play'; if (G.mode === 'play') toPlay(); }

  /* ---------------- run & level flow ---------------- */
  function startRun() {
    G.run = E.newRun();
    startLevel();
  }
  function startLevel() {
    const run = G.run;
    G.levelStartCarry = (run.carry || []).slice();
    // A fresh random map for every level of every run; the run seed makes restarts identical.
    const def = MM.LevelGen.generate(E, LEVELS[run.levelIndex], run.levelIndex, run.seed);
    G.s = E.newLevel(run, def, (run.seed + run.levelIndex * 7919) >>> 0);
    document.body.dataset.env = G.s.env;
    run.stats.highestLevel = Math.max(run.stats.highestLevel, run.levelIndex + 1);
    G.sel = 0; G.armed = null; G.pv = null; G.drawnId = null; G.focus = null; G.kbd = false;
    $('modal').hidden = true;
    showScreen('game');
    renderer.setLevel(G.s);
    renderHUD();
    toPlay();
    devRender();
    setTimeout(() => MM.Sound && MM.Sound.play('start'), 150);
  }
  function restartLevel() { G.run.carry = G.levelStartCarry.slice(); startLevel(); }

  function settleLevelStats(s) {
    const run = G.run;
    run.score += s.kills * cfg.scoring.kill;
    run.stats.kills += s.kills;
    run.stats.cardsUsed += s.used.length;
  }

  const miniCards = vs => `<div class="mini-cards">${vs.map(v => `<span class="mini ${E.isGold(v) ? 'gold' : ''}">${esc(v)}</span>`).join('')}</div>`;
  function levelComplete() {
    const s = G.s, run = G.run, sc = cfg.scoring;
    const unused = E.cardsLeft(s);
    settleLevelStats(s);
    run.score += sc.level + unused * sc.unusedCard;
    run.stats.cardsSaved += unused;
    run.stats.levelsCleared++;
    run.carry = E.carryOver(s);
    renderHUD();
    if (run.levelIndex >= LEVELS.length - 1) return victory();
    modal({
      art: 'gate', kick: `${run.levelIndex + 1} / ${LEVELS.length}`, title: s.name,
      html: `<p class="big">${run.score}</p>${run.carry.length ? miniCards(run.carry) : ''}${E.handSizeFor(run.levelIndex + 1) > E.handSizeFor(run.levelIndex) ? `<div class="grow" title="Your hand grows to ${E.handSizeFor(run.levelIndex + 1)} cards"><span class="mini plus">+1</span></div>` : ''}`,
      options: [{ label: 'Continue', act: () => { run.levelIndex++; startLevel(); } }]
    });
  }
  function saveBest() {
    const run = G.run, best = STORE.get('best', null);
    const isNew = !best || run.score > best.score;
    if (isNew) STORE.set('best', { score: run.score, level: run.stats.highestLevel, kills: run.stats.kills });
    return { isNew, best: isNew ? run.score : best.score };
  }
  function summary() {
    const b = saveBest();
    return `<p class="big">${G.run.score}</p>${b.isNew ? '<p class="kick">New best</p>' : `<p class="kick">Best ${b.best}</p>`}`;
  }
  function victory() {
    const run = G.run;
    run.score += cfg.scoring.adventure;
    renderHUD();
    modal({
      art: 'key', title: 'The golden key is yours', html: summary(),
      options: [{ label: 'Play again', act: startRun }, { label: 'Main menu', act: toMenu }]
    });
  }
  function gameOver(reason) {
    settleLevelStats(G.s);
    modal({
      art: 'fallen', kick: `${G.run.levelIndex + 1} / ${LEVELS.length}`, title: reason === 'dead' ? 'Fallen' : 'Out of cards',
      html: summary(),
      options: [{ label: 'Try again', act: startRun }, { label: 'Main menu', act: toMenu }]
    });
  }
  // The guide stays out of the way: one tap on ? (or Pause > How to play) shows it.
  function help(after) {
    const back = after || (() => closeModal('play'));
    modal({
      art: null, title: 'How to play', html: document.querySelector('#screen-howto .howto').outerHTML,
      options: [{ label: 'Got it', act: back }], back
    });
  }
  $('help').addEventListener('click', e => { e.currentTarget.blur(); if (G.mode === 'play' || G.mode === 'hand') help(); });
  function toMenu() { $('modal').hidden = true; G.run = null; delete document.body.dataset.env; showScreen('menu'); }
  function pause() {
    modal({
      art: null, title: G.s.name, html: '',
      options: [
        { label: 'Resume', act: () => closeModal('play') },
        { label: 'Restart level', act: restartLevel },
        { label: 'How to play', act: () => help(pause) },
        { label: `Sound: ${settings.sound ? 'On' : 'Off'}`, act: () => { settings.sound = !settings.sound; applySettings(); pause(); } },
        { label: `Danger zones: ${settings.danger ? 'On' : 'Off'}`, act: () => { settings.danger = !settings.danger; applySettings(); pause(); } },
        { label: 'Main menu', act: toMenu }
      ],
      back: () => closeModal('play')
    });
  }

  /* ---------------- HUD ---------------- */
  const HEART = (cls) => `<svg class="heart ${cls}" viewBox="0 0 11 10" aria-hidden="true"><path d="M1 1h3v1h1V1h1v0h3v1h1v3H10v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V2h1z" fill="${cls.includes('lost') ? '#2c1d1a' : '#e8453c'}" stroke="#0b110c" stroke-width=".6"/><path d="M2 2h2v1H2z" fill="${cls.includes('lost') ? 'transparent' : '#ffb0a6'}"/></svg>`;
  const STAR = n => `<span class="hud-star" title="Star shield: ${n} enemy ${n > 1 ? 'turns' : 'turn'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1l2.6 5.6 6.1.7-4.5 4.2 1.2 6L10 14.6 4.6 17.5l1.2-6L1.3 7.3l6.1-.7z" fill="#ffd23f" stroke="#1d1512" stroke-width="1.4" stroke-linejoin="round"/></svg><b>${n}</b></span>`;
  function renderHearts(hp, hit, risk, shield) {
    const max = G.s.player.maxHp;
    if (shield == null) shield = renderer.view.P ? renderer.view.P.shield : G.s.player.shield;
    let h = '';
    for (let i = 0; i < max; i++) {
      let cls = i < hp ? '' : (hit && i === hp ? 'lost hit' : 'lost');
      if (risk && i < hp && i >= hp - risk) cls += ' risk';
      h += HEART(cls);
    }
    if (shield > 0) h += STAR(shield);
    $('hud-hearts').innerHTML = h;
    $('hud-hearts').setAttribute('aria-label', `Health ${hp} of ${max}`);
  }
  function renderHUD() {
    const s = G.s, run = G.run;
    $('hud-level').textContent = `${run.levelIndex + 1} / ${LEVELS.length}`;
    $('hud-env').textContent = s.name;
    renderHearts(renderer.view.P ? renderer.view.P.hp : s.player.hp);
    const left = E.cardsLeft(s);
    $('hud-cards').textContent = left;
    $('hud-cards').parentElement.classList.toggle('low', left <= 6);
    $('hud-score').textContent = run.score + s.kills * cfg.scoring.kill;
  }

  /* ---------------- hand ---------------- */
  const order = () => G.s.hand.map((c, i) => i).sort((a, b) => {
    const A = G.s.hand[a], B = G.s.hand[b];
    return CARD_ORDER.indexOf(A.v) - CARD_ORDER.indexOf(B.v) || (A.id < B.id ? -1 : 1);
  });
  function cardHTML(card, cls, pos) {
    const gold = E.isGold(card.v), name = (gold ? card.v + ': ' : '') + 'move ' + E.value(card.v);
    return `<div class="card ${gold ? 'special' : ''} ${cls}" data-pos="${pos}" data-id="${card.id}" title="${name}" aria-label="${name}"><span class="v">${card.v}</span></div>`;
  }
  function renderHand() {
    const s = G.s, o = order();
    if (G.mode === 'inspect') return renderInspect();
    const useHi = G.pv && G.pv.plan.valid ? G.pv.hi : -1;
    let h = '';
    o.forEach((hi, pos) => {
      const c = s.hand[hi], cls = [];
      if (G.mode === 'hand' && pos === G.sel) cls.push('sel');
      if (G.armed === hi) cls.push('armed');
      else if (hi === useHi) cls.push('next');
      if (c.id === G.drawnId) cls.push('drawn');
      h += cardHTML(c, cls.join(' '), pos);
    });
    h += `<div class="card menu-card ${G.mode === 'hand' && G.sel === o.length ? 'sel' : ''}" data-pos="menu" title="Menu" aria-label="Menu"><span class="v">☰</span></div>`;
    $('hand').innerHTML = h;
    G.drawnId = null;
  }
  function renderInspect() {
    const e = inspectList()[G.inspect];
    if (!e) return;
    const st = cfg.enemies[e.type];
    $('hand').innerHTML = `<div class="enemy-card"><canvas id="enemy-portrait"></canvas><div>
      <h3>${esc(st.name)}</h3>
      <div class="row"><span>♥ <b>${e.hp}/${e.maxHp}</b></span><span>Move <b>${st.move}</b></span><span>Range <b>${st.range}</b></span><span>Hit <b>${st.damage}</b></span></div></div></div>`;
    const { c, w } = fitCanvas($('enemy-portrait'));
    MM.Art.creature(c, w / 2, w * 0.55, w * 0.9, e.type, {});
  }
  function shakeCard(sel) { const el = $('hand').querySelector(sel); if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } }
  function shakeBoard() { if (MM.Sound) MM.Sound.play('nope'); const el = $('board'); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }

  /* ---------------- playing: tap a hex ---------------- */
  // Hexes the hand can reach right now (for the faint highlight).
  function reachSet() {
    const f = E.walkField(G.s), seen = new Map();
    const cards = G.armed != null ? [G.s.hand[G.armed]] : G.s.hand;
    for (const c of cards) for (const t of E.targets(G.s, c.v, f)) seen.set(t.x + ',' + t.y, t);
    return [...seen.values()];
  }
  function toPlay() {
    G.mode = 'play'; G.pv = null;
    if (G.armed != null && !G.s.hand[G.armed]) G.armed = null;
    G.threat = E.threat(G.s);
    G.reach = reachSet();
    if (!G.focus || G.kbd) G.focus = G.kbd ? { x: G.s.player.x, y: G.s.player.y } : null;
    renderer.setOverlay({ threat: G.threat, focus: null, reach: G.reach, dev: G.devPaths ? pathField() : null });
    updateFocus();
  }
  function cardFor(to) {
    if (G.armed != null) return E.plan(G.s, G.s.hand[G.armed].v, { to }).valid ? G.armed : -1;
    return E.autoCard(G.s, to);
  }
  function updateFocus() {
    const s = G.s, f = G.focus;
    G.pv = null;
    let foe = null;
    if (f && !(f.x === s.player.x && f.y === s.player.y)) {
      const hi = cardFor(f);
      if (hi >= 0) G.pv = E.preview(s, hi, { to: f });
      foe = E.enemyAt(s, f.x, f.y);
    }
    renderer.setOverlay({ preview: G.pv, cursor: G.kbd ? f : null, focus: foe && !G.pv ? foe.id : null });
    renderHearts(s.player.hp, false, settings.forecast && G.pv && !G.pv.free ? G.pv.damage : 0);
    renderHand();
  }
  function setFocus(tile, viaKeys) {
    G.kbd = !!viaKeys;
    G.focus = tile;
    updateFocus();
  }
  function tryMove(to) {
    const hi = cardFor(to);
    if (hi < 0) { shakeBoard(); return; }
    resolveTurn(hi, to);
  }
  function playKey(cmd) {
    const s = G.s;
    if (cmd === 'back') return pause();
    const f = G.focus && G.kbd ? G.focus : { x: s.player.x, y: s.player.y };
    const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[cmd];
    if (D) {
      const x = Math.max(0, Math.min(s.cols - 1, f.x + D[0])), y = Math.max(0, Math.min(s.rows - 1, f.y + D[1]));
      return setFocus({ x, y }, true);
    }
    if (cmd === 'ok') {
      if (!G.kbd || (f.x === s.player.x && f.y === s.player.y)) { G.mode = 'hand'; G.sel = 0; G.focus = null; renderer.setOverlay({ preview: null, cursor: null }); renderHand(); return; }
      tryMove(f);
    }
  }
  // Keyboard: choose a specific card to use (otherwise the game picks the cheapest).
  function handKey(cmd) {
    const o = order(), n = o.length + 1;
    if (cmd === 'left' || cmd === 'right') { G.sel = (G.sel + (cmd === 'left' ? -1 : 1) + n) % n; renderHand(); }
    else if (cmd === 'down') { if (inspectList().length) { G.mode = 'inspect'; G.inspect = 0; inspectUpdate(); } }
    else if (cmd === 'up' || cmd === 'back') { G.kbd = true; toPlay(); }
    else if (cmd === 'ok') {
      if (G.sel === o.length) return pause();
      const hi = o[G.sel];
      if (!E.hasValidAction(G.s, G.s.hand[hi].v)) return shakeCard(`[data-pos="${G.sel}"]`);
      G.armed = G.armed === hi ? null : hi;
      G.kbd = true; toPlay();
    }
  }

  /* ---------------- resolution ---------------- */
  async function resolveTurn(hi, to) {
    const s = G.s;
    G.mode = 'busy';
    renderer.setOverlay({ preview: null, threat: null, focus: null, reach: null, cursor: null });
    renderHearts(s.player.hp);
    const res = E.commit(s, hi, { to });
    if (!res.ok) { toPlay(); return; }
    G.armed = null;
    await renderer.play(res.events, {
      play: card => { const el = $('hand').querySelector(`[data-id="${card.id}"]`); if (el) el.classList.add('played'); },
      hp: hp => renderHearts(hp, true),
      pickup: ev => { renderHearts(ev.hp, false, 0, ev.shield); if (ev.item.kind === 'card') { G.drawnId = 'g' + ev.item.id; renderHand(); } },
      shield: left => renderHearts(renderer.view.P.hp, false, 0, left),
      draw: card => { G.drawnId = card.id; }
    });
    renderer.syncView();
    renderHUD();
    devRender();
    if (s.over === 'exit') return levelComplete();
    if (s.over) return gameOver(s.over);
    if (!G.kbd) G.focus = null;
    toPlay();
  }

  /* ---------------- inspection state ---------------- */
  function inspectList() {
    const p = G.s.player;
    return E.alive(G.s).slice().sort((a, b) => E.manhattan(a, p) - E.manhattan(b, p) || (a.id < b.id ? -1 : 1));
  }
  function inspectUpdate() {
    const e = inspectList()[G.inspect];
    renderer.setOverlay({ focus: e ? e.id : null, preview: null });
    renderHand();
  }
  function inspectKey(cmd) {
    const n = inspectList().length;
    if (cmd === 'left' || cmd === 'right') { G.inspect = (G.inspect + (cmd === 'left' ? -1 : 1) + n) % n; inspectUpdate(); }
    else { G.mode = 'hand'; renderer.setOverlay({ focus: null }); renderHand(); }
  }

  /* ---------------- input routing ---------------- */
  function onCmd(cmd) {
    if (cmd === 'dev') { if (DEV) $('dev').hidden = !$('dev').hidden; return; }
    if (G.mode === 'modal') return menuKey(G.modalMenu, cmd, G.modalBack);
    if (G.mode === 'screen') return menuKey(G.menus[G.screen], cmd, () => { if (G.screen !== 'menu') showScreen('menu'); });
    if (G.mode === 'play') return playKey(cmd);
    if (G.mode === 'hand') return handKey(cmd);
    if (G.mode === 'inspect') return inspectKey(cmd);
  }
  MM.Input(onCmd);
  MM.Art.onPeep(() => { if (G.screen === 'menu') drawTitleArt(); });

  // Pointer: tap a hex to go there. A mouse previews on hover and moves on click;
  // on touch the first tap previews and a second tap on the same hex moves.
  $('hand').addEventListener('click', e => {
    const el = e.target.closest('.card'); if (!el) return;
    if (G.mode === 'inspect') { G.mode = 'play'; return toPlay(); }
    if (G.mode !== 'play' && G.mode !== 'hand') return;
    const pos = el.dataset.pos;
    if (pos === 'menu') return pause();
    const hi = order()[+pos];
    if (!E.hasValidAction(G.s, G.s.hand[hi].v)) return shakeCard(`[data-pos="${pos}"]`);
    G.armed = G.armed === hi ? null : hi;
    G.kbd = false; toPlay();
  });
  $('board').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || G.mode !== 'play') return;
    const t = renderer.tileAt(e.clientX, e.clientY);
    const f = G.focus;
    if ((t && f && t.x === f.x && t.y === f.y && !G.kbd) || (!t && !f)) return;
    setFocus(t, false);
  });
  $('board').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && G.mode === 'play' && !G.kbd) setFocus(null, false); });
  $('board').addEventListener('pointerup', e => {
    if (G.mode !== 'play') return;
    const t = renderer.tileAt(e.clientX, e.clientY); if (!t) return;
    const f = G.focus, same = f && f.x === t.x && f.y === t.y;
    if (e.pointerType === 'mouse' || (same && !G.kbd)) return tryMove(t);
    setFocus(t, false);
  });
  window.addEventListener('resize', () => { if (G.screen === 'menu') drawTitleArt(); });

  /* ---------------- developer mode (open with #dev, toggle with `) ---------------- */
  function pathField() {
    return E.bfs(G.s, [G.s.player], (x, y) => E.walkable(G.s, x, y));
  }
  function devRender() {
    if (!DEV || !G.s) return;
    const s = G.s;
    $('dev').innerHTML = `<b>Developer</b> · turn ${s.turn} · AI ${s.aiEnabled ? 'on' : 'off'}
      <div class="btns">${LEVELS.map((l, i) => `<button data-d="lvl" data-i="${i}">L${i + 1}</button>`).join('')}
      <button data-d="heal">Heal</button><button data-d="star">Star</button><button data-d="ai">AI</button><button data-d="paths">Paths</button><button data-d="restart">Restart</button><button data-d="win">Win</button></div>
      <div class="btns">${['A', 'B', 'C', 'D', '6'].map(v => `<button data-d="give" data-v="${v}">+${v}</button>`).join('')}</div>
      <div>Spider HP <button data-d="hp" data-k="-1">−</button> ${cfg.enemies.hunter.hp} <button data-d="hp" data-k="1">+</button> (next level)</div>
      <pre>Hand: ${s.hand.map(c => c.v).join(' ')}\nPile (${s.pile.length}): ${s.pile.map(c => c.v).join(' ')}\nItems: ${s.items.map(i => i.kind + (i.v || '') + '@' + i.x + ',' + i.y).join(' ')}\nEnemies: ${s.enemies.map(e => `${e.type[0]}${e.id}@${e.x},${e.y} ${e.hp}hp${e.dead ? '✝' : ''}`).join(' | ')}</pre>`;
  }
  if (DEV) {
    $('dev').hidden = false;
    $('dev').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !G.s) return;
      const s = G.s, d = b.dataset.d;
      if (d === 'lvl') { if (!G.run) G.run = E.newRun(); G.run.levelIndex = +b.dataset.i; startLevel(); return; }
      if (d === 'heal') { s.player.hp = s.player.maxHp; G.run.hp = s.player.maxHp; }
      if (d === 'star') s.player.shield = cfg.items.shield.turns;
      if (d === 'ai') s.aiEnabled = !s.aiEnabled;
      if (d === 'paths') G.devPaths = !G.devPaths;
      if (d === 'restart') return restartLevel();
      if (d === 'win') { s.over = 'exit'; return levelComplete(); }
      if (d === 'give') s.hand.push({ id: 'dev' + Date.now(), v: b.dataset.v });
      if (d === 'hp') cfg.enemies.hunter.hp = Math.max(1, cfg.enemies.hunter.hp + +b.dataset.k);
      renderer.syncView(); renderHUD();
      if (G.mode === 'play') toPlay();
      devRender();
    });
  }

  // Expose for automated tests and the dev console.
  MM.game = { G, E, renderer, onCmd };
  showScreen('menu');
})();
