/* MushMash III — input layer. Translates devices into abstract commands so the controller
   never knows whether a command came from a keyboard, a mouse or (later) a touch gesture.
   Commands: up, down, left, right, ok, back, dev */
(function () {
  'use strict';
  const MM = window.MM = window.MM || {};
  const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    ' ': 'ok', Spacebar: 'ok', Enter: 'ok', Escape: 'back', Backquote: 'dev'
  };

  function Input(handler) {
    window.addEventListener('keydown', e => {
      const cmd = KEYS[e.key] || KEYS[e.code];
      if (!cmd) return;
      e.preventDefault();               // no page scrolling, no native button activation
      if (e.repeat && cmd === 'ok') return; // holding space never repeats an action
      if (e.repeat && cmd !== 'left' && cmd !== 'right') return;
      handler(cmd);
    }, { passive: false });
    window.addEventListener('keyup', e => { if (KEYS[e.key] === 'ok') e.preventDefault(); });
  }

  MM.Input = Input;
})();
