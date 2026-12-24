/* MushMash III — gameplay engine.
   Pure game rules on a hex grid: no DOM, no canvas, no timers. Every committed action returns
   a list of events that the presentation layer animates. The same code drives the AI, the
   threat overlay and the action preview, so what the player is shown is exactly what happens.

   Movement: a card of value N lets the player walk up to N hexes along any route (turning as
   often as needed). Running into an enemy turns the movement left over into damage.
   Items lie on the map: hearts, star shields and gold letter cards. They are placed per level
   by simple level-design rules (see placeItems) and picked up by walking over them.

   Board: flat-topped hexes in "odd-q" offset layout. Maps are text grids of columns × rows;
   odd columns sit half a hex lower. Six directions: n, ne, se, s, sw, nw. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.MM = root.MM || {}; root.MM.Engine = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Axial direction vectors (q, r) for flat-topped hexes.
  const DIRS = { n: { q: 0, r: -1 }, ne: { q: 1, r: -1 }, se: { q: 1, r: 0 }, s: { q: 0, r: 1 }, sw: { q: -1, r: 1 }, nw: { q: -1, r: 0 } };
  const DIR_ORDER = ['n', 'ne', 'se', 's', 'sw', 'nw'];
  const TERRAIN = {
    ground: { walk: true,  solid: false },
    start:  { walk: true,  solid: false },
    exit:   { walk: true,  solid: false },
    wall:   { walk: false, solid: true },
    tree:   { walk: false, solid: true },
    water:  { walk: false, solid: false }
  };
  const CHAR_MAP = { '.': 'ground', '#': 'wall', 'T': 'tree', '~': 'water', 'E': 'exit', 'S': 'start' };
  const ENEMY_CHARS = { h: 'hunter', a: 'archer', g: 'guardian' };
  // Optional hand-placed items in maps: + heart, * star shield, 7-0 gold cards D C B A.
  const ITEM_CHARS = { '+': { kind: 'heart' }, '*': { kind: 'shield' }, '7': { kind: 'card', v: 'D' }, '8': { kind: 'card', v: 'C' }, '9': { kind: 'card', v: 'B' }, '0': { kind: 'card', v: 'A' } };
  // Card rank: numbers 1-6, then D=7, C=8, B=9, A=10.
  const CARD_ORDER = ['1', '2', '3', '4', '5', '6', 'D', 'C', 'B', 'A'];

  /* ---------------- hex geometry ---------------- */
  const toAxial = (x, y) => ({ q: x, r: y - (x - (x & 1)) / 2 });
  const fromAxial = (q, r) => ({ x: q, y: r + (q - (q & 1)) / 2 });
  function step(x, y, dir, n) {
    const a = toAxial(x, y), d = DIRS[dir];
    return fromAxial(a.q + d.q * (n || 1), a.r + d.r * (n || 1));
  }
  function hexDist(a, b) {
    const A = toAxial(a.x, a.y), B = toAxial(b.x, b.y);
    const dq = A.q - B.q, dr = A.r - B.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }
  /** Direction and distance if b lies on a straight hex line from a, else null. */
  function lineTo(a, b) {
    const A = toAxial(a.x, a.y), B = toAxial(b.x, b.y);
    const dq = B.q - A.q, dr = B.r - A.r, n = hexDist(a, b);
    if (!n) return null;
    for (const k of DIR_ORDER) if (DIRS[k].q * n === dq && DIRS[k].r * n === dr) return { dir: k, dist: n };
    return null;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  const clone = o => JSON.parse(JSON.stringify(o));
  const isGold = v => v >= 'A' && v <= 'Z';

  function create(cfg) {
    const value = v => cfg.values[v];

    /* ---------------- run & level setup ---------------- */

    function newRun(opts) {
      opts = opts || {};
      return {
        color: cfg.player.color,
        hp: cfg.player.maxHp,
        maxHp: cfg.player.maxHp,
        levelIndex: opts.levelIndex || 0,
        score: 0,
        seed: (opts.seed != null ? opts.seed : (Date.now() ^ (Math.random() * 1e9))) >>> 0,
        deckBonus: {},
        carry: [],               // unused cards from the last level, added to the next deck
        collisionBonus: cfg.player.collisionBonus,
        stats: { kills: 0, cardsUsed: 0, cardsSaved: 0, levelsCleared: 0, highestLevel: 1, items: 0 }
      };
    }

    /** Cards saved at the end of a level (hand and pile): the best `carryMax` of them. */
    function carryOver(s) {
      return s.hand.concat(s.pile).map(c => c.v)
        .sort((a, b) => value(b) - value(a)).slice(0, cfg.carryMax);
    }

    const handSizeFor = li => (cfg.handSizes && cfg.handSizes[Math.min(li, cfg.handSizes.length - 1)]) || cfg.handSize;

    function buildDeck(run) {
      const counts = Object.assign({}, cfg.deck);
      for (const k in run.deckBonus) counts[k] = (counts[k] || 0) + run.deckBonus[k];
      const cards = [];
      let n = 0;
      for (const k of CARD_ORDER) for (let i = 0; i < (counts[k] || 0); i++) cards.push({ id: 'c' + (n++), v: k });
      return cards;
    }

    function newLevel(run, def, seed) {
      const rnd = mulberry32(seed);
      const rows = def.map.length, cols = def.map[0].length;
      const tiles = [], enemies = [], fixed = [];
      let player = null, exit = null;
      def.map.forEach((line, y) => {
        const row = [];
        [...line].forEach((ch, x) => {
          if (ENEMY_CHARS[ch]) {
            const type = ENEMY_CHARS[ch], st = cfg.enemies[type];
            enemies.push({ id: 'e' + enemies.length, type, x, y, hp: st.hp, maxHp: st.hp, anchor: { x, y }, dead: false });
            row.push('ground');
          } else if (ITEM_CHARS[ch]) {
            fixed.push(Object.assign({ x, y }, ITEM_CHARS[ch]));
            row.push('ground');
          } else {
            const t = CHAR_MAP[ch] || 'ground';
            if (t === 'start') player = { x, y };
            if (t === 'exit') exit = { x, y };
            row.push(t);
          }
        });
        tiles.push(row);
      });
      // A fresh deck every level, plus whatever the player saved from the last one.
      const carried = (run.carry || []).map((v, i) => ({ id: 'k' + i, v }));
      const deck = shuffle(buildDeck(run).concat(carried), rnd);
      const li = run.levelIndex || 0;
      const hand = deck.splice(0, handSizeFor(li));
      const s = {
        cols, rows, tiles, exit,
        start: { x: player.x, y: player.y },
        player: { x: player.x, y: player.y, hp: cfg.player.maxHp, maxHp: cfg.player.maxHp, shield: 0 },
        collisionBonus: run.collisionBonus || 0,
        enemies, hand, pile: deck, used: [], items: [], carried: carried.length,
        turn: 0, kills: 0, over: null, aiEnabled: true, rs: (seed * 2654435761) >>> 0, nid: 0,
        mercyUsed: false, lifelineUsed: false, levelIndex: run.levelIndex || 0,
        name: def.name, env: def.env, envName: def.envName, castle: !!def.castle
      };
      fixed.forEach(it => addItem(s, it.kind, it.x, it.y, it.v));
      if (def.items !== false) placeItems(s, rnd);
      return s;
    }

    function addItem(s, kind, x, y, v) {
      const it = { id: 'i' + (s.nid++), kind, x, y };
      if (v) it.v = v;
      s.items.push(it);
      return it;
    }
    // Per-level random stream that lives in the state, so previews stay exact.
    function rand(s) {
      s.rs = (s.rs + 0x6D2B79F5) | 0;
      let t = Math.imul(s.rs ^ (s.rs >>> 15), 1 | s.rs);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function weighted(list, rnd) {
      const tot = list.reduce((a, c) => a + c.w, 0);
      if (tot <= 0) return null;
      let r = rnd() * tot;
      for (const c of list) { r -= c.w; if (r <= 0) return c; }
      return list[list.length - 1];
    }

    /* ---------------- item placement (level-design rules) ----------------
       Gold cards: 1-2 per level, usually a short detour off the main route, often in sight of
       a monster, so grabbing one is a choice with a risk. Bigger letters appear deeper in.
       Hearts: rare; more likely on crowded levels, tucked in side pockets.
       Star shields: from level 3, more likely on crowded levels, placed on the way in, just
       before the first fight. Nothing spawns in a monster's immediate reach or by the start. */
    function placeItems(s, rnd) {
      const I = cfg.items, li = s.levelIndex, nE = s.enemies.length;
      const walk = (x, y) => walkable(s, x, y);
      const dS = bfs(s, [s.start], walk), dE = bfs(s, [s.exit], walk);
      const L = dS[idx(s, s.exit.x, s.exit.y)];
      const th = threat(s);
      const cells = [];
      for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
        const k = idx(s, x, y);
        if (!walk(x, y) || isExit(s, x, y) || enemyAt(s, x, y) || dS[k] < 2 || th.imm.has(k)) continue;
        if (s.items.some(i => i.x === x && i.y === y)) continue;
        const near = Math.min(99, ...alive(s).map(e => hexDist(e, { x, y })));
        cells.push({ x, y, k, detour: dS[k] + dE[k] - L, near, pot: th.pot.has(k), dS: dS[k] });
      }
      const spaced = c => s.items.every(i => hexDist(i, c) >= 3);
      const put = (kind, weight, v) => {
        const c = weighted(cells.filter(spaced).map(c => Object.assign({ w: weight(c) }, c)), rnd);
        if (c) addItem(s, kind, c.x, c.y, v);
      };
      // gold cards
      const nGold = 1 + (rnd() < I.gold.secondChance + li * 0.04 ? 1 : 0);
      const pool = I.gold.letters.slice();
      for (let g = 0; g < nGold && pool.length; g++) {
        const depth = li / 9;
        const pick = weighted(pool.map((v, i) => ({ v, w: (4 - i) * (1 - depth) + (i + 1) * depth })), rnd);
        pool.splice(pool.indexOf(pick.v), 1);
        put('card', c => (c.detour === 0 ? 1 : c.detour <= 3 ? 3 : 1.5) * (c.pot ? 1.6 : 1), pick.v);
      }
      // heart
      if (rnd() < I.heart.chance + (nE >= 4 ? I.heart.crowdBonus : 0) && li >= I.heart.fromLevel)
        put('heart', c => (c.detour >= 2 ? 3 : 1) * (c.near <= 3 ? 1.5 : 1));
      // star shield
      if (li >= I.shield.fromLevel && rnd() < I.shield.chance + (nE >= 3 ? I.shield.crowdBonus : 0))
        put('shield', c => (c.detour <= 1 ? 3 : 0.5) * (c.near >= 3 && c.near <= 5 ? 3 : 0.5));
    }

    /* ---------------- board queries ---------------- */

    const inB = (s, x, y) => x >= 0 && y >= 0 && x < s.cols && y < s.rows;
    const terr = (s, x, y) => TERRAIN[s.tiles[y][x]];
    const walkable = (s, x, y) => inB(s, x, y) && terr(s, x, y).walk;
    const solid = (s, x, y) => !inB(s, x, y) || terr(s, x, y).solid;
    const enemyAt = (s, x, y, exceptId) => s.enemies.find(e => !e.dead && e.x === x && e.y === y && e.id !== exceptId) || null;
    const playerAt = (s, x, y) => s.player.x === x && s.player.y === y;
    const isExit = (s, x, y) => s.exit.x === x && s.exit.y === y;
    const enemyMayStand = (s, x, y) => walkable(s, x, y) && (cfg.enemiesMayEnterExit || !isExit(s, x, y));
    const idx = (s, x, y) => y * s.cols + x;
    const alive = s => s.enemies.filter(e => !e.dead);

    function bfs(s, sources, passable) {
      const dist = new Array(s.cols * s.rows).fill(-1);
      const q = [];
      for (const p of sources) { dist[idx(s, p.x, p.y)] = 0; q.push(p); }
      for (let h = 0; h < q.length; h++) {
        const c = q[h], d = dist[idx(s, c.x, c.y)];
        for (const k of DIR_ORDER) {
          const n = step(c.x, c.y, k);
          if (!inB(s, n.x, n.y) || dist[idx(s, n.x, n.y)] !== -1 || !passable(n.x, n.y)) continue;
          dist[idx(s, n.x, n.y)] = d + 1;
          q.push(n);
        }
      }
      return dist;
    }

    /** Tiles an enemy can end its move on (with paths). mode 'threat' ignores other characters. */
    function reachable(s, e, mode) {
      const st = cfg.enemies[e.type];
      const out = [{ x: e.x, y: e.y, path: [] }];
      const seen = new Set([idx(s, e.x, e.y)]);
      let frontier = out.slice();
      for (let i = 0; i < st.move; i++) {
        const next = [];
        for (const c of frontier) {
          for (const k of DIR_ORDER) {
            const n = step(c.x, c.y, k);
            if (!enemyMayStand(s, n.x, n.y) || seen.has(idx(s, n.x, n.y))) continue;
            if (mode === 'real' && (enemyAt(s, n.x, n.y, e.id) || playerAt(s, n.x, n.y))) continue;
            if (st.leash != null && hexDist(n, e.anchor) > st.leash) continue;
            seen.add(idx(s, n.x, n.y));
            const o = { x: n.x, y: n.y, path: c.path.concat([n]) };
            out.push(o); next.push(o);
          }
        }
        frontier = next;
      }
      return out;
    }

    /** Tiles an enemy could strike from (x, y). */
    function attackTiles(s, e, x, y, mode) {
      const st = cfg.enemies[e.type], out = [];
      for (const k of DIR_ORDER) {
        for (let i = 1; i <= st.range; i++) {
          const n = step(x, y, k, i);
          if (solid(s, n.x, n.y)) break;
          if (walkable(s, n.x, n.y)) out.push(n);
          if (mode === 'real' && enemyAt(s, n.x, n.y, e.id)) break;
          if (!st.ranged) break;
        }
      }
      return out;
    }

    /** Distance if enemy e standing at (x, y) can hit the player now, else 0. */
    function shotAt(s, e, x, y) {
      const st = cfg.enemies[e.type];
      const ln = lineTo({ x, y }, s.player);
      if (!ln || ln.dist > st.range) return 0;
      for (let i = 1; i < ln.dist; i++) {
        const n = step(x, y, ln.dir, i);
        if (solid(s, n.x, n.y) || enemyAt(s, n.x, n.y, e.id)) return 0;
      }
      return ln.dist;
    }

    /* ---------------- threat overlay ---------------- */

    function threat(s) {
      const per = {}, imm = new Set(), pot = new Set();
      for (const e of alive(s)) {
        const a = new Set(attackTiles(s, e, e.x, e.y, 'threat').map(t => idx(s, t.x, t.y)));
        const b = new Set();
        const reach = reachable(s, e, 'threat');
        for (const r of reach) for (const t of attackTiles(s, e, r.x, r.y, 'threat')) {
          const k = idx(s, t.x, t.y);
          if (!a.has(k)) b.add(k);
        }
        per[e.id] = { imm: a, pot: b, reach: reach.map(r => idx(s, r.x, r.y)) };
        a.forEach(k => imm.add(k));
        b.forEach(k => pot.add(k));
      }
      imm.forEach(k => pot.delete(k));
      return { per, imm, pot };
    }

    /* ---------------- player actions ---------------- */

    /** Walking distances from the player. Monsters block; the exit can be entered but not crossed.
        Among equally short routes, the one that picks up the most items is preferred. */
    function walkField(s) {
      const N = s.cols * s.rows, dist = new Array(N).fill(-1), par = new Array(N).fill(-1), got = new Array(N).fill(0);
      const p = s.player, itemAt = new Set(s.items.map(i => idx(s, i.x, i.y)));
      dist[idx(s, p.x, p.y)] = 0;
      const q = [{ x: p.x, y: p.y }];
      for (let h = 0; h < q.length; h++) {
        const c = q[h], ck = idx(s, c.x, c.y);
        if (h > 0 && isExit(s, c.x, c.y)) continue;
        for (const k of DIR_ORDER) {
          const n = step(c.x, c.y, k);
          if (!walkable(s, n.x, n.y) || enemyAt(s, n.x, n.y)) continue;
          const nk = idx(s, n.x, n.y), g = got[ck] + (itemAt.has(nk) ? 1 : 0);
          if (dist[nk] === -1) { dist[nk] = dist[ck] + 1; par[nk] = ck; got[nk] = g; q.push(n); }
          else if (dist[nk] === dist[ck] + 1 && g > got[nk]) { par[nk] = ck; got[nk] = g; }
        }
      }
      return { dist, par };
    }
    function pathTo(s, f, k) {
      const out = [];
      while (f.dist[k] > 0) { out.unshift({ x: k % s.cols, y: (k / s.cols) | 0 }); k = f.par[k]; }
      return out;
    }

    /** Validates and describes playing card v toward hex t.to, without changing state. */
    function plan(s, v, t, field) {
      t = t || {};
      const p = s.player, n = value(v), to = t.to;
      const res = { v, n, valid: false, reason: '', path: [], end: { x: p.x, y: p.y }, hits: [], exit: false, to, pickups: [] };
      if (!to || !inB(s, to.x, to.y)) { res.reason = 'Choose a hex'; return res; }
      const f = field || walkField(s);
      const e = enemyAt(s, to.x, to.y);
      if (e) {
        let best = -1, bd = Infinity;
        for (const k of DIR_ORDER) {
          const nb = step(e.x, e.y, k);
          if (!inB(s, nb.x, nb.y)) continue;
          const nk = idx(s, nb.x, nb.y), d = f.dist[nk];
          if (d < 0 || (d > 0 && isExit(s, nb.x, nb.y))) continue;
          if (d < bd) { bd = d; best = nk; }
        }
        if (best < 0 || bd + 1 > n) { res.reason = 'Out of reach'; return res; }
        res.path = pathTo(s, f, best);
        res.hits.push({ id: e.id, x: e.x, y: e.y, damage: Math.max(0, n - (bd + 1) + s.collisionBonus) });
        if (!res.hits[0].damage) { res.reason = 'Too close to deal damage'; return res; }
      } else {
        const k = idx(s, to.x, to.y), d = f.dist[k];
        if (d <= 0 || d > n) { res.reason = d === 0 ? 'Already here' : 'Out of reach'; return res; }
        res.path = pathTo(s, f, k);
        res.exit = isExit(s, to.x, to.y);
      }
      if (res.path.length) res.end = res.path[res.path.length - 1];
      res.pickups = s.items.filter(i => res.path.some(q => q.x === i.x && q.y === i.y)).map(i => i.id);
      res.valid = true;
      return res;
    }

    /** Every hex card v can be played toward (moves and attacks). */
    function targets(s, v, field) {
      const f = field || walkField(s), n = value(v), out = [];
      for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
        const k = idx(s, x, y), d = f.dist[k];
        if (d > 0 && d <= n) out.push({ x, y });
        else if (enemyAt(s, x, y) && plan(s, v, { to: { x, y } }, f).valid) out.push({ x, y });
      }
      return out;
    }

    /** The card the game plays for a tap on hex `to`: cheapest white card that does the job
        (gold cards are kept for when nothing else will do); for attacks, the cheapest card that
        defeats the monster, else the hardest-hitting one. Returns a hand index or -1. */
    function autoCard(s, to) {
      const f = walkField(s), e = enemyAt(s, to.x, to.y);
      const opts = s.hand.map((c, i) => ({ i, c, pl: plan(s, c.v, { to }, f) })).filter(o => o.pl.valid);
      if (!opts.length) return -1;
      const rank = o => (isGold(o.c.v) ? 100 : 0) + value(o.c.v);
      if (e) {
        const kill = opts.filter(o => o.pl.hits[0].damage >= e.hp).sort((a, b) => rank(a) - rank(b));
        if (kill.length) return kill[0].i;
        opts.sort((a, b) => (isGold(a.c.v) - isGold(b.c.v)) || (b.pl.hits[0].damage - a.pl.hits[0].damage) || rank(a) - rank(b));
        return opts[0].i;
      }
      opts.sort((a, b) => rank(a) - rank(b));
      return opts[0].i;
    }

    function damageEnemy(s, id, amount, events) {
      const e = s.enemies.find(z => z.id === id);
      if (!e || e.dead) return;
      e.hp = Math.max(0, e.hp - amount);
      events.push({ t: 'hurt', id, amount, hp: e.hp });
      if (e.hp <= 0) {
        e.dead = true; s.kills++; events.push({ t: 'die', id });
        // Mercy drop: a monster beaten while you are nearly out of hearts may leave one behind.
        if (!s.forecast && !s.mercyUsed && s.player.hp <= cfg.items.heart.mercyBelow && rand(s) < cfg.items.heart.mercyChance) {
          s.mercyUsed = true;
          events.push({ t: 'spawn', item: addItem(s, 'heart', e.x, e.y) });
        }
      }
    }

    function pickup(s, it, events) {
      const p = s.player;
      s.items = s.items.filter(i => i !== it);
      if (it.kind === 'heart') p.hp = Math.min(p.maxHp, p.hp + cfg.items.heart.heal);
      else if (it.kind === 'shield') p.shield = Math.max(p.shield, cfg.items.shield.turns);
      else if (it.kind === 'card') s.hand.push({ id: 'g' + it.id, v: it.v });
      events.push({ t: 'pickup', item: it, hp: p.hp, shield: p.shield });
    }

    const hasValidAction = (s, v) => targets(s, v).length > 0;
    const anyValid = s => { const f = walkField(s); return s.hand.some(c => targets(s, c.v, f).length > 0); };
    const isFree = v => !!cfg.lettersAreFree && isGold(v);

    /** Lifeline: if the deck is spent, the hand is nearly empty and the exit is out of reach,
        one gold card appears a few hexes away, toward the exit (once per level). */
    function lifeline(s, events) {
      if (s.forecast || s.lifelineUsed || s.pile.length || s.hand.length > 2) return;
      const dEx = bfs(s, [s.exit], (x, y) => walkable(s, x, y));
      const me = dEx[idx(s, s.player.x, s.player.y)];
      if (s.hand.some(c => value(c.v) >= me)) return;
      const f = walkField(s), th = threat(s), cand = [];
      for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
        const k = idx(s, x, y), d = f.dist[k];
        if (d >= 2 && d <= 4 && dEx[k] < me && !isExit(s, x, y) && !th.imm.has(k) && !s.items.some(i => i.x === x && i.y === y)) cand.push({ x, y, w: 1 });
      }
      const c = weighted(cand, () => rand(s));
      if (!c) return;
      s.lifelineUsed = true;
      events.push({ t: 'spawn', item: addItem(s, 'card', c.x, c.y, rand(s) < 0.5 ? 'D' : 'C') });
    }

    /** Commits a card toward a hex. Returns { ok, events } or { ok:false, reason }. */
    function commit(s, handIndex, target) {
      if (s.over) return { ok: false, reason: 'Level is over' };
      const card = s.hand[handIndex];
      if (!card) return { ok: false, reason: 'No card' };
      const pl = plan(s, card.v, target);
      if (!pl.valid) return { ok: false, reason: pl.reason };
      const events = [], p = s.player;
      s.hand.splice(handIndex, 1);
      s.used.push(card);
      s.turn++;
      events.push({ t: 'play', card, plan: pl });

      if (pl.path.length) {
        events.push({ t: 'move', who: 'P', from: { x: p.x, y: p.y }, path: pl.path });
        for (const q of pl.path) {
          p.x = q.x; p.y = q.y;
          const it = s.items.find(i => i.x === q.x && i.y === q.y);
          if (it) pickup(s, it, events);
        }
      }
      for (const h of pl.hits) {
        events.push({ t: 'bump', who: 'P', to: { x: h.x, y: h.y }, id: h.id });
        damageEnemy(s, h.id, h.damage, events);
      }

      if (isExit(s, p.x, p.y)) {
        s.over = 'exit';
        events.push({ t: 'exit' });
        return { ok: true, events };
      }

      const free = isFree(card.v);
      if (free) events.push({ t: 'free' });
      else if (s.aiEnabled) {
        enemyTurn(s, events);
        if (p.shield > 0) { p.shield--; events.push({ t: 'shield', left: p.shield }); }
      }

      if (p.hp <= 0) {
        s.over = 'dead';
        events.push({ t: 'defeat' });
        return { ok: true, events };
      }
      if (s.pile.length && !free) {
        const c = s.pile.shift();
        s.hand.push(c);
        events.push({ t: 'draw', card: c });
      }
      // Fairness valve: if nothing in hand can be played but the deck still has cards,
      // keep drawing until something is playable (rare).
      while (s.pile.length && !anyValid(s)) {
        const c = s.pile.shift();
        s.hand.push(c);
        events.push({ t: 'draw', card: c, extra: true });
      }
      lifeline(s, events);
      if (!s.hand.length) { s.over = 'deck'; events.push({ t: 'exhausted' }); }
      else if (!anyValid(s)) { s.over = 'stuck'; events.push({ t: 'exhausted' }); }
      return { ok: true, events };
    }

    /* ---------------- enemy AI ---------------- */

    function enemyTurn(s, events) {
      events.push({ t: 'enemyPhase' });
      for (const e of s.enemies) {
        if (e.dead || s.player.hp <= 0) continue;
        const mv = AI[e.type](s, e);
        if (mv && mv.path.length) {
          events.push({ t: 'emove', id: e.id, from: { x: e.x, y: e.y }, path: mv.path });
          e.x = mv.x; e.y = mv.y;
        }
        strike(s, e, events);
      }
    }

    function strike(s, e, events) {
      const st = cfg.enemies[e.type], p = s.player;
      const ok = st.ranged ? shotAt(s, e, e.x, e.y) > 0 : hexDist(e, p) === 1;
      if (!ok) return;
      const amount = p.shield > 0 ? 0 : st.damage;
      p.hp = Math.max(0, p.hp - amount);
      events.push({ t: 'strike', id: e.id, kind: st.ranged ? 'spit' : 'melee', from: { x: e.x, y: e.y }, to: { x: p.x, y: p.y }, amount, blocked: amount === 0, hp: p.hp });
    }

    function chaseField(s, e, loose) {
      return bfs(s, [s.player], (x, y) => enemyMayStand(s, x, y) && (loose || !enemyAt(s, x, y, e.id)));
    }

    function pickBest(cands, score) {
      let best = cands[0], bs = score(best);
      for (let i = 1; i < cands.length; i++) {
        const sc = score(cands[i]);
        for (let k = 0; k < sc.length; k++) {
          if (sc[k] < bs[k]) { best = cands[i]; bs = sc; break; }
          if (sc[k] > bs[k]) break;
        }
      }
      return best;
    }

    const AI = {
      // Spider: shortest route to the player; stops as soon as it is adjacent.
      hunter(s, e) {
        if (hexDist(e, s.player) === 1) return null;
        const st = cfg.enemies.hunter;
        let field = chaseField(s, e, false);
        if (field[idx(s, e.x, e.y)] < 0) field = chaseField(s, e, true);
        let cur = { x: e.x, y: e.y };
        const path = [];
        for (let i = 0; i < st.move; i++) {
          if (hexDist(cur, s.player) === 1) break;
          const here = field[idx(s, cur.x, cur.y)];
          let best = null, bd = here < 0 ? Infinity : here;
          for (const k of DIR_ORDER) {
            const n = step(cur.x, cur.y, k);
            if (!enemyMayStand(s, n.x, n.y) || enemyAt(s, n.x, n.y, e.id) || playerAt(s, n.x, n.y)) continue;
            const d = field[idx(s, n.x, n.y)];
            if (d >= 0 && d < bd) { bd = d; best = n; }
          }
          if (!best) break;
          cur = best; path.push(best);
        }
        return { x: cur.x, y: cur.y, path };
      },

      // Snake: seeks a clear straight line to the player at a comfortable distance.
      archer(s, e) {
        const st = cfg.enemies.archer;
        const cands = reachable(s, e, 'real');
        const own = (x, y) => x === e.x && y === e.y;
        const free = (x, y) => own(x, y) || (enemyMayStand(s, x, y) && !enemyAt(s, x, y, e.id) && !playerAt(s, x, y));
        const firing = [];
        for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) if (free(x, y) && shotAt(s, e, x, y)) firing.push({ x, y });
        const field = firing.length ? bfs(s, firing, free) : null;
        const best = pickBest(cands, c => {
          const d = shotAt(s, e, c.x, c.y);
          if (d) return [0, d === 1 ? 1 : 0, Math.abs(d - st.preferredDistance)];
          const fd = field ? field[idx(s, c.x, c.y)] : -1;
          return [1, fd < 0 ? 99 : fd, hexDist(c, s.player)];
        });
        return { x: best.x, y: best.y, path: best.path };
      },

      // Beetle: holds its post; engages only players who come close to what it guards.
      guardian(s, e) {
        const st = cfg.enemies.guardian;
        if (hexDist(e, s.player) === 1) return null;
        const cands = reachable(s, e, 'real');
        const engaged = hexDist(s.player, e.anchor) <= st.engageRadius;
        let field = chaseField(s, e, false);
        if (field[idx(s, e.x, e.y)] < 0) field = chaseField(s, e, true);
        const best = pickBest(cands, c => {
          if (!engaged) return [hexDist(c, e.anchor)];
          const fd = field[idx(s, c.x, c.y)];
          return [hexDist(c, s.player) === 1 ? 0 : 1, fd < 0 ? 99 : fd, hexDist(c, e.anchor)];
        });
        return { x: best.x, y: best.y, path: best.path };
      }
    };

    /* ---------------- preview / forecast ---------------- */

    function preview(s, handIndex, target) {
      const card = s.hand[handIndex];
      const pl = plan(s, card.v, target);
      const out = { plan: pl, hi: handIndex, damage: 0, attackers: [], kills: [], dies: false, exit: pl.exit, free: isFree(card.v) };
      if (!pl.valid) return out;
      const sim = clone(s);
      sim.pile = []; // forecasting must not reveal upcoming draws
      sim.forecast = true; // ...or chance drops
      const r = commit(sim, handIndex, target);
      for (const ev of r.events) {
        if (ev.t === 'strike' && ev.amount) { out.damage += ev.amount; out.attackers.push(ev.id); }
        if (ev.t === 'die') out.kills.push(ev.id);
      }
      out.dies = sim.player.hp <= 0;
      return out;
    }

    const cardsLeft = s => s.hand.length + s.pile.length;

    /* ---------------- map validation ---------------- */

    function validateLevel(def) {
      const problems = [];
      const s = newLevel(newRun({ seed: 1 }), def, 1);
      if (!s.exit) { problems.push('no exit'); return problems; }
      const field = bfs(s, [s.start], (x, y) => walkable(s, x, y));
      if (field[idx(s, s.exit.x, s.exit.y)] < 0) problems.push('exit unreachable');
      for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
        if (walkable(s, x, y) && field[idx(s, x, y)] < 0) problems.push('isolated tile ' + x + ',' + y);
      }
      if (threat(s).imm.has(idx(s, s.start.x, s.start.y))) problems.push('start inside immediate attack range');
      return problems;
    }

    return {
      DIRS, DIR_ORDER, TERRAIN, CARD_ORDER, isGold, isFree, value, clone, hexDist, lineTo, step, mulberry32,
      manhattan: hexDist,
      newRun, newLevel, buildDeck, carryOver, handSizeFor, plan, targets, autoCard, walkField, preview, commit, threat,
      hasValidAction, anyValid, cardsLeft, validateLevel, bfs, reachable, idx,
      enemyAt, walkable, alive
    };
  }

  return { create, DIRS, DIR_ORDER, CARD_ORDER, step, hexDist, lineTo, toAxial, fromAxial };
});
