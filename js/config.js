/* MushMash III: The Red Castle — central balancing configuration.
   Every tunable number lives here so balancing never requires touching the engine. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.MM = root.MM || {}; root.MM.CONFIG = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    version: '0.3.0',

    player: {
      color: 'red',              // everyone plays the red mushroom
      maxHp: 6,                  // health is restored to full at the start of every level
      collisionBonus: 0          // a future "Strength" blessing adds to collision damage
    },

    // 21-card deck dealt fresh every level; unused cards from the last level are added to it.
    // A card moves you up to its value in hexes along any route; movement left over when you
    // run into an enemy becomes damage. Gold letter cards are not dealt: they are found on the map.
    deck: { '1': 6, '2': 5, '3': 4, '4': 3, '5': 2, '6': 1 },
    values: { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, 'D': 7, 'C': 8, 'B': 9, 'A': 10 },
    // Gold letter cards are free actions: play one and you act again before enemies move.
    lettersAreFree: true,
    handSize: 6,
    // Peep grows stronger along the journey: hand size for levels 1-10.
    handSizes: [3, 3, 4, 4, 5, 5, 6, 6, 6, 6],
    carryMax: 3,    // unused cards (best first) added to the next level's fresh deck

    enemies: {
      hunter:   { name: 'Spider', hp: 4, move: 2, range: 1, damage: 1, ranged: false },
      archer:   { name: 'Snake',  hp: 3, move: 1, range: 4, damage: 1, ranged: true, preferredDistance: 3 },
      guardian: { name: 'Beetle', hp: 6, move: 1, range: 1, damage: 2, ranged: false, leash: 2, engageRadius: 4 }
    },

    items: {
      gold:   { letters: ['D', 'C', 'B', 'A'], secondChance: 0.3 },  // 1 per level, sometimes 2
      heart:  { heal: 2, chance: 0.2, crowdBonus: 0.2, fromLevel: 2, mercyBelow: 2, mercyChance: 0.5 },
      shield: { turns: 3, chance: 0.25, crowdBonus: 0.2, fromLevel: 2 }  // blocks all damage for 3 enemy turns
    },

    // Enemies may never step onto the exit tile, so they can never seal it.
    enemiesMayEnterExit: false,

    scoring: { level: 100, unusedCard: 5, kill: 10, adventure: 100, heart: 10 },

    anim: {
      moveStep: 75,       // ms per tile, player
      enemyStep: 95,      // ms per tile, enemies
      projectileStep: 38, // ms per tile
      fastMultiplier: 0.5
    },

    colors: { red: '#e0413a' }
  };
});
