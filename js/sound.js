/* MushMash III — tiny sound effects, synthesised with the Web Audio API (no audio files).
   Short, soft, chiptune-style blips for movement and actions only; no music.
   MM.Sound.play(name) is safe to call any time: it does nothing until the first tap or key
   press (browsers require a user gesture) or while sound is switched off. */
(function () {
  'use strict';
  const MM = window.MM = window.MM || {};
  let ctx = null, master = null, enabled = true, stepFlip = false;

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
  }
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  // One note: wave type, start and end pitch, length, volume, delay (seconds).
  function tone(type, f0, f1, dur, vol, at) {
    const t = ctx.currentTime + (at || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // A soft filtered noise puff (sword swish, spit).
  function swish(dur, vol, from, to, at) {
    const t = ctx.currentTime + (at || 0), n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  const SFX = {
    step()   { stepFlip = !stepFlip; tone('triangle', stepFlip ? 520 : 470, stepFlip ? 480 : 430, 0.05, 0.10); },
    swipe()  { swish(0.12, 0.35, 900, 4200); },
    hit()    { tone('square', 240, 130, 0.08, 0.10); },
    kill()   { tone('square', 660, 660, 0.06, 0.08); tone('square', 990, 990, 0.09, 0.08, 0.06); },
    hurt()   { tone('triangle', 320, 150, 0.18, 0.18); },
    block()  { tone('sine', 1320, 1320, 0.12, 0.12); tone('sine', 1760, 1760, 0.16, 0.08, 0.04); },
    spit()   { swish(0.1, 0.18, 1800, 500); tone('sine', 900, 420, 0.1, 0.05); },
    heart()  { [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.1, 0.12, i * 0.06)); },
    star()   { [1047, 1319, 1568, 2093].forEach((f, i) => tone('sine', f, f, 0.09, 0.08, i * 0.045)); },
    card()   { tone('square', 988, 988, 0.07, 0.07); tone('square', 1319, 1319, 0.22, 0.07, 0.07); },
    again()  { tone('triangle', 784, 784, 0.07, 0.10); tone('triangle', 1047, 1047, 0.12, 0.10, 0.07); },
    exit()   { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i === 3 ? 0.3 : 0.09, 0.12, i * 0.08)); },
    start()  { [784, 988, 1175].forEach((f, i) => { tone('sine', f, f, 0.45, 0.10, i * 0.11); tone('triangle', f * 2, f * 2, 0.2, 0.025, i * 0.11); }); },
    defeat() { [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.98, i === 2 ? 0.35 : 0.14, 0.12, i * 0.15)); },
    nope()   { tone('triangle', 150, 130, 0.07, 0.10); }
  };

  MM.Sound = {
    play(name) {
      if (!enabled || !ctx || ctx.state !== 'running' || !SFX[name]) return;
      try { SFX[name](); } catch (e) { /* audio is optional */ }
    },
    set enabled(v) { enabled = !!v; },
    get enabled() { return enabled; },
    unlock
  };
})();
