/* Run with:  node test/engine.test.js
   Rule tests for the hex engine, map validation, and an autoplay bot that estimates how
   winnable each level is across many shuffles. */
'use strict';
const assert = require('node:assert');
const CONFIG = require('../js/config.js');
const LEVELS = require('../js/levels.js');
const E = require('../js/engine.js').create(CONFIG);
const GEN = require('../js/levelgen.js');
const genDef = (li, seed) => GEN.generate(E, LEVELS[li], li, seed);

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (err) { console.log('  FAIL ' + name + '\n       ' + err.message); process.exitCode = 1; }
}
function board(map, hand) {
  const run = E.newRun({ seed: 7 });
  const s = E.newLevel(run, { name: 't', env: 'burrows', envName: 't', map }, 7);
  if (hand) { s.pile = s.hand.concat(s.pile); s.hand = hand.map((v, i) => ({ id: 'h' + i, v })); }
  s.aiEnabled = false;
  return s;
}
const at = s => [s.player.x, s.player.y];
// 7×7 open board, start in column 2 at the bottom.
const open = ['E......', '.......', '.......', '.......', '.......', '.......', '..S....'];

console.log('Hex geometry');
test('six neighbours, all at distance 1', () => {
  for (const x of [2, 3]) {
    const ns = E.DIR_ORDER.map(d => E.step(x, 3, d));
    assert.strictEqual(new Set(ns.map(n => n.x + ',' + n.y)).size, 6);
    ns.forEach(n => assert.strictEqual(E.hexDist({ x, y: 3 }, n), 1));
  }
});
test('n moves straight up a column; ne from an even column lands one column right', () => {
  assert.deepStrictEqual(E.step(2, 4, 'n'), { x: 2, y: 3 });
  assert.deepStrictEqual(E.step(2, 4, 'ne'), { x: 3, y: 3 });
  assert.deepStrictEqual(E.step(3, 3, 'ne'), { x: 4, y: 3 });
});
test('lineTo finds straight lines only', () => {
  assert.deepStrictEqual(E.lineTo({ x: 2, y: 4 }, { x: 2, y: 1 }), { dir: 'n', dist: 3 });
  assert.deepStrictEqual(E.lineTo({ x: 2, y: 4 }, E.step(2, 4, 'se', 3)), { dir: 'se', dist: 3 });
  assert.strictEqual(E.lineTo({ x: 2, y: 4 }, { x: 3, y: 1 }), null);
});

console.log('Deck');
test('a fresh deck of 21 white cards: 1×6, 2×5, 3×4, 4×3, 5×2, 6×1; no gold cards are dealt', () => {
  const d = E.buildDeck(E.newRun());
  assert.strictEqual(d.length, 21);
  const count = v => d.filter(c => c.v === v).length;
  assert.deepStrictEqual(['1', '2', '3', '4', '5', '6', 'A', 'B', 'C', 'D'].map(count), [6, 5, 4, 3, 2, 1, 0, 0, 0, 0]);
});
test('letters are worth A=10, B=9, C=8, D=7', () => {
  assert.deepStrictEqual(['A', 'B', 'C', 'D'].map(E.value), [10, 9, 8, 7]);
});
test('hand grows along the journey: 3 cards on levels 1-2, 4 on 3-4, 5 on 5-6, 6 from 7', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(E.handSizeFor), [3, 3, 4, 4, 5, 5, 6, 6, 6, 6]);
  const s7 = E.newLevel(E.newRun({ levelIndex: 6 }), LEVELS[6], 3);
  assert.strictEqual(s7.hand.length, 6); assert.strictEqual(s7.pile.length, 15);
});
test('level 1 starts with 3 in hand and 18 in the pile; saved cards are added on top of a fresh deck', () => {
  const run = E.newRun();
  const s = E.newLevel(run, LEVELS[0], 3);
  assert.strictEqual(s.hand.length, 3); assert.strictEqual(s.pile.length, 18);
  run.carry = ['A', '3', '3'];
  const s2 = E.newLevel(run, LEVELS[0], 3);
  assert.strictEqual(s2.hand.length + s2.pile.length, 24);
  assert.ok(s2.hand.concat(s2.pile).some(c => c.v === 'A'));
});
test('at most 3 cards carry over, best first', () => {
  const s = E.newLevel(E.newRun(), LEVELS[0], 3);
  s.hand.push({ id: 'x', v: 'B' });
  const c = E.carryOver(s);
  assert.strictEqual(c.length, 3); assert.strictEqual(c[0], 'B');
});
test('health is full at the start of every level', () => {
  const run = E.newRun(); run.hp = 1;
  assert.strictEqual(E.newLevel(run, LEVELS[0], 3).player.hp, CONFIG.player.maxHp);
});

console.log('Movement & collision');
const T = (x, y) => ({ to: { x, y } });
test('a 3 card walks to any hex up to 3 away', () => {
  const s = board(open, ['3']);
  assert.ok(E.commit(s, 0, T(2, 3)).ok); assert.deepStrictEqual(at(s), [2, 3]);
  const s2 = board(open, ['3']);
  assert.ok(E.commit(s2, 0, T(4, 4)).ok); assert.deepStrictEqual(at(s2), [4, 4]);
});
test('a hex further than the card value is out of reach', () => {
  const s = board(open, ['3']);
  assert.ok(!E.plan(s, '3', T(2, 2)).valid);
});
test('the whole number can be used around walls: a 6 turns the corner', () => {
  const s = board(['E......', '.......', '.......', '.###...', '.......', '.......', '..S....'], ['6']);
  const pl = E.plan(s, '6', T(2, 2));
  assert.ok(pl.valid); assert.ok(pl.path.length > 4 && pl.path.length <= 6);
  assert.ok(pl.path.every(q => s.tiles[q.y][q.x] !== 'wall'));
});
test('damage = card value − distance (4 vs enemy 2 away = 2)', () => {
  const s = board(['E......', '.......', '.......', '.......', '..h....', '.......', '..S....'], ['4']);
  assert.strictEqual(E.plan(s, '4', T(2, 4)).hits[0].damage, 2);
  E.commit(s, 0, T(2, 4));
  assert.strictEqual(E.hexDist(s.player, s.enemies[0]), 1); assert.strictEqual(s.enemies[0].hp, 2);
});
test('distance to an enemy counts the route walked, not a straight line', () => {
  const s = board(['E......', '.......', '..h....', '.###...', '.......', '.......', '..S....'], ['6']);
  const pl = E.plan(s, '6', T(2, 2));
  assert.strictEqual(pl.hits[0].damage, 6 - (pl.path.length + 1));
});
test('A (10) into an adjacent enemy deals 9; the player does not move', () => {
  const s = board(['E......', '.......', '.......', '.......', '.......', '..h....', '..S....'], ['A']);
  E.commit(s, 0, T(2, 5));
  assert.ok(s.enemies[0].dead); assert.deepStrictEqual(at(s), [2, 6]);
});
test('1 into an adjacent enemy is refused and consumes nothing', () => {
  const s = board(['E......', '.......', '.......', '.......', '.......', '..h....', '..S....'], ['1']);
  assert.ok(!E.commit(s, 0, T(2, 5)).ok); assert.strictEqual(s.hand.length, 1); assert.strictEqual(s.turn, 0);
});
test('monsters block routes; walls and water cannot be entered', () => {
  const s = board(['E......', '.......', '.......', '.......', '..~....', '.......', '..S....'], ['6']);
  assert.ok(!E.plan(s, '6', T(2, 4)).valid);
});
test('entering the exit ends the level at once; routes never pass through it', () => {
  const s = board(['.......', '..E....', '.......', '.......', '.......', '.......', '..S....'], ['A']);
  s.aiEnabled = true;
  const r = E.commit(s, 0, T(2, 1));
  assert.strictEqual(s.over, 'exit'); assert.ok(!r.events.some(e => e.t === 'enemyPhase'));
  const s2 = board(['.......', '..E....', '.......', '.......', '.......', '.......', '..S....'], ['A']);
  assert.ok(E.plan(s2, 'A', T(2, 0)).path.every(q => !(q.x === 2 && q.y === 1)));
});
test('reaching the exit with the last card wins; running out of cards loses', () => {
  const s = board(['.......', '.......', '.......', '.......', '..E....', '.......', '..S....'], ['2']);
  s.pile = []; E.commit(s, 0, T(2, 4)); assert.strictEqual(s.over, 'exit');
  const s2 = board(open, ['1']); s2.pile = []; s2.lifelineUsed = true; E.commit(s2, 0, T(2, 5)); assert.strictEqual(s2.over, 'deck');
});
test('one replacement card is drawn after each white card', () => {
  const s = board(open, ['1', '1']);
  const before = s.pile.length;
  E.commit(s, 0, T(2, 5));
  assert.strictEqual(s.hand.length, 2); assert.strictEqual(s.pile.length, before - 1);
});

console.log('Tap to move: automatic card choice');
test('a tap plays the cheapest white card that reaches', () => {
  const s = board(open, ['5', '2', '3', 'D']);
  assert.strictEqual(s.hand[E.autoCard(s, { x: 2, y: 4 })].v, '2');
  assert.strictEqual(s.hand[E.autoCard(s, { x: 2, y: 3 })].v, '3');
});
test('gold cards are used only when no white card will do', () => {
  const s = board(open, ['2', 'D']);
  assert.strictEqual(s.hand[E.autoCard(s, { x: 2, y: 0 })].v, 'D');
});
test('attacks use the cheapest card that defeats the monster', () => {
  const s = board(['E......', '.......', '.......', '.......', '..h....', '.......', '..S....'], ['6', '3', '5']);
  assert.strictEqual(s.hand[E.autoCard(s, { x: 2, y: 4 })].v, '6'); // spider 4 hp: 6 − 2 = 4
  s.enemies[0].hp = 3;
  assert.strictEqual(s.hand[E.autoCard(s, { x: 2, y: 4 })].v, '5');
});

console.log('Gold cards & items');
function withItem(map, hand, kind, x, y, v) {
  const s = board(map, hand); s.items = [{ id: 'z', kind, x, y, v }]; return s;
}
test('gold cards are free actions: monsters do not move and no card is drawn', () => {
  const s = board(['E......', '.......', '...h...', '.......', '.......', '.......', '..S....'], ['D', '1']);
  s.aiEnabled = true;
  const pile = s.pile.length, r = E.commit(s, 0, T(1, 5));
  assert.ok(r.ok); assert.ok(!r.events.some(e => e.t === 'enemyPhase'));
  assert.deepStrictEqual([s.enemies[0].x, s.enemies[0].y], [3, 2]); assert.strictEqual(s.pile.length, pile);
});
test('walking over a gold card adds it to the hand', () => {
  const s = withItem(open, ['3'], 'card', 2, 5, 'B');
  E.commit(s, 0, T(2, 3));
  assert.ok(s.hand.some(c => c.v === 'B')); assert.strictEqual(s.items.length, 0);
});
test('a heart heals 2, never above the maximum', () => {
  const s = withItem(open, ['1'], 'heart', 2, 5); s.player.hp = 3;
  E.commit(s, 0, T(2, 5)); assert.strictEqual(s.player.hp, 5);
  const s2 = withItem(open, ['1'], 'heart', 2, 5); s2.player.hp = 6;
  E.commit(s2, 0, T(2, 5)); assert.strictEqual(s2.player.hp, 6);
});
test('a star shield blocks every attack for 3 enemy turns', () => {
  const s = withItem(['E......', '.......', '.......', '.......', '.......', '.......', 'h.S....'], ['1', '1', '1', '1', '1'], 'shield', 1, 5);
  s.aiEnabled = true;
  E.commit(s, 0, T(1, 5));
  assert.strictEqual(s.player.shield, 2);
  E.commit(s, 0, T(1, 6)); E.commit(s, 0, T(1, 5));
  assert.strictEqual(s.player.hp, 6); assert.strictEqual(s.player.shield, 0);
  E.commit(s, 0, T(1, 6));
  assert.ok(s.player.hp < 6);
});
test('item placement: 1–2 gold cards per level, at most one heart and one shield, never in harm\'s way', () => {
  let hearts = 0, shields = 0;
  for (let seed = 1; seed <= 60; seed++) LEVELS.forEach((def, li) => {
    const s = E.newLevel(E.newRun({ seed, levelIndex: li }), def, seed * 7 + li);
    const n = k => s.items.filter(i => i.kind === k).length;
    assert.ok(n('card') >= 1 && n('card') <= 2);
    assert.ok(n('heart') <= 1 && n('shield') <= 1);
    hearts += n('heart'); shields += n('shield');
    const imm = E.threat(s).imm;
    for (const i of s.items) {
      assert.ok(E.walkable(s, i.x, i.y) && !E.enemyAt(s, i.x, i.y));
      assert.ok(!imm.has(E.idx(s, i.x, i.y)), 'item in reach of a monster');
      assert.ok(E.hexDist(i, s.start) >= 2 && !(i.x === s.exit.x && i.y === s.exit.y));
    }
    if (li < 2) assert.strictEqual(n('shield'), 0);
  });
  assert.ok(hearts > 30 && hearts < 300, 'hearts are rare: ' + hearts + '/600 levels');
  assert.ok(shields > 30 && shields < 350, 'shields: ' + shields + '/600');
});
test('a monster beaten at low health can drop a heart, at most once per level', () => {
  let drops = 0;
  for (let k = 0; k < 40; k++) {
    const s = board(['E......', '.......', '.......', '.......', '.......', '..h....', '..S....'], ['A']);
    s.rs = k * 977; s.player.hp = 2; s.items = [];
    E.commit(s, 0, T(2, 5));
    drops += s.items.filter(i => i.kind === 'heart').length;
  }
  assert.ok(drops > 5 && drops < 35, drops + '/40');
});

console.log('Enemy AI');
test('Spider moves up to 2 and bites when adjacent', () => {
  const s = board(['E......', '.......', '..h....', '.......', '.......', '.......', '..S....'], ['1']);
  s.aiEnabled = true;
  E.commit(s, 0, T(2, 5)); // spider (2,2) -> (2,4), adjacent
  assert.strictEqual(s.player.hp, 5);
});
test('enemies never share a hex and never hurt each other', () => {
  const s = board(['E......', 'hhh....', '.......', '.......', '.......', '.......', '...S...'], ['1', '1', '1']);
  s.aiEnabled = true;
  for (let i = 0; i < 3; i++) {
    const m = legalMoves(s)[0]; E.commit(s, m.i, m.t);
    const keys = s.enemies.filter(e => !e.dead).map(e => e.x + ',' + e.y);
    assert.strictEqual(new Set(keys).size, keys.length);
    assert.ok(s.enemies.every(e => e.hp === e.maxHp));
  }
});
test('Snake spits along a clear straight line; trees block it, water does not', () => {
  const s = board(['E......', '..a....', '.......', '.......', '.......', '.......', '..S....'], ['1']);
  s.aiEnabled = true;
  E.commit(s, 0, T(2, 5));
  assert.strictEqual(s.player.hp, 5);
  const s2 = board(['E......', '#.a.#..', '.#.#...', '..T....', '.......', '.......', '..S....'], ['1']);
  s2.aiEnabled = true;
  E.commit(s2, 0, T(2, 5));
  assert.strictEqual(s2.player.hp, 6);
});
test('Beetle stays within its leash', () => {
  const s = board(['E........', '....g....', '.........', '.........', '.........', '.........', '....S....'], ['1', '1', '1', '1']);
  s.aiEnabled = true;
  for (let i = 0; i < 4; i++) { E.commit(s, 0, T(i % 2 ? 4 : 5, 5)); const g = s.enemies[0]; assert.ok(E.hexDist(g, g.anchor) <= 2); }
});
test('enemies never step onto the exit', () => {
  const s = board(['.E.......', 'h........', '.........', '....S....'], ['1', '1', '1']);
  s.aiEnabled = true;
  for (let i = 0; i < 3; i++) { const m = legalMoves(s).find(q => !(q.t.to.x === 1 && q.t.to.y === 0)); E.commit(s, m.i, m.t); assert.ok(!(s.enemies[0].x === 1 && s.enemies[0].y === 0)); }
});

/* ---------------- helpers for simulation ---------------- */
// What a player tapping the board can do: every reachable hex, with the card the game picks.
function legalMoves(s) {
  const f = E.walkField(s), seen = new Set(), out = [];
  for (const c of s.hand) for (const to of E.targets(s, c.v, f)) {
    const k = to.x + ',' + to.y; if (seen.has(k)) continue; seen.add(k);
    const i = E.autoCard(s, to); if (i >= 0) out.push({ i, t: { to } });
  }
  return out;
}
function bestFollow(s, m) {
  const pv = E.preview(s, m.i, m.t);
  if (!pv.free || pv.exit) return pv.damage;
  const sim = E.clone(s); sim.pile = []; sim.forecast = true;
  E.commit(sim, m.i, m.t);
  const next = legalMoves(sim);
  return next.length ? Math.min(...next.map(n => { const q = E.preview(sim, n.i, n.t); return q.free ? 0 : q.damage; })) : 99;
}

console.log('Threat & preview consistency');
test('every real enemy attack lands on a hex the overlay marked dangerous', () => {
  let checks = 0;
  for (let seed = 1; seed <= 80; seed++) for (const def of LEVELS) {
    const s = E.newLevel(E.newRun({ seed }), def, seed);
    const rnd = E.mulberry32(seed * 31);
    for (let turn = 0; turn < 25 && !s.over; turn++) {
      const th = E.threat(s), moves = legalMoves(s);
      if (!moves.length) break;
      const m = moves[Math.floor(rnd() * moves.length)];
      for (const ev of E.commit(s, m.i, m.t).events) if (ev.t === 'strike') {
        const k = E.idx(s, ev.to.x, ev.to.y);
        assert.ok(th.imm.has(k) || th.pot.has(k), 'unmarked attack at ' + JSON.stringify(ev.to));
        checks++;
      }
    }
  }
  assert.ok(checks > 50, 'enough attacks sampled (' + checks + ')');
});
test('preview forecast equals the real outcome', () => {
  for (let seed = 1; seed <= 40; seed++) for (const def of LEVELS) {
    const s = E.newLevel(E.newRun({ seed }), def, seed);
    const rnd = E.mulberry32(seed);
    for (let turn = 0; turn < 15 && !s.over; turn++) {
      const moves = legalMoves(s);
      if (!moves.length) break;
      const m = moves[Math.floor(rnd() * moves.length)];
      const pv = E.preview(s, m.i, m.t);
      const taken = E.commit(s, m.i, m.t).events.filter(e => e.t === 'strike').reduce((a, e) => a + e.amount, 0);
      assert.strictEqual(taken, pv.damage);
    }
  }
});

console.log('Maps');
LEVELS.forEach((def, i) => test(`level ${i + 1} "${def.name}": 9×11, exit reachable, no pockets, fair start`, () => {
  assert.strictEqual(def.map.length, 11); def.map.forEach(r => assert.strictEqual(r.length, 9));
  assert.deepStrictEqual(E.validateLevel(def), []);
}));
test('generated levels: 9×11, always valid, never falling back to a hand-made map (100 seeds × 10 levels)', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 100; seed++) LEVELS.forEach((base, li) => {
    const def = genDef(li, seed);
    assert.ok(def.generated, 'fell back');
    assert.strictEqual(def.map.length, 11); def.map.forEach(r => assert.strictEqual(r.length, 9));
    assert.deepStrictEqual(E.validateLevel(def), []);
    assert.strictEqual(def.env, base.env); assert.strictEqual(def.name, base.name);
    seen.add(def.map.join(''));
  });
  assert.ok(seen.size > 990, 'maps differ: ' + seen.size);
});
test('the same run seed rebuilds the same level (restart gives the same map)', () => {
  assert.deepStrictEqual(genDef(6, 1234).map, genDef(6, 1234).map);
});
LEVELS.forEach((def, i) => test(`generated level ${i + 1}: a damage-free opening exists in ≥90% of deals`, () => {
  let ok = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const s = E.newLevel(E.newRun({ seed, levelIndex: i }), genDef(i, seed), seed);
    if (legalMoves(s).some(m => bestFollow(s, m) === 0)) ok++;
  }
  assert.ok(ok >= 90, `${ok}/100`);
}));

/* ---------------- autoplay bot ---------------- */
// Greedy: avoid damage, approach the exit, save big cards; follows a free action with its best move.
function botMove(s, depth) {
  depth = depth || 0;
  const walk = E.bfs(s, [s.exit], (x, y) => E.walkable(s, x, y));
  let best = null, bs = Infinity;
  for (const m of legalMoves(s)) {
    const pv = E.preview(s, m.i, m.t);
    if (pv.exit) return Object.assign({}, m, { cost: -1e6 });
    let cost;
    if (pv.free) {
      if (depth >= 1) continue;
      const sim = E.clone(s); sim.pile = []; sim.forecast = true;
      E.commit(sim, m.i, m.t);
      const f = botMove(sim, depth + 1);
      if (!f) continue;
      cost = f.cost + 4;
    } else {
      const d = walk[E.idx(s, pv.plan.end.x, pv.plan.end.y)];
      const hpAfter = s.player.hp - pv.damage;
      cost = (pv.dies ? 1000 : 0) + pv.damage * 4 * (hpAfter <= 2 ? 3 : 1) + d * 2.2 - pv.kills.length * 6 + pv.plan.n * 0.5 - pv.plan.pickups.length * 5;
    }
    if (cost < bs) { bs = cost; best = Object.assign({}, m, { cost }); }
  }
  return best;
}
function playLevel(s) { while (!s.over) { const m = botMove(s); if (!m) { s.over = 'stuck'; break; } E.commit(s, m.i, m.t); } return s.over; }

const N = +(process.env.BOT_N || 120);
console.log(`\nPer-level bot win rate on generated maps (no saved cards, ${N} maps each):`);
LEVELS.forEach((def, li) => {
  let w = 0;
  for (let seed = 1; seed <= N; seed++) if (playLevel(E.newLevel(E.newRun({ seed, levelIndex: li }), genDef(li, seed * 7 + 3), seed * 13 + li)) === 'exit') w++;
  console.log(`  level ${li + 1}: ${Math.round(w * 100 / N)}%`);
});
console.log(`\nFull adventures (full health each level, unused cards carry over), ${N} runs:`);
let wins = 0; const lostAt = {}, carried = [];
for (let seed = 1; seed <= N; seed++) {
  const run = E.newRun({ seed });
  let li = 0;
  for (; li < LEVELS.length; li++) {
    run.levelIndex = li;
    const s = E.newLevel(run, genDef(li, seed * 31 + 5), seed * 97 + li);
    if (playLevel(s) !== 'exit') break;
    run.carry = E.carryOver(s); carried.push(run.carry.length);
  }
  if (li === LEVELS.length) wins++; else lostAt[li + 1] = (lostAt[li + 1] || 0) + 1;
}
console.log(`  average cards carried into the next level: ${(carried.reduce((a, b) => a + b, 0) / carried.length).toFixed(1)}`);
console.log(`  wins ${wins}/${N} · lost on level:`, JSON.stringify(lostAt));

console.log(`\n${passed} tests passed` + (process.exitCode ? ' — with failures' : ''));
