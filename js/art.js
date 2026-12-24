/* MushMash III — procedural art. Original mushroom characters, terrain and props drawn with
   canvas primitives, shared by the board renderer and the menu screens. No external assets. */
(function () {
  'use strict';
  const MM = window.MM = window.MM || {};

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = v => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
    return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
  }

  const INK = '#1d1512';

  function ellipse(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); }
  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  /** Draw a mushroom character centred on (cx, cy) inside a tile of size S.
      kind: 'player' | 'hunter' | 'archer' | 'guardian'. o: { squash, flash, alpha, facing, t } */
  function mushroom(c, cx, cy, S, color, kind, o) {
    o = o || {};
    const sq = o.squash || 0;           // -1..1, positive = squashed
    const lw = Math.max(1.5, S * 0.045);
    c.save();
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    // shadow
    c.fillStyle = 'rgba(10,8,4,.32)';
    ellipse(c, cx, cy + S * 0.34, S * 0.3, S * 0.08); c.fill();

    c.translate(cx, cy + S * 0.34);
    c.scale(1 + sq * 0.12, 1 - sq * 0.12);
    c.translate(0, -S * 0.34);
    c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round';

    // stem
    const stemW = kind === 'guardian' ? S * 0.38 : S * 0.32;
    const stemTop = -S * 0.04, stemH = S * 0.38;
    c.fillStyle = '#f2e6cf';
    rrect(c, -stemW / 2, stemTop, stemW, stemH, S * 0.1); c.fill(); c.stroke();
    c.fillStyle = 'rgba(120,90,60,.22)';
    rrect(c, stemW * 0.12, stemTop + lw, stemW * 0.34, stemH - lw * 2, S * 0.06); c.fill();

    // face
    const ey = stemTop + S * 0.13;
    c.fillStyle = INK;
    if (kind === 'guardian') {
      c.fillRect(-stemW * 0.36, ey - S * 0.03, stemW * 0.72, S * 0.06);
      c.fillStyle = '#ffdf6b';
      c.fillRect(-stemW * 0.24, ey - S * 0.012, S * 0.04, S * 0.024);
      c.fillRect(stemW * 0.24 - S * 0.04, ey - S * 0.012, S * 0.04, S * 0.024);
    } else {
      const ex = S * 0.065, er = S * 0.038;
      ellipse(c, -ex, ey, er * 0.8, er * 1.15); c.fill();
      ellipse(c, ex, ey, er * 0.8, er * 1.15); c.fill();
      c.fillStyle = '#fff';
      ellipse(c, -ex + er * 0.25, ey - er * 0.4, er * 0.3, er * 0.3); c.fill();
      ellipse(c, ex + er * 0.25, ey - er * 0.4, er * 0.3, er * 0.3); c.fill();
      if (kind === 'hunter') {
        c.strokeStyle = INK; c.lineWidth = lw * 0.9;
        c.beginPath(); c.moveTo(-ex - er * 1.3, ey - er * 2.1); c.lineTo(-ex + er * 0.9, ey - er * 1.2);
        c.moveTo(ex + er * 1.3, ey - er * 2.1); c.lineTo(ex - er * 0.9, ey - er * 1.2); c.stroke();
        c.fillStyle = '#fff';
        c.beginPath(); c.moveTo(-S * 0.04, ey + S * 0.07); c.lineTo(-S * 0.02, ey + S * 0.11); c.lineTo(0, ey + S * 0.07);
        c.lineTo(S * 0.02, ey + S * 0.11); c.lineTo(S * 0.04, ey + S * 0.07); c.closePath(); c.fill();
      } else if (kind === 'player') {
        c.fillStyle = 'rgba(240,110,110,.55)';
        ellipse(c, -ex * 1.9, ey + er * 1.4, er * 0.9, er * 0.5); c.fill();
        ellipse(c, ex * 1.9, ey + er * 1.4, er * 0.9, er * 0.5); c.fill();
        c.strokeStyle = INK; c.lineWidth = lw * 0.7;
        c.beginPath(); c.arc(0, ey + er * 1.1, er * 0.8, 0.2, Math.PI - 0.2); c.stroke();
      } else {
        c.strokeStyle = INK; c.lineWidth = lw * 0.8;
        c.beginPath(); c.moveTo(-ex - er * 1.2, ey - er * 1.5); c.lineTo(-ex + er * 0.8, ey - er * 1.9);
        c.moveTo(ex + er * 1.2, ey - er * 1.5); c.lineTo(ex - er * 0.8, ey - er * 1.9);
        c.moveTo(-S * 0.03, ey + S * 0.075); c.lineTo(S * 0.03, ey + S * 0.075); c.stroke();
      }
    }

    // cap
    const base = color, dark = shade(color, -0.3), light = shade(color, 0.35);
    c.lineWidth = lw;
    c.strokeStyle = INK;
    c.fillStyle = base;
    const capY = stemTop + S * 0.02;
    if (kind === 'archer') {
      c.beginPath();
      c.moveTo(-S * 0.38, capY);
      c.quadraticCurveTo(-S * 0.2, capY - S * 0.16, -S * 0.05, capY - S * 0.5);
      c.quadraticCurveTo(0, capY - S * 0.56, S * 0.05, capY - S * 0.5);
      c.quadraticCurveTo(S * 0.2, capY - S * 0.16, S * 0.38, capY);
      c.quadraticCurveTo(0, capY + S * 0.06, -S * 0.38, capY);
      c.fill(); c.stroke();
    } else if (kind === 'guardian') {
      c.beginPath();
      c.moveTo(-S * 0.44, capY);
      c.quadraticCurveTo(-S * 0.42, capY - S * 0.3, 0, capY - S * 0.32);
      c.quadraticCurveTo(S * 0.42, capY - S * 0.3, S * 0.44, capY);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#b9b4a6';
      rrect(c, -S * 0.46, capY - S * 0.05, S * 0.92, S * 0.08, S * 0.03); c.fill(); c.stroke();
      c.fillStyle = '#e8e3d4';
      for (const rx of [-0.3, -0.1, 0.1, 0.3]) { ellipse(c, S * rx, capY - S * 0.01, S * 0.018, S * 0.018); c.fill(); }
    } else {
      c.beginPath();
      c.moveTo(-S * 0.4, capY);
      c.bezierCurveTo(-S * 0.42, capY - S * 0.42, S * 0.42, capY - S * 0.42, S * 0.4, capY);
      c.quadraticCurveTo(0, capY + S * 0.07, -S * 0.4, capY);
      c.fill(); c.stroke();
      if (kind === 'hunter') {
        c.fillStyle = dark;
        for (const sx of [-1, 1]) {
          c.beginPath();
          c.moveTo(sx * S * 0.12, capY - S * 0.27);
          c.lineTo(sx * S * 0.3, capY - S * 0.47);
          c.lineTo(sx * S * 0.29, capY - S * 0.2);
          c.closePath(); c.fill(); c.stroke();
        }
      }
    }
    // cap rim shade + highlight
    c.save();
    c.globalAlpha *= 0.9;
    c.fillStyle = dark;
    c.beginPath(); c.ellipse(0, capY - S * 0.005, S * (kind === 'guardian' ? 0.0 : 0.3), S * 0.035, 0, 0, Math.PI); c.fill();
    c.fillStyle = light;
    ellipse(c, -S * 0.15, capY - S * (kind === 'archer' ? 0.25 : 0.2), S * 0.07, S * 0.035); c.fill();
    c.restore();
    // spots
    if (kind !== 'guardian') {
      c.fillStyle = '#fff8ec';
      const spots = kind === 'archer' ? [[-0.12, -0.12, 0.05], [0.1, -0.22, 0.045], [0.2, -0.07, 0.04]]
        : [[-0.22, -0.1, 0.05], [0.0, -0.22, 0.065], [0.22, -0.1, 0.05], [0.12, -0.03, 0.03]];
      for (const [sx, sy, r] of spots) { ellipse(c, S * sx, capY + S * sy, S * r, S * r * 0.85); c.fill(); }
    }

    // gear
    if (kind === 'archer') {
      const bx = -S * 0.2, by = stemTop + S * 0.17, br = S * 0.21;
      c.strokeStyle = INK; c.lineWidth = lw * 2.2;
      c.beginPath(); c.arc(bx, by, br, Math.PI - 1.15, Math.PI + 1.15); c.stroke();
      c.strokeStyle = '#a8703c'; c.lineWidth = lw * 1.1;
      c.beginPath(); c.arc(bx, by, br, Math.PI - 1.15, Math.PI + 1.15); c.stroke();
      c.strokeStyle = '#efe6d0'; c.lineWidth = Math.max(1, lw * 0.45);
      c.beginPath();
      c.moveTo(bx + Math.cos(Math.PI - 1.15) * br, by + Math.sin(Math.PI - 1.15) * br);
      c.lineTo(bx + Math.cos(Math.PI + 1.15) * br, by + Math.sin(Math.PI + 1.15) * br); c.stroke();
    }
    if (kind === 'guardian') {
      const sx = -S * 0.3, sy = stemTop + S * 0.2;
      c.fillStyle = '#8d939c'; c.strokeStyle = INK; c.lineWidth = lw;
      c.beginPath();
      c.moveTo(sx - S * 0.12, sy - S * 0.12); c.lineTo(sx + S * 0.12, sy - S * 0.12);
      c.lineTo(sx + S * 0.12, sy + S * 0.02); c.quadraticCurveTo(sx, sy + S * 0.16, sx - S * 0.12, sy + S * 0.02);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = color; ellipse(c, sx, sy - S * 0.03, S * 0.045, S * 0.045); c.fill();
    }

    if (o.flash) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(255,255,255,' + o.flash + ')';
      c.fillRect(-S, -S, S * 2, S * 2);
    }
    c.restore();
  }



  /* ---------------- the hero: Peep ---------------- */
  // Peep is drawn from assets/peep.svg (192.3 × 197.93). Until it loads, the old mushroom stands in.
  const peepImg = typeof Image !== 'undefined' ? new Image() : null;
  let peepReady = false;
  const peepWaiters = [];
  if (peepImg) {
    peepImg.onload = () => { peepReady = true; peepWaiters.splice(0).forEach(f => f()); };
    peepImg.src = 'assets/peep.svg';
  }
  const onPeep = f => { if (peepReady) f(); else peepWaiters.push(f); };
  function player(c, cx, cy, S, o) {
    o = o || {};
    if (!peepReady) return mushroom(c, cx, cy, S, '#e0413a', 'player', o);
    const sq = o.squash || 0, h = S * 0.98, w = h * 192.3 / 197.93, foot = cy + S * 0.4;
    c.save();
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    c.fillStyle = 'rgba(10,8,4,.32)'; ellipse(c, cx, foot - S * 0.02, S * 0.3, S * 0.08); c.fill();
    c.translate(cx, foot); c.scale(1 + sq * 0.12, 1 - sq * 0.12);
    c.drawImage(peepImg, -w / 2, -h, w, h);
    c.restore();
  }

  /* ---------------- pickups ---------------- */
  function starPath(c, x, y, r, inner) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * (inner || 0.45) : r;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  }
  /** Star shield pickup / badge. */
  function star(c, x, y, r, o) {
    o = o || {};
    c.save();
    if (o.glow !== false) {
      const g = c.createRadialGradient(x, y, r * 0.2, x, y, r * 1.7);
      g.addColorStop(0, 'rgba(255,236,140,.55)'); g.addColorStop(1, 'rgba(255,236,140,0)');
      c.fillStyle = g; c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
    }
    starPath(c, x, y, r, 0.48);
    const f = c.createLinearGradient(x, y - r, x, y + r);
    f.addColorStop(0, '#fff6b0'); f.addColorStop(0.5, '#ffd23f'); f.addColorStop(1, '#e89a12');
    c.fillStyle = f; c.fill();
    c.lineWidth = Math.max(1.5, r * 0.14); c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.7)'; ellipse(c, x - r * 0.18, y - r * 0.28, r * 0.16, r * 0.1); c.fill();
    c.restore();
  }
  function heart(c, x, y, r) {
    c.save();
    c.beginPath();
    c.moveTo(x, y + r * 0.85);
    c.bezierCurveTo(x - r * 1.3, y - r * 0.05, x - r * 0.75, y - r * 1.05, x, y - r * 0.4);
    c.bezierCurveTo(x + r * 0.75, y - r * 1.05, x + r * 1.3, y - r * 0.05, x, y + r * 0.85);
    c.fillStyle = '#ec4a3f'; c.fill();
    c.lineWidth = Math.max(1.5, r * 0.15); c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = 'rgba(255,200,190,.9)'; ellipse(c, x - r * 0.42, y - r * 0.38, r * 0.18, r * 0.12); c.fill();
    c.restore();
  }
  /** A gold letter card lying on the ground. */
  function goldCard(c, x, y, S, v) {
    const w = S * 0.46, h = S * 0.62;
    c.save();
    c.translate(x, y); c.rotate(-0.12);
    c.fillStyle = 'rgba(0,0,0,.3)'; rrect(c, -w / 2 + 2, -h / 2 + 3, w, h, S * 0.07); c.fill();
    const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#ffe08a'); g.addColorStop(1, '#e0a92c');
    c.fillStyle = g; rrect(c, -w / 2, -h / 2, w, h, S * 0.07); c.fill();
    c.lineWidth = Math.max(1.5, S * 0.035); c.strokeStyle = INK; c.stroke();
    c.fillStyle = '#3a2408'; c.font = `700 ${Math.round(h * 0.62)}px "Fredoka", system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(v, 0, h * 0.04);
    c.restore();
  }
  function item(c, it, x, y, S) {
    if (it.kind === 'heart') heart(c, x, y, S * 0.24);
    else if (it.kind === 'shield') star(c, x, y, S * 0.27);
    else goldCard(c, x, y, S, it.v);
  }

  /* ---------------- terrain ---------------- */

  // One palette per environment. The journey climbs from the dirt tunnels to the castle.
  const PALETTES = {
    burrows: { f1: '#6f4d30', f2: '#6a492d', speck: '#5a3c22', pebble: '#8d6c4b', top: '#3d2a1a', face: '#2a1c10', edge: '#53392a', tex: '#7d5a33', water: '#22404c', water2: '#3c6676', pillar: '#7a6656', dark: true },
    caves:   { f1: '#5b5248', f2: '#564e44', speck: '#4a423a', pebble: '#7a7064', top: '#3f3f46', face: '#28282e', edge: '#55555e', tex: '#2f2f36', water: '#173f57', water2: '#3a7497', pillar: '#6e6a66', glow: '#8ff0e0', dark: true },
    forest:  { f1: '#5f8a3a', f2: '#5a8437', speck: '#4b7230', pebble: '#7a9b4f', top: '#264d22', face: '#183316', edge: '#3a6c31', tex: '#3f7836', water: '#2f6e8f', water2: '#4f93b0', canopy: '#2e5b2c', canopy2: '#3f7836', trunk: '#5b3b22' },
    boredom: { f1: '#7b7873', f2: '#76736e', speck: '#5a5752', pebble: '#85827c', top: '#46443f', face: '#2e2c29', edge: '#5b5853', tex: '#3a3834', water: '#46505a', water2: '#68737d', trunk: '#4d4943' },
    hills:   { f1: '#d2aa45', f2: '#cba33f', speck: '#b58d2f', pebble: '#e6c46a', top: '#b5372c', face: '#7e2119', edge: '#d0574a', tex: '#8f2a21', water: '#3b7fa0', water2: '#6aa9c6', shrub: '#7f8b2e', shrub2: '#a3ad45', trunk: '#6b4a22' }
  };

  /* ---------------- hex geometry shared with the renderer ---------------- */
  const SQ3 = Math.sqrt(3);
  /** Flat-topped hex layout for a board of cols × rows with hex radius R. */
  function hexGeom(cols, rows, R) {
    const H = SQ3 * R;
    return {
      R, H, S: H * 0.98,
      width: R * (2 + 1.5 * (cols - 1)),
      height: H * (rows + 0.5),
      // continuous "unit" coordinates (in R) so tweens can interpolate straight lines
      unit: (x, y) => ({ ux: 1 + 1.5 * x, uy: SQ3 * (0.5 + y + (x & 1) / 2) }),
      center(x, y) { return { x: R * (1 + 1.5 * x), y: H * (0.5 + y + (x & 1) / 2) }; }
    };
  }
  function hexPath(c, cx, cy, r) {
    c.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; c.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    c.closePath();
  }

  /** Static board art: hex floor tiles, water, raised wall hexes and props. */
  function terrainCanvas(s, g, rnd) {
    const pal = PALETTES[s.env] || PALETTES.burrows;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(g.width); cv.height = Math.ceil(g.height);
    const c = cv.getContext('2d');
    const R = g.R, S = g.S, lw = Math.max(1.5, S * 0.045);
    const lift = R * 0.32;

    // floor and water
    for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
      const t = s.tiles[y][x], o = g.center(x, y);
      if (t === 'wall') continue;
      c.save();
      hexPath(c, o.x, o.y, R * 0.97); c.clip();
      if (t === 'water') {
        c.fillStyle = pal.water; c.fillRect(o.x - R, o.y - R, R * 2, R * 2);
        c.strokeStyle = pal.water2; c.lineWidth = Math.max(1, S * 0.035);
        for (let i = 0; i < 2; i++) {
          const wy = o.y - R * 0.25 + i * R * 0.5, wx = o.x - R * 0.45 + rnd() * R * 0.2;
          c.beginPath(); c.moveTo(wx, wy); c.quadraticCurveTo(wx + R * 0.2, wy - R * 0.1, wx + R * 0.4, wy);
          c.quadraticCurveTo(wx + R * 0.6, wy + R * 0.1, wx + R * 0.8, wy); c.stroke();
        }
      } else {
        c.fillStyle = (x + y) % 2 ? pal.f1 : pal.f2; c.fillRect(o.x - R, o.y - R, R * 2, R * 2);
        for (let i = 0; i < 5; i++) {
          const gx = o.x + (rnd() - 0.5) * R * 1.3, gy = o.y + (rnd() - 0.5) * R * 1.2;
          if (s.env === 'forest' || s.env === 'hills') {
            if (i > 2) continue;
            c.strokeStyle = pal.speck; c.lineWidth = Math.max(1, S * 0.03);
            c.beginPath(); c.moveTo(gx - S * 0.04, gy); c.lineTo(gx - S * 0.06, gy - S * 0.07);
            c.moveTo(gx, gy); c.lineTo(gx, gy - S * 0.09); c.moveTo(gx + S * 0.04, gy); c.lineTo(gx + S * 0.06, gy - S * 0.07); c.stroke();
          } else {
            c.fillStyle = i < 3 ? pal.speck : pal.pebble;
            ellipse(c, gx, gy, S * (i < 3 ? 0.02 : 0.035), S * (i < 3 ? 0.02 : 0.025)); c.fill();
          }
        }
        if (s.env === 'caves' && rnd() < 0.1) {
          const gx = o.x + (rnd() - 0.5) * R, gy = o.y + (rnd() - 0.3) * R * 0.8;
          c.fillStyle = 'rgba(143,240,224,.25)'; ellipse(c, gx, gy, S * 0.1, S * 0.1); c.fill();
          c.fillStyle = pal.glow; ellipse(c, gx, gy, S * 0.035, S * 0.025); c.fill();
        }
        if (s.env === 'hills' && rnd() < 0.15) { c.fillStyle = '#fff3c4'; ellipse(c, o.x + (rnd() - 0.5) * R, o.y + (rnd() - 0.5) * R, S * 0.025, S * 0.025); c.fill(); }
        // soft inner bevel so each hex reads as a tile
        c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = Math.max(1, R * 0.06);
        hexPath(c, o.x, o.y - R * 0.03, R * 0.92); c.stroke();
      }
      c.restore();
    }
    // start pad
    const so = g.center(s.start.x, s.start.y);
    c.strokeStyle = 'rgba(255,240,200,.45)'; c.lineWidth = Math.max(1, S * 0.04); c.setLineDash([S * 0.08, S * 0.06]);
    hexPath(c, so.x, so.y, R * 0.7); c.stroke(); c.setLineDash([]);

    // raised walls, drawn top to bottom so nearer walls overlap farther ones
    const walls = [];
    for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) if (s.tiles[y][x] === 'wall') walls.push({ x, y, o: g.center(x, y) });
    walls.sort((a, b) => a.o.y - b.o.y);
    for (const w of walls) {
      const o = w.o;
      c.fillStyle = pal.face; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = Math.max(1, R * 0.04);
      // side band: union of the lowered and raised hex
      c.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; c.lineTo(o.x + R * Math.cos(a), o.y + R * Math.sin(a) - (Math.sin(a) < 0 ? lift : 0)); }
      c.closePath(); c.fill(); c.stroke();
      c.save();
      hexPath(c, o.x, o.y - lift, R); c.fillStyle = pal.top; c.fill(); c.clip();
      wallTexture(c, s.env, pal, o.x, o.y - lift, R, S, rnd);
      c.restore();
      c.strokeStyle = pal.edge; c.lineWidth = Math.max(1, R * 0.06);
      hexPath(c, o.x, o.y - lift, R * 0.94); c.stroke();
    }
    // solid props
    for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
      if (s.tiles[y][x] === 'tree') { const o = g.center(x, y); prop(c, s.env, pal, o.x, o.y, S, lw, rnd); }
    }
    return cv;
  }

  function wallTexture(c, env, pal, cx, cy, R, S, rnd) {
    const lw = Math.max(1, S * 0.035);
    c.strokeStyle = pal.tex; c.lineWidth = lw;
    if (env === 'burrows') {
      for (let i = 0; i < 2; i++) {
        const y0 = cy + (rnd() - 0.5) * R;
        c.beginPath(); c.moveTo(cx - R, y0); c.bezierCurveTo(cx - R * 0.3, y0 - R * 0.3 * rnd(), cx + R * 0.3, y0 + R * 0.3, cx + R, y0 + (rnd() - 0.5) * R * 0.4); c.stroke();
      }
      c.fillStyle = '#5a4330';
      for (let i = 0; i < 3; i++) { ellipse(c, cx + (rnd() - 0.5) * R * 1.4, cy + (rnd() - 0.5) * R * 1.2, S * 0.05, S * 0.035); c.fill(); }
    } else if (env === 'caves' || env === 'boredom') {
      const x0 = cx + (rnd() - 0.6) * R * 0.6, y0 = cy - R * 0.5;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + R * 0.25, y0 + R * 0.4); c.lineTo(x0 + R * 0.1, y0 + R * 0.8); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.07)'; ellipse(c, cx + R * 0.3, cy - R * 0.35, R * 0.35, R * 0.18); c.fill();
    } else if (env === 'forest') {
      for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? pal.tex : '#1f4220'; ellipse(c, cx + (rnd() - 0.5) * R * 1.5, cy + (rnd() - 0.5) * R * 1.3, R * 0.32, R * 0.24); c.fill(); }
      if (rnd() < 0.35) { c.fillStyle = '#c94a5a'; ellipse(c, cx + (rnd() - 0.5) * R, cy + (rnd() - 0.5) * R, S * 0.035, S * 0.035); c.fill(); }
    } else if (env === 'hills') {
      const rh = R * 0.45;
      for (let r = -2; r <= 2; r++) { c.beginPath(); c.moveTo(cx - R, cy + r * rh); c.lineTo(cx + R, cy + r * rh); c.stroke(); }
      for (let r = -2; r < 2; r++) { const off = (r & 1) ? R * 0.5 : 0; for (const k of [-0.5, 0.5]) { c.beginPath(); c.moveTo(cx + off + k * R, cy + r * rh); c.lineTo(cx + off + k * R, cy + (r + 1) * rh); c.stroke(); } }
    }
  }

  /* ---------------- creatures (enemies) ---------------- */
  /** Little underground monsters. kind: 'hunter' (spider) | 'archer' (snake) | 'guardian' (beetle). */
  function creature(c, cx, cy, S, kind, o) {
    o = o || {};
    const sq = o.squash || 0, lw = Math.max(1.5, S * 0.045);
    c.save();
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    c.fillStyle = 'rgba(10,8,4,.32)'; ellipse(c, cx, cy + S * 0.34, S * 0.32, S * 0.08); c.fill();
    c.translate(cx, cy + S * 0.34); c.scale(1 + sq * 0.12, 1 - sq * 0.12); c.translate(0, -S * 0.34);
    c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round';
    const eyes = (ex, ey, er, angry) => {
      for (const sx of [-1, 1]) {
        c.fillStyle = '#fff'; ellipse(c, sx * ex, ey, er, er * 1.1); c.fill(); c.lineWidth = lw * 0.7; c.stroke();
        c.fillStyle = INK; ellipse(c, sx * ex + sx * er * 0.15, ey + er * 0.2, er * 0.5, er * 0.6); c.fill();
        c.fillStyle = '#fff'; ellipse(c, sx * ex + sx * er * 0.05, ey - er * 0.1, er * 0.18, er * 0.18); c.fill();
      }
      if (angry) {
        c.lineWidth = lw; c.beginPath();
        c.moveTo(-ex - er * 1.1, ey - er * 1.5); c.lineTo(-ex + er * 0.9, ey - er * 0.9);
        c.moveTo(ex + er * 1.1, ey - er * 1.5); c.lineTo(ex - er * 0.9, ey - er * 0.9); c.stroke();
      }
    };
    if (kind === 'hunter') { // spider
      c.lineWidth = lw * 1.6;
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
        const by = S * (0.0 + i * 0.07), kx = sx * S * (0.36 + (i === 1 || i === 2 ? 0.06 : 0)), ky = by - S * (0.14 - i * 0.02);
        c.beginPath(); c.moveTo(sx * S * 0.16, by); c.lineTo(kx, ky); c.lineTo(sx * S * (0.42 - i * 0.02), by + S * (0.2 + i * 0.03)); c.stroke();
      }
      c.lineWidth = lw;
      c.fillStyle = '#7a4fa0'; ellipse(c, 0, S * 0.08, S * 0.27, S * 0.24); c.fill(); c.stroke();
      c.fillStyle = '#a27cc6'; ellipse(c, -S * 0.08, -S * 0.02, S * 0.09, S * 0.05); c.fill();
      c.fillStyle = '#ffd34d'; for (const k of [-0.12, -0.04, 0.04, 0.12]) { ellipse(c, S * k, -S * 0.07, S * 0.022, S * 0.022); c.fill(); }
      eyes(S * 0.09, S * 0.05, S * 0.065, true);
      c.fillStyle = '#f3ead8'; c.lineWidth = lw * 0.7;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * S * 0.05, S * 0.17); c.lineTo(sx * S * 0.03, S * 0.26); c.lineTo(sx * S * 0.0, S * 0.17); c.closePath(); c.fill(); c.stroke(); }
    } else if (kind === 'archer') { // snake
      const g1 = '#5ea64a', g2 = '#3d7a33', belly = '#e8dca0';
      c.fillStyle = g1;
      ellipse(c, 0, S * 0.26, S * 0.32, S * 0.1); c.fill(); c.stroke();
      ellipse(c, S * 0.02, S * 0.13, S * 0.24, S * 0.09); c.fill(); c.stroke();
      c.fillStyle = g2; for (const k of [-0.18, 0, 0.18]) { ellipse(c, S * k, S * 0.26, S * 0.04, S * 0.06); c.fill(); }
      // neck and head
      c.fillStyle = g1;
      c.beginPath(); c.moveTo(-S * 0.08, S * 0.12); c.quadraticCurveTo(-S * 0.12, -S * 0.02, -S * 0.02, -S * 0.1); c.lineTo(S * 0.08, -S * 0.06); c.quadraticCurveTo(S * 0.02, S * 0.02, S * 0.08, S * 0.12); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = belly; c.beginPath(); c.moveTo(-S * 0.03, S * 0.1); c.quadraticCurveTo(-S * 0.05, S * 0.02, 0, -S * 0.05); c.lineTo(S * 0.03, -S * 0.04); c.quadraticCurveTo(0, S * 0.03, S * 0.03, S * 0.1); c.fill();
      c.fillStyle = g1; ellipse(c, 0, -S * 0.17, S * 0.2, S * 0.14); c.fill(); c.stroke();
      c.fillStyle = g2; ellipse(c, 0, -S * 0.27, S * 0.08, S * 0.03); c.fill();
      eyes(S * 0.08, -S * 0.19, S * 0.06, true);
      c.strokeStyle = '#d8402f'; c.lineWidth = lw * 0.8;
      c.beginPath(); c.moveTo(0, -S * 0.07); c.lineTo(0, -S * 0.0); c.lineTo(-S * 0.025, S * 0.03); c.moveTo(0, -S * 0.0); c.lineTo(S * 0.025, S * 0.03); c.stroke();
    } else { // beetle
      c.lineWidth = lw * 1.4;
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
        c.beginPath(); c.moveTo(sx * S * 0.2, S * (0.06 + i * 0.09)); c.lineTo(sx * S * 0.38, S * (0.04 + i * 0.12)); c.lineTo(sx * S * 0.4, S * (0.16 + i * 0.1)); c.stroke();
      }
      c.lineWidth = lw;
      c.fillStyle = '#2f5d86'; ellipse(c, 0, S * 0.1, S * 0.34, S * 0.25); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, -S * 0.12); c.lineTo(0, S * 0.35); c.stroke();
      c.fillStyle = 'rgba(190,230,255,.45)'; ellipse(c, -S * 0.14, S * 0.02, S * 0.08, S * 0.12); c.fill(); ellipse(c, S * 0.17, S * 0.05, S * 0.04, S * 0.07); c.fill();
      c.fillStyle = '#c9902f'; ellipse(c, 0, -S * 0.15, S * 0.17, S * 0.1); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-S * 0.04, -S * 0.22); c.quadraticCurveTo(0, -S * 0.42, S * 0.07, -S * 0.36); c.quadraticCurveTo(S * 0.02, -S * 0.3, S * 0.04, -S * 0.22); c.closePath(); c.fill(); c.stroke();
      eyes(S * 0.085, -S * 0.15, S * 0.045, true);
    }
    if (o.flash) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(255,255,255,' + o.flash + ')'; c.fillRect(-S, -S, S * 2, S * 2); }
    c.restore();
  }

  function prop(c, env, pal, cx, cy, S, lw, rnd) {
    c.lineWidth = lw; c.strokeStyle = INK;
    c.fillStyle = 'rgba(0,0,0,.25)'; ellipse(c, cx + S * 0.05, cy + S * 0.3, S * 0.34, S * 0.1); c.fill();
    if (env === 'burrows' || env === 'caves') { // stalagmite / earth pillar
      c.fillStyle = pal.pillar;
      c.beginPath(); c.moveTo(cx - S * 0.28, cy + S * 0.32); c.lineTo(cx - S * 0.08, cy - S * 0.38); c.lineTo(cx + S * 0.04, cy - S * 0.1);
      c.lineTo(cx + S * 0.14, cy - S * 0.24); c.lineTo(cx + S * 0.28, cy + S * 0.32); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.15)'; c.beginPath(); c.moveTo(cx - S * 0.18, cy + S * 0.25); c.lineTo(cx - S * 0.08, cy - S * 0.25); c.lineTo(cx - S * 0.05, cy + S * 0.25); c.fill();
    } else if (env === 'boredom') { // dead tree
      c.strokeStyle = INK; c.lineWidth = lw * 2.4; const tr = () => { c.beginPath(); c.moveTo(cx, cy + S * 0.32); c.lineTo(cx, cy - S * 0.1); c.lineTo(cx - S * 0.22, cy - S * 0.32); c.moveTo(cx, cy - S * 0.02); c.lineTo(cx + S * 0.24, cy - S * 0.28); c.moveTo(cx + S * 0.12, cy - S * 0.14); c.lineTo(cx + S * 0.1, cy - S * 0.36); c.stroke(); };
      tr(); c.strokeStyle = pal.trunk; c.lineWidth = lw * 1.2; tr();
    } else if (env === 'hills') { // golden shrub
      c.fillStyle = pal.shrub;
      c.beginPath(); c.arc(cx - S * 0.15, cy + S * 0.05, S * 0.2, 0, Math.PI * 2); c.arc(cx + S * 0.15, cy + S * 0.05, S * 0.2, 0, Math.PI * 2); c.arc(cx, cy - S * 0.12, S * 0.22, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(cx - S * 0.15, cy + S * 0.05, S * 0.2, 0.6, 3.5); c.stroke(); c.beginPath(); c.arc(cx + S * 0.15, cy + S * 0.05, S * 0.2, -0.4, 2.6); c.stroke(); c.beginPath(); c.arc(cx, cy - S * 0.12, S * 0.22, 3.0, 6.4); c.stroke();
      c.fillStyle = pal.shrub2; ellipse(c, cx - S * 0.06, cy - S * 0.17, S * 0.08, S * 0.05); c.fill();
    } else { // forest tree
      c.fillStyle = pal.trunk;
      rrect(c, cx - S * 0.08, cy + S * 0.02, S * 0.16, S * 0.3, S * 0.04); c.fill(); c.stroke();
      c.fillStyle = pal.canopy;
      c.beginPath();
      c.arc(cx - S * 0.17, cy - S * 0.02, S * 0.2, 0, Math.PI * 2);
      c.arc(cx + S * 0.17, cy - S * 0.02, S * 0.2, 0, Math.PI * 2);
      c.arc(cx, cy - S * 0.2, S * 0.24, 0, Math.PI * 2);
      c.fill();
      c.beginPath(); c.arc(cx - S * 0.17, cy - S * 0.02, S * 0.2, 0.5, 3.4); c.stroke();
      c.beginPath(); c.arc(cx + S * 0.17, cy - S * 0.02, S * 0.2, -0.3, 2.6); c.stroke();
      c.beginPath(); c.arc(cx, cy - S * 0.2, S * 0.24, 3.0, 6.4); c.stroke();
      c.fillStyle = pal.canopy2;
      ellipse(c, cx - S * 0.07, cy - S * 0.24, S * 0.09, S * 0.06); c.fill();
    }
  }

  /** The exit. style: 'shaft' (light from above, with a ladder), 'arch' (stone gateway)
      or 'door' (the castle door and the golden key). t is time in seconds. */
  function exitGate(c, cx, cy, S, t, style) {
    const lw = Math.max(1.5, S * 0.045);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    const g = c.createRadialGradient(cx, cy, S * 0.05, cx, cy, S * 0.75);
    g.addColorStop(0, 'rgba(255,230,140,' + (0.6 + pulse * 0.25) + ')');
    g.addColorStop(1, 'rgba(255,230,140,0)');
    c.fillStyle = g; c.fillRect(cx - S, cy - S, S * 2, S * 2);
    c.lineWidth = lw; c.strokeStyle = INK;
    if (style === 'shaft') {
      c.fillStyle = 'rgba(255,245,200,.35)';
      c.beginPath(); c.moveTo(cx - S * 0.2, cy - S * 0.5); c.lineTo(cx + S * 0.2, cy - S * 0.5); c.lineTo(cx + S * 0.42, cy + S * 0.4); c.lineTo(cx - S * 0.42, cy + S * 0.4); c.fill();
      c.fillStyle = '#fff1b8'; ellipse(c, cx, cy + S * 0.28, S * 0.36, S * 0.12); c.fill();
      c.strokeStyle = INK; c.lineWidth = lw * 2;
      const lad = () => { c.beginPath(); c.moveTo(cx - S * 0.14, cy + S * 0.3); c.lineTo(cx - S * 0.1, cy - S * 0.5); c.moveTo(cx + S * 0.14, cy + S * 0.3); c.lineTo(cx + S * 0.1, cy - S * 0.5);
        for (let i = 0; i < 4; i++) { const yy = cy + S * 0.18 - i * S * 0.2; c.moveTo(cx - S * 0.13 + i * 0.01 * S, yy); c.lineTo(cx + S * 0.13 - i * 0.01 * S, yy); } c.stroke(); };
      lad(); c.strokeStyle = '#a0703e'; c.lineWidth = lw; lad();
    } else if (style === 'door') {
      c.fillStyle = '#7d211b';
      c.beginPath(); c.moveTo(cx - S * 0.36, cy + S * 0.4); c.lineTo(cx - S * 0.36, cy - S * 0.08); c.arc(cx, cy - S * 0.08, S * 0.36, Math.PI, 0); c.lineTo(cx + S * 0.36, cy + S * 0.4); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#8a5a2b';
      c.beginPath(); c.moveTo(cx - S * 0.25, cy + S * 0.4); c.lineTo(cx - S * 0.25, cy - S * 0.06); c.arc(cx, cy - S * 0.06, S * 0.25, Math.PI, 0); c.lineTo(cx + S * 0.25, cy + S * 0.4); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(cx, cy - S * 0.3); c.lineTo(cx, cy + S * 0.4); c.stroke();
      // the golden key
      const ky = cy + S * 0.1 - Math.sin(t * 2) * S * 0.04;
      c.save(); c.translate(cx + S * 0.02, ky); c.rotate(-0.5); c.shadowColor = '#ffe27a'; c.shadowBlur = S * 0.25;
      c.fillStyle = '#f2c14e'; c.lineWidth = lw * 0.8;
      ellipse(c, -S * 0.12, 0, S * 0.09, S * 0.09); c.fill(); c.stroke();
      c.fillRect(-S * 0.04, -S * 0.025, S * 0.24, S * 0.05); c.strokeRect(-S * 0.04, -S * 0.025, S * 0.24, S * 0.05);
      c.fillRect(S * 0.12, 0, S * 0.04, S * 0.07); c.fillStyle = '#1d2a1f'; ellipse(c, -S * 0.12, 0, S * 0.035, S * 0.035); c.fill();
      c.restore();
    } else {
      c.fillStyle = '#b9ae92';
      c.beginPath(); c.moveTo(cx - S * 0.38, cy + S * 0.38); c.lineTo(cx - S * 0.38, cy - S * 0.05); c.arc(cx, cy - S * 0.05, S * 0.38, Math.PI, 0); c.lineTo(cx + S * 0.38, cy + S * 0.38); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff1b8';
      c.beginPath(); c.moveTo(cx - S * 0.22, cy + S * 0.38); c.lineTo(cx - S * 0.22, cy - S * 0.03); c.arc(cx, cy - S * 0.03, S * 0.22, Math.PI, 0); c.lineTo(cx + S * 0.22, cy + S * 0.38); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#6e9b3e';
      ellipse(c, cx - S * 0.3, cy - S * 0.28, S * 0.09, S * 0.05); c.fill();
      ellipse(c, cx + S * 0.25, cy - S * 0.36, S * 0.07, S * 0.04); c.fill();
    }
    for (let i = 0; i < 4; i++) {
      const ph = (t * 0.45 + i / 4) % 1;
      c.fillStyle = 'rgba(255,240,170,' + (1 - ph) + ')';
      ellipse(c, cx + Math.sin(i * 2.1 + t) * S * 0.12, cy + S * 0.3 - ph * S * 0.7, S * 0.03, S * 0.03); c.fill();
    }
  }

  const exitStyle = s => (s.castle ? 'door' : (PALETTES[s.env] && PALETTES[s.env].dark ? 'shaft' : 'arch'));

  MM.Art = { mushroom, player, onPeep, creature, star, heart, goldCard, item, hexGeom, hexPath, terrainCanvas, exitGate, exitStyle, shade, ellipse, rrect, PALETTES, INK };
})();
