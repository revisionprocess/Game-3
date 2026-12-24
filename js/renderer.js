/* MushMash III — hex board renderer and event animator.
   Reads engine state, never changes it. Holds its own "view" copy of entity positions (in
   continuous hex-unit coordinates) so committed turns can be replayed as animations. */
(function () {
  'use strict';
  const MM = window.MM = window.MM || {};
  const A = MM.Art, { ellipse, hexPath, INK } = A;
  const FONT = '"Fredoka", system-ui, sans-serif';

  function Renderer(canvas, cfg) {
    const c = canvas.getContext('2d');
    let g = null, dpr = 1, s = null, terrain = null, terrainKey = '';
    let view = {}, fx = [], anims = [], shake = 0, speed = 1;
    let overlay = { danger: true, threat: null, focus: null, preview: null, dev: null, reach: null, cursor: null };
    let items = [];
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now = () => performance.now();
    const R = () => g.R;
    // pixel position of a view entity / of a tile
    const px = v => ({ x: v.ux * g.R, y: v.uy * g.R });
    const tc = (x, y) => g.center(x, y);

    function fit() {
      if (!s) return;
      const wrap = canvas.parentElement, w = wrap.clientWidth, h = wrap.clientHeight;
      const Rfit = Math.max(8, Math.floor(Math.min(w / (2 + 1.5 * (s.cols - 1)), h / (Math.sqrt(3) * (s.rows + 0.5)))));
      g = A.hexGeom(s.cols, s.rows, Rfit);
      dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.style.width = Math.round(g.width) + 'px';
      canvas.style.height = Math.round(g.height) + 'px';
      canvas.width = Math.round(g.width * dpr);
      canvas.height = Math.round(g.height * dpr);
      const key = s.name + '|' + Rfit + '|' + dpr;
      if (key !== terrainKey) {
        terrain = A.terrainCanvas(s, A.hexGeom(s.cols, s.rows, Rfit * dpr), MM.Engine.create(cfg).mulberry32(s.name.length * 977 + s.cols));
        terrainKey = key;
      }
    }
    new ResizeObserver(fit).observe(canvas.parentElement);

    function setLevel(state) { s = state; terrainKey = ''; fx = []; anims = []; stripe = null; fit(); syncView(); }
    function unitOf(x, y) { return A.hexGeom(1, 1, 1).unit(x, y); }
    function syncView() {
      const mk = (x, y, hp, dead) => Object.assign(unitOf(x, y), { hp, ox: 0, oy: 0, lift: 0, scale: 1, alpha: dead ? 0 : 1, flash: 0, squash: 0, dead: !!dead });
      view = { P: Object.assign(mk(s.player.x, s.player.y, s.player.hp), { shield: s.player.shield || 0 }) };
      items = s.items.map(i => Object.assign({ pop: 1, alpha: 1 }, i));
      for (const e of s.enemies) view[e.id] = mk(e.x, e.y, e.hp, e.dead);
    }

    /* ---------------- animation primitives ---------------- */
    function tween(dur, step) {
      dur = reduce ? Math.min(dur, 60) : dur * speed;
      return new Promise(res => {
        const a = { start: now(), dur: Math.max(1, dur), step, res, done: false };
        anims.push(a);
        setTimeout(() => finish(a), a.dur + 600); // keeps going if rAF pauses in a background tab
      });
    }
    function finish(a) { if (a.done) return; a.done = true; a.step(1); a.res(); }
    const wait = ms => tween(ms, () => {});
    function addFx(dur, draw) { fx.push({ start: now(), dur: reduce ? Math.min(dur, 200) : dur * speed, draw }); }
    function floatText(at, text, color) {
      addFx(800, t => {
        const S = g.S;
        c.save();
        c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        c.font = `700 ${Math.round(S * 0.44)}px ${FONT}`;
        c.textAlign = 'center'; c.lineWidth = Math.max(2, S * 0.09); c.strokeStyle = INK; c.lineJoin = 'round';
        const y = at.y - S * 0.2 - t * S * 0.6;
        c.strokeText(text, at.x, y); c.fillStyle = color; c.fillText(text, at.x, y);
        c.restore();
      });
    }
    function burst(at, color, n, spread) {
      const parts = [];
      for (let i = 0; i < n; i++) parts.push({ a: Math.random() * Math.PI * 2, v: (0.4 + Math.random() * 0.8) * (spread || 1), r: 0.03 + Math.random() * 0.05 });
      addFx(600, t => {
        const S = g.S;
        c.save();
        for (const p of parts) {
          c.globalAlpha = 1 - t; c.fillStyle = color;
          ellipse(c, at.x + Math.cos(p.a) * p.v * t * S, at.y + (Math.sin(p.a) * p.v * t - t * t * 0.3) * S, p.r * S, p.r * S); c.fill();
        }
        c.restore();
      });
    }
    async function walk(v, path, stepMs, onStep) {
      for (const p of path) {
        const u0 = { ux: v.ux, uy: v.uy }, u1 = unitOf(p.x, p.y);
        await tween(stepMs, t => { v.ux = u0.ux + (u1.ux - u0.ux) * t; v.uy = u0.uy + (u1.uy - u0.uy) * t; v.lift = Math.sin(t * Math.PI) * 0.08; });
        if (onStep) onStep(p);
      }
      v.lift = 0;
    }
    async function lunge(v, to, amount) {
      const u1 = unitOf(to.x, to.y), dx = u1.ux - v.ux, dy = u1.uy - v.uy, d = Math.hypot(dx, dy) || 1;
      const ox = dx / d * amount * Math.sqrt(3), oy = dy / d * amount * Math.sqrt(3);
      await tween(90, t => { v.ox = ox * t; v.oy = oy * t; });
      await tween(110, t => { v.ox = ox * (1 - t); v.oy = oy * (1 - t); });
    }
    const flash = v => tween(260, t => { v.flash = 0.85 * (1 - t); });
    async function spit(from, to) {
      const a = unitOf(from.x, from.y), b = unitOf(to.x, to.y), pos = { ux: a.ux, uy: a.uy, on: true };
      const f = { start: now(), dur: 1e9, draw: () => {
        if (!pos.on) return;
        const p = px(pos), S = g.S;
        c.fillStyle = '#9be35a'; c.strokeStyle = INK; c.lineWidth = Math.max(1.5, S * 0.04);
        ellipse(c, p.x, p.y, S * 0.1, S * 0.1); c.fill(); c.stroke();
        c.fillStyle = 'rgba(155,227,90,.4)'; ellipse(c, p.x - (b.ux - a.ux) * 2, p.y - (b.uy - a.uy) * 2, S * 0.06, S * 0.06); c.fill();
      } };
      fx.push(f);
      const n = MM.Engine.hexDist(from, to);
      await tween(Math.max(1, n) * cfg.anim.projectileStep + 60, t => { pos.ux = a.ux + (b.ux - a.ux) * t; pos.uy = a.uy + (b.uy - a.uy) * t; });
      pos.on = false; f.dur = 0;
    }

    const sfx = n => MM.Sound && MM.Sound.play(n);
    /** Peep's sword: a short blade sweeping an arc toward the target, with a white trail. */
    function swordSwipe(to) {
      const P = view.P, tgt = tc(to.x, to.y);
      addFx(240, t => {
        const S = g.S, p = px(P), x = p.x + P.ox * R(), y = p.y + P.oy * R() - S * 0.05;
        const aim = Math.atan2(tgt.y - y, tgt.x - x), e = 1 - Math.pow(1 - t, 3);
        const a = aim - 1.3 + e * 2.6, reach = S * 0.62;
        c.save();
        c.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
        // trail
        c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = S * 0.09; c.lineCap = 'round';
        c.beginPath(); c.arc(x, y, reach * 0.92, aim - 1.3, a); c.stroke();
        // blade and hilt
        c.translate(x, y); c.rotate(a);
        c.fillStyle = '#e9eef2'; c.strokeStyle = '#1d1512'; c.lineWidth = Math.max(1.5, S * 0.03);
        c.beginPath(); c.moveTo(S * 0.2, -S * 0.045); c.lineTo(reach, 0); c.lineTo(S * 0.2, S * 0.045); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#c9902f'; c.fillRect(S * 0.15, -S * 0.1, S * 0.06, S * 0.2); c.strokeRect(S * 0.15, -S * 0.1, S * 0.06, S * 0.2);
        c.fillStyle = '#7a4a24'; c.fillRect(S * 0.04, -S * 0.03, S * 0.11, S * 0.06);
        c.restore();
      });
    }

    /* ---------------- event playback ---------------- */
    function doPickup(ev, hooks) {
      const P = view.P;
      const vi = items.find(i => i.id === ev.item.id);
      const at = tc(ev.item.x, ev.item.y);
      items = items.filter(i => i !== vi);
      const it = ev.item;
      addFx(650, t => {
        c.save(); c.globalAlpha = 1 - t;
        A.item(c, it, at.x, at.y - t * g.S * 0.9, g.S * (1 + t * 0.4));
        c.restore();
      });
      burst(at, it.kind === 'heart' ? '#ff8a80' : '#ffe27a', 12, 0.9);
      sfx(it.kind === 'heart' ? 'heart' : it.kind === 'shield' ? 'star' : 'card');
      if (it.kind === 'heart') floatText(at, '+' + cfg.items.heart.heal, '#ff8a80');
      P.hp = ev.hp; P.shield = ev.shield;
      hooks.pickup && hooks.pickup(ev);
      }

    async function play(events, hooks) {
      hooks = hooks || {};
      const P = view.P;
      for (const ev of events) {
        const v = ev.id ? view[ev.id] : null;
        switch (ev.t) {
          case 'play': hooks.play && hooks.play(ev.card); break;
          case 'move': {
            const ups = events.filter(u => u.t === 'pickup');
            await walk(P, ev.path, cfg.anim.moveStep, q => { sfx('step'); ups.forEach(u => { if (!u.done && u.item.x === q.x && u.item.y === q.y) { u.done = true; doPickup(u, hooks); } }); });
            break;
          }
          case 'pickup': if (!ev.done) doPickup(ev, hooks); break;
          case 'spawn': {
            const vi = Object.assign({ pop: 0, alpha: 1 }, ev.item);
            sfx(ev.item.kind === 'heart' ? 'heart' : 'card');
            items.push(vi);
            burst(tc(vi.x, vi.y), '#fff3c0', 10, 0.8);
            await tween(320, t => { vi.pop = t < 0.7 ? t / 0.7 * 1.25 : 1.25 - (t - 0.7) / 0.3 * 0.25; });
            break;
          }
          case 'shield': P.shield = ev.left; hooks.shield && hooks.shield(ev.left); break;
          case 'bump': sfx('swipe'); swordSwipe(ev.to); await lunge(P, ev.to, 0.3); break;
          case 'hurt': {
            const at = px(v);
            floatText(at, ev.amount ? '-' + ev.amount : '0', ev.amount ? '#ffe27a' : '#d8d2c4');
            if (ev.amount) sfx('hit');
            if (ev.amount) burst(at, '#fff3c0', 7, 0.6);
            v.hp = ev.hp;
            await flash(v);
            break;
          }
          case 'die': {
            sfx('kill');
            burst(px(v), '#c9b28a', 16, 1.2);
            await tween(260, t => { v.scale = 1 + t * 0.25; v.alpha = 1 - t; });
            v.dead = true;
            break;
          }
          case 'free': sfx('again'); floatText(px(P), 'Again!', '#ffd34d'); await wait(160); break;
          case 'exit': {
            sfx('exit');
            burst(px(P), '#ffe9a0', 22, 1.4);
            await tween(520, t => { P.scale = 1 - t * 0.85; P.alpha = 1 - t; P.lift = t * 0.4; });
            break;
          }
          case 'enemyPhase': await wait(120); break;
          case 'emove': await walk(v, ev.path, cfg.anim.enemyStep); break;
          case 'strike': {
            if (ev.kind === 'spit') { sfx('spit'); await spit(ev.from, ev.to); }
            else await lunge(v, ev.to, 0.4);
            if (ev.blocked) {
              sfx('block');
              const at = px(P);
              burst(at, '#ffe27a', 10, 0.7);
              addFx(420, t => { c.save(); c.globalAlpha = 1 - t; A.star(c, at.x, at.y - g.S * 0.1, g.S * (0.35 + t * 0.3), { glow: false }); c.restore(); });
              await wait(160);
            } else {
              sfx('hurt');
              floatText(px(P), '-' + ev.amount, '#ff6b5e');
              hooks.hp && hooks.hp(ev.hp);
              if (!reduce) shake = 1;
              await flash(P);
            }
            break;
          }
          case 'draw': hooks.draw && hooks.draw(ev.card); break;
          case 'defeat': sfx('defeat'); await tween(600, t => { P.squash = Math.sin(t * Math.PI * 3) * 0.4 * (1 - t); P.alpha = 1 - t * 0.6; }); break;
          default: break;
        }
      }
    }

    /* ---------------- drawing helpers ---------------- */
    let stripe = null, stripeR = 0, flashCv = null;
    function danger() {
      return s && s.env === 'hills'
        ? { potFill: 'rgba(120,40,0,.16)', potLine: 'rgba(110,35,0,.5)', imm: 'rgba(120,10,5,.42)', ring: 'rgba(70,0,0,.75)' }
        : { potFill: 'rgba(255,150,30,.2)', potLine: 'rgba(255,185,70,.55)', imm: 'rgba(225,45,35,.36)', ring: 'rgba(255,90,70,.6)' };
    }
    function hexFill(k, style) { const o = tc(k % s.cols, (k / s.cols) | 0); hexPath(c, o.x, o.y, R() * 0.9); c.fillStyle = style; c.fill(); }
    function hexRing(x, y, color, w, scale) { const o = tc(x, y); hexPath(c, o.x, o.y, R() * (scale || 0.82)); c.strokeStyle = color; c.lineWidth = w; c.stroke(); }
    function potFill(k) {
      if (!stripe || stripeR !== R()) {
        const pc = document.createElement('canvas'), n = Math.max(6, Math.round(R() / 3));
        pc.width = pc.height = n;
        const q = pc.getContext('2d'), D = danger();
        q.fillStyle = D.potFill; q.fillRect(0, 0, n, n);
        q.strokeStyle = D.potLine; q.lineWidth = Math.max(1, n / 5);
        q.beginPath(); q.moveTo(0, n); q.lineTo(n, 0); q.moveTo(-n / 2, n / 2); q.lineTo(n / 2, -n / 2); q.moveTo(n / 2, n * 1.5); q.lineTo(n * 1.5, n / 2); q.stroke();
        stripe = c.createPattern(pc, 'repeat'); stripeR = R();
      }
      hexFill(k, stripe);
    }
    function badge(at, text, bg) {
      const S = g.S;
      c.save();
      c.font = `700 ${Math.round(S * 0.3)}px ${FONT}`;
      const w = Math.max(S * 0.42, c.measureText(text).width + S * 0.18), h = S * 0.36;
      c.fillStyle = bg; c.strokeStyle = INK; c.lineWidth = Math.max(1.5, S * 0.04);
      A.rrect(c, at.x - w / 2, at.y - h / 2, w, h, h / 2); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(text, at.x, at.y + 1);
      c.restore();
    }

    function drawAmbience(T) {
      const pal = A.PALETTES[s.env] || {};
      if (pal.dark) {
        const p = px(view.P);
        const grd = c.createRadialGradient(p.x, p.y, g.S * 1.6, p.x, p.y, g.S * 7);
        grd.addColorStop(0, 'rgba(8,5,2,0)'); grd.addColorStop(1, s.env === 'burrows' ? 'rgba(8,5,2,.55)' : 'rgba(4,6,10,.5)');
        c.fillStyle = grd; c.fillRect(0, 0, g.width, g.height);
      }
      if (s.env === 'boredom' && !reduce) {
        for (let i = 0; i < 5; i++) {
          const x = ((T * 12 * (0.5 + i * 0.15) + i * 173) % (g.width + g.S * 6)) - g.S * 3, y = (i * 0.21 + 0.08) * g.height;
          c.fillStyle = 'rgba(215,215,210,.10)'; ellipse(c, x, y, g.S * 2.6, g.S * 0.9); c.fill();
        }
      }
    }

    function drawOverlays(T) {
      const th = overlay.threat, S = g.S;
      if (th) {
        const D = danger();
        if (overlay.focus) {
          const p = th.per[overlay.focus];
          if (p) {
            p.pot.forEach(potFill);
            p.imm.forEach(k => hexFill(k, D.imm));
            c.fillStyle = 'rgba(255,255,255,.6)';
            p.reach.forEach(k => { const o = tc(k % s.cols, (k / s.cols) | 0); ellipse(c, o.x, o.y, S * 0.06, S * 0.06); c.fill(); });
          }
        } else if (overlay.danger) {
          th.pot.forEach(potFill);
          th.imm.forEach(k => { hexFill(k, D.imm); hexRing(k % s.cols, (k / s.cols) | 0, D.ring, Math.max(1, R() * 0.06), 0.8); });
        }
      }
      if (overlay.reach && !overlay.focus) {
        c.save(); c.fillStyle = 'rgba(255,248,225,.11)';
        overlay.reach.forEach(t => { const o = tc(t.x, t.y); hexPath(c, o.x, o.y, R() * 0.86); c.fill(); });
        c.restore();
      }
      const pv = overlay.preview;
      if (pv) {
        const pl = pv.plan, pulse = 0.6 + 0.4 * Math.sin(T * 6), w = Math.max(2, R() * 0.12);
        if (pl.path.length) {
          const p0 = px(view.P);
          c.save(); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = Math.max(2, S * 0.06); c.setLineDash([S * 0.1, S * 0.1]); c.lineCap = 'round';
          c.beginPath(); c.moveTo(p0.x, p0.y); pl.path.forEach(p => { const o = tc(p.x, p.y); c.lineTo(o.x, o.y); }); c.stroke(); c.restore();
        }
        c.fillStyle = 'rgba(255,255,255,.85)';
        pl.path.forEach((p, i) => { if (i < pl.path.length - 1) { const o = tc(p.x, p.y); ellipse(c, o.x, o.y, S * 0.07, S * 0.07); c.fill(); } });
        if (pl.valid && pl.path.length) hexRing(pl.end.x, pl.end.y, pv.damage ? `rgba(255,110,90,${pulse})` : `rgba(255,255,255,${pulse})`, w);
        if (!pl.valid && pl.blockedAt && pl.blockedAt.x >= 0 && pl.blockedAt.y >= 0 && pl.blockedAt.x < s.cols && pl.blockedAt.y < s.rows) {
          const o = tc(pl.blockedAt.x, pl.blockedAt.y), k = S * 0.18;
          c.strokeStyle = 'rgba(255,90,80,.95)'; c.lineWidth = w;
          c.beginPath(); c.moveTo(o.x - k, o.y - k); c.lineTo(o.x + k, o.y + k); c.moveTo(o.x + k, o.y - k); c.lineTo(o.x - k, o.y + k); c.stroke();
        }
        for (const h of pl.hits) hexRing(h.x, h.y, `rgba(255,214,90,${pulse})`, w, 0.9);
      }
      const cu = overlay.cursor;
      if (cu) hexRing(cu.x, cu.y, `rgba(255,226,122,${0.65 + 0.35 * Math.sin(T * 5)})`, Math.max(2, R() * 0.1), 0.92);
      if (overlay.dev) {
        c.save(); c.font = `${Math.round(S * 0.24)}px monospace`; c.fillStyle = 'rgba(255,255,255,.8)'; c.textAlign = 'center';
        overlay.dev.forEach((d, k) => { if (d >= 0) { const o = tc(k % s.cols, (k / s.cols) | 0); c.fillText(d, o.x, o.y + S * 0.38); } });
        c.restore();
      }
    }

    function drawEntity(id, T) {
      const v = view[id];
      if (!v || v.alpha <= 0.01) return;
      const isP = id === 'P', S = g.S;
      const e = isP ? null : s.enemies.find(z => z.id === id);
      const base = px(v), x = base.x + v.ox * R(), y = base.y + v.oy * R() - v.lift * S;
      const bob = reduce ? 0 : Math.sin(T * 3 + (isP ? 0 : id.charCodeAt(1))) * 0.04;
      c.save();
      c.strokeStyle = isP ? 'rgba(255,230,140,.0)' : 'rgba(205,45,35,.8)';
      if (isP) { c.fillStyle = 'rgba(255,230,140,.35)'; ellipse(c, base.x, base.y + S * 0.34, S * 0.38, S * 0.12); c.fill(); }
      else if (!v.dead) { c.lineWidth = Math.max(1.5, S * 0.04); ellipse(c, base.x, base.y + S * 0.34, S * 0.36, S * 0.11); c.stroke(); }
      if (v.scale !== 1) { c.translate(x, y); c.scale(v.scale, v.scale); c.translate(-x, -y); }
      const o = { squash: v.squash + bob, alpha: v.alpha };
      const draw = (ctx, cx, cy) => { if (isP) A.player(ctx, cx, cy, S, o); else A.creature(ctx, cx, cy, S, e.type, o); };
      if (v.flash > 0.01) {
        // Tint only the sprite: draw it on its own canvas, whiten it there, then copy it in.
        const k = Math.ceil(S * 1.6), sc = dpr;
        if (!flashCv) flashCv = document.createElement('canvas');
        flashCv.width = flashCv.height = Math.ceil(k * 2 * sc);
        const q = flashCv.getContext('2d');
        q.setTransform(sc, 0, 0, sc, 0, 0);
        draw(q, k, k);
        q.globalCompositeOperation = 'source-atop';
        q.fillStyle = `rgba(255,255,255,${v.flash})`; q.fillRect(0, 0, k * 2, k * 2);
        c.drawImage(flashCv, x - k, y - k, k * 2, k * 2);
      } else draw(c, x, y);
      c.restore();
      if (isP && v.shield > 0 && v.alpha > 0.05) {
        c.save();
        c.strokeStyle = `rgba(255,214,70,${0.55 + 0.25 * Math.sin(T * 4)})`; c.lineWidth = Math.max(2, S * 0.05);
        ellipse(c, x, y, S * 0.46, S * 0.48); c.stroke();
        for (let i = 0; i < v.shield; i++) {
          const a = T * 1.6 + i * Math.PI * 2 / v.shield;
          A.star(c, x + Math.cos(a) * S * 0.46, y + Math.sin(a) * S * 0.48, S * 0.16, { glow: false });
        }
        c.restore();
      }
      if (!isP && !v.dead) {
        const n = e.maxHp, w = S * 0.8, pw = (w - (n - 1) * 2) / n, px0 = x - w / 2, py = y - S * 0.56;
        c.fillStyle = INK; c.fillRect(px0 - 2, py - 2, w + 4, S * 0.1 + 4);
        for (let i = 0; i < n; i++) { c.fillStyle = i < v.hp ? '#ff5a4e' : '#4a3a35'; c.fillRect(px0 + i * (pw + 2), py, pw, S * 0.1); }
        const pv = overlay.preview;
        if (pv && pv.plan.valid && pv.attackers.indexOf(id) >= 0 && pv.kills.indexOf(id) < 0) badge({ x: base.x + S * 0.38, y: base.y - S * 0.45 }, '!', '#d8402f');
        if (pv) {
          const h = pv.plan.hits.find(q => q.id === id);
          if (h) badge({ x: base.x, y: base.y + S * 0.05 }, h.damage >= e.hp ? 'KO' : '-' + h.damage, h.damage ? '#c9761b' : '#6b6259');
        }
        if (overlay.focus === id) hexRing(e.x, e.y, `rgba(255,255,255,${0.6 + 0.4 * Math.sin(T * 5)})`, Math.max(2, R() * 0.1), 0.95);
      }
    }

    function frame() {
      requestAnimationFrame(frame);
      if (!s || !terrain || !g) return;
      const tm = now(), T = tm / 1000;
      for (const a of anims.slice()) { const t = Math.min(1, (tm - a.start) / a.dur); if (!a.done) a.step(t); if (t >= 1) finish(a); }
      anims = anims.filter(a => !a.done);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, g.width, g.height);
      if (shake > 0) { c.translate((Math.random() - 0.5) * g.S * 0.12 * shake, (Math.random() - 0.5) * g.S * 0.12 * shake); shake = Math.max(0, shake - 0.08); }
      c.drawImage(terrain, 0, 0, g.width, g.height);
      drawAmbience(T);
      drawOverlays(T);
      const ex = tc(s.exit.x, s.exit.y);
      A.exitGate(c, ex.x, ex.y, g.S, T, A.exitStyle(s));
      for (const it of items) {
        const o = tc(it.x, it.y), bob = reduce ? 0 : Math.sin(T * 2.5 + it.x + it.y * 1.7) * g.S * 0.05;
        c.save(); c.translate(o.x, o.y + bob); c.scale(it.pop, it.pop);
        c.fillStyle = 'rgba(10,8,4,.25)'; ellipse(c, 0, g.S * 0.3 - bob, g.S * 0.2, g.S * 0.06); c.fill();
        A.item(c, it, 0, 0, g.S);
        c.restore();
      }
      const ids = Object.keys(view).sort((a, b) => view[a].uy - view[b].uy);
      for (const id of ids) drawEntity(id, T);
      for (const f of fx) { const t = (tm - f.start) / f.dur; if (t <= 1) f.draw(Math.max(0, t)); }
      fx = fx.filter(f => (tm - f.start) <= f.dur);
    }
    requestAnimationFrame(frame);

    /** Nearest hex to a client point. */
    function tileAt(clientX, clientY) {
      if (!s || !g) return null;
      const r = canvas.getBoundingClientRect(), mx = clientX - r.left, my = clientY - r.top;
      let best = null, bd = Infinity;
      for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
        const o = tc(x, y), d = (o.x - mx) ** 2 + (o.y - my) ** 2;
        if (d < bd) { bd = d; best = { x, y }; }
      }
      return bd <= R() * R() ? best : null;
    }

    return {
      setLevel, syncView, play, fit, tileAt,
      setOverlay(o) { Object.assign(overlay, o); },
      get items() { return items; },
      setSpeed(v) { speed = v; },
      get view() { return view; }
    };
  }

  MM.Renderer = Renderer;
})();
