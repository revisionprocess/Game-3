/* MushMash III — random level generator.
   Every level of a run is generated from the run's seed, so restarting a level rebuilds the
   same map. Each level keeps its place in the journey (area, name, castle at the end) from
   js/levels.js; only the map is new. The recipe per level sets the monsters and the terrain.

   Steps: carve a winding main route from the start (bottom) to the exit (top), add side
   branches and pockets, open some walls up, add water or trees for the area, fill unreachable
   pockets, then place monsters away from the start. A map is kept only if the engine's
   validator accepts it (reachable exit, no pockets, a fair start); otherwise try again. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.MM = root.MM || {}; root.MM.LevelGen = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 9, ROWS = 11;
  // Monsters per level (h spider, a snake, g beetle) and terrain style per area.
  const RECIPES = [
    { h: 1, a: 0, g: 0 },
    { h: 1, a: 0, g: 1 },
    { h: 1, a: 1, g: 0 },
    { h: 1, a: 2, g: 0 },
    { h: 2, a: 1, g: 1 },
    { h: 3, a: 3, g: 0 },
    { h: 2, a: 2, g: 1 },
    { h: 3, a: 2, g: 1 },
    { h: 4, a: 2, g: 1 },
    { h: 4, a: 3, g: 1 }
  ];
  const STYLE = {
    burrows: { wall: '#', open: 0.07, rooms: 3, branches: 3, water: 0, trees: 0 },
    caves:   { wall: '#', open: 0.08, rooms: 3, branches: 3, water: 0.12, trees: 0 },
    forest:  { wall: 'T', open: 0.14, rooms: 4, branches: 4, water: 0, trees: 0 },
    boredom: { wall: '#', open: 0.08, rooms: 3, branches: 3, water: 0, trees: 0.04 },
    hills:   { wall: '#', open: 0.12, rooms: 4, branches: 4, water: 0, trees: 0.08 }
  };

  // Odd-q hex neighbours (flat-topped, odd columns sit lower).
  function neighbours(x, y) {
    const odd = x & 1;
    const d = odd
      ? [[0, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]
      : [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 0], [-1, -1]];
    return d.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter(p => p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < ROWS);
  }

  function generate(E, base, levelIndex, seed) {
    const rnd = E.mulberry32((seed ^ (levelIndex * 0x9E3779B1)) >>> 0);
    const recipe = RECIPES[Math.min(levelIndex, RECIPES.length - 1)];
    const st = STYLE[base.env] || STYLE.burrows;
    for (let attempt = 0; attempt < 200; attempt++) {
      const map = build(rnd, recipe, st);
      if (!map) continue;
      const def = Object.assign({}, base, { map, generated: true });
      if (E.validateLevel(def).length === 0) return def;
    }
    return base; // fall back to the hand-made map (never seen in testing)
  }

  function build(rnd, recipe, st) {
    const g = [];
    for (let y = 0; y < ROWS; y++) g.push(new Array(COLS).fill('#'));
    const floor = (x, y) => g[y][x] === '.';
    const start = { x: 4, y: ROWS - 1 };
    const exit = { x: 1 + Math.floor(rnd() * (COLS - 2)), y: 0 };

    // 1. winding main route: a walk that drifts upward toward the exit
    let c = { x: start.x, y: start.y }, main = [c];
    g[c.y][c.x] = '.';
    for (let guard = 0; guard < 400 && !(c.x === exit.x && c.y === exit.y); guard++) {
      const opts = neighbours(c.x, c.y).filter(p => p.y > 0 || p.x === exit.x);
      const score = p => (p.y < c.y ? 2.2 : p.y === c.y ? 1 : 0.25) * (Math.abs(p.x - exit.x) < Math.abs(c.x - exit.x) ? 1.6 : 1) * (p.x === 0 || p.x === COLS - 1 ? 0.4 : 1);
      const tot = opts.reduce((a, p) => a + score(p), 0);
      let r = rnd() * tot, next = opts[0];
      for (const p of opts) { r -= score(p); if (r <= 0) { next = p; break; } }
      c = next; g[c.y][c.x] = '.'; main.push(c);
    }
    if (!(c.x === exit.x && c.y === exit.y)) return null;

    // 2. rooms spread across the board, each joined to the network by a wandering tunnel
    const nRooms = st.rooms + Math.floor(rnd() * 2);
    for (let r = 0; r < nRooms; r++) {
      const side = r % 2 ? [0, 3] : [5, 8];
      const cx = side[0] + Math.floor(rnd() * (side[1] - side[0] + 1));
      const cy = 1 + Math.floor(((r + rnd()) / nRooms) * (ROWS - 3));
      g[cy][cx] = '.';
      for (const p of neighbours(cx, cy)) if (p.y > 0 && rnd() < 0.75) g[p.y][p.x] = '.';
      // tunnel toward the nearest floor of the main route
      let p = { x: cx, y: cy };
      const target = main.reduce((best, m) => (Math.abs(m.x - cx) + Math.abs(m.y - cy) < Math.abs(best.x - cx) + Math.abs(best.y - cy) ? m : best), main[0]);
      for (let i = 0; i < 30 && !(p.x === target.x && p.y === target.y); i++) {
        const opts = neighbours(p.x, p.y).filter(q => q.y > 0);
        opts.sort((u, v) => (Math.abs(u.x - target.x) + Math.abs(u.y - target.y)) - (Math.abs(v.x - target.x) + Math.abs(v.y - target.y)));
        p = rnd() < 0.75 ? opts[0] : opts[Math.floor(rnd() * opts.length)];
        g[p.y][p.x] = '.';
      }
    }
    // 3. short dead-end branches, then open up walls that touch lots of floor
    for (let b = 0; b < st.branches; b++) {
      let p = main[1 + Math.floor(rnd() * (main.length - 2))];
      for (let i = 0, len = 2 + Math.floor(rnd() * 4); i < len; i++) {
        const opts = neighbours(p.x, p.y).filter(q => q.y > 0 && q.y < ROWS - 1);
        p = opts[Math.floor(rnd() * opts.length)];
        g[p.y][p.x] = '.';
      }
    }
    for (let y = 1; y < ROWS - 1; y++) for (let x = 0; x < COLS; x++) {
      if (floor(x, y)) continue;
      const n = neighbours(x, y).filter(p => floor(p.x, p.y)).length;
      if (n >= 3 && rnd() < st.open * (n - 1)) g[y][x] = '.';
    }
    // the start sits in a small clearing
    for (const p of neighbours(start.x, start.y)) if (rnd() < 0.7) g[p.y][p.x] = '.';
    g[start.y][start.x] = 'S';
    g[exit.y][exit.x] = 'E';

    // 4. area features: water pools (caves) and lone trees/pillars (boredom, hills)
    const onMain = new Set(main.map(p => p.x + ',' + p.y));
    for (let y = 1; y < ROWS - 1; y++) for (let x = 0; x < COLS; x++) {
      if (!floor(x, y) || onMain.has(x + ',' + y)) continue;
      if (st.water && rnd() < st.water) g[y][x] = '~';
      else if (st.trees && rnd() < st.trees) g[y][x] = 'T';
    }
    if (st.wall !== '#') for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g[y][x] === '#') g[y][x] = st.wall;

    // 5. fill anything the start cannot reach
    const seen = new Set([start.x + ',' + start.y]), q = [start];
    for (let h = 0; h < q.length; h++) for (const p of neighbours(q[h].x, q[h].y)) {
      const k = p.x + ',' + p.y, t = g[p.y][p.x];
      if (seen.has(k) || !(t === '.' || t === 'E')) continue;
      seen.add(k); q.push(p);
    }
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g[y][x] === '.' && !seen.has(x + ',' + y)) g[y][x] = st.wall;

    // 6. monsters: far enough from the start, spread out; beetles guard the way out,
    //    snakes prefer the upper half, spiders anywhere in between
    const dist = new Map([[start.x + ',' + start.y, 0]]), q2 = [start];
    for (let h = 0; h < q2.length; h++) for (const p of neighbours(q2[h].x, q2[h].y)) {
      const k = p.x + ',' + p.y, t = g[p.y][p.x];
      if (dist.has(k) || !(t === '.' || t === 'E')) continue;
      dist.set(k, dist.get(q2[h].x + ',' + q2[h].y) + 1); q2.push(p);
    }
    const free = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g[y][x] === '.' && dist.get(x + ',' + y) >= 4) free.push({ x, y, d: dist.get(x + ',' + y) });
    const placed = [];
    const far = p => placed.every(o => Math.abs(o.x - p.x) + Math.abs(o.y - p.y) >= 2);
    const place = (ch, weight) => {
      const c2 = free.filter(p => far(p) && g[p.y][p.x] === '.').map(p => ({ p, w: weight(p) })).filter(o => o.w > 0);
      const tot = c2.reduce((a, o) => a + o.w, 0);
      if (!tot) return false;
      let r = rnd() * tot;
      for (const o of c2) { r -= o.w; if (r <= 0) { g[o.p.y][o.p.x] = ch; placed.push(o.p); return true; } }
      return false;
    };
    const maxD = Math.max(...free.map(p => p.d), 1);
    for (let i = 0; i < recipe.g; i++) if (!place('g', p => (p.y <= 3 ? 3 : 0.3) * (onMain.has(p.x + ',' + p.y) ? 2 : 1))) return null;
    for (let i = 0; i < recipe.a; i++) if (!place('a', p => (p.y <= 5 ? 2 : 0.6) * (p.d >= 6 ? 1 : 0.3))) return null;
    for (let i = 0; i < recipe.h; i++) if (!place('h', p => 0.5 + p.d / maxD)) return null;
    return g.map(r => r.join(''));
  }

  return { generate, RECIPES, STYLE };
});
