/* Hand-designed levels (9 columns × 11 rows). The journey climbs from deep tunnels to the
   surface (level 5) and ends at the Red Castle on the golden hills (level 10).
   Legend:  .  floor        #  wall (earth, rock, hedge or castle wall, by environment)
            T  tree / pillar / shrub (solid)     ~  water (blocks walking, not projectiles)
            S  start        E  exit
            h  Spider       a  Snake             g  Beetle (guards the tile it starts on) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.MM = root.MM || {}; root.MM.LEVELS = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ENVS = {
    burrows: 'The Deep Burrows',
    caves: 'The Hollow Caves',
    forest: 'The Overgrown Forest',
    boredom: 'The Land of Boredom',
    hills: 'The Golden Hills'
  };
  const L = (name, env, intro, map, extra) => Object.assign({ name, env, envName: ENVS[env], intro, map }, extra || {});
  return [
    L('Down Among the Roots', 'burrows', 'You wake far below the world. A Spider prowls the tunnels. Find the light shaft.', [
      '###.E.###',
      '#.......#',
      '#.##.##.#',
      '#.#...#.#',
      '#...#...#',
      '###.#.###',
      '#...h...#',
      '#.##.##.#',
      '#.#...#.#',
      '#...#...#',
      '##..S..##'
    ]),
    L('The Root Tangle', 'burrows', 'The tunnels twist. Two Spiders know these passages better than you.', [
      '#.E.#####',
      '#.#.....#',
      '#.#.###.#',
      '#...#h..#',
      '###.#.###',
      '#.....#.#',
      '#.###.#.#',
      '#...#.h.#',
      '#.#...#.#',
      '#.#.#.#.#',
      '#...S...#'
    ]),
    L('Dripping Dark', 'caves', 'Cold water drips in the dark. A Snake watches across the pools.', [
      '##..E..##',
      '#...#...#',
      '#.~~#~~.#',
      '#.~a..~.#',
      '#...##..#',
      '##.#...##',
      '#..#.#..#',
      '#.h..#..#',
      '#.~~.~~.#',
      '#.......#',
      '###.S.###'
    ]),
    L('Glowworm Hollow', 'caves', 'Faint light from above. Two Snakes guard the last climb to the surface.', [
      '#####E###',
      '#a....#.#',
      '#.##.~#.#',
      '#..#.~..#',
      '##.#.##.#',
      '#..h..h.#',
      '#.#~~#.##',
      '#.#..#.a#',
      '#...#.#.#',
      '#.#.....#',
      '#.#.S.###'
    ]),
    L('Daylight', 'forest', 'Sunlight at last. The forest has grown wild, and a Beetle holds the path.', [
      'TT..E..TT',
      'T...h...T',
      '..T.g.T..',
      '.T.....T.',
      '...T.Th..',
      '.h.....a.',
      '..T...T..',
      '.T..T..aT',
      '...T.T...',
      'T.......T',
      'TT..S..TT'
    ]),
    L('The Thicket', 'forest', 'Brambles close in on every side. Spiders scuttle through the undergrowth.', [
      'T.E.TTTTT',
      'T.T..a..T',
      'T.TTT.T.T',
      'T...h.T.T',
      'TTT.T##.T',
      'T.a....hT',
      'T.###.TTT',
      'T...T..aT',
      'TT.TT.T.T',
      'T.......T',
      'TTTT.STTT'
    ]),
    L('The Grey Hollows', 'boredom', 'Boredom has drained the land grey. Nothing moves here unless it means you harm.', [
      '#.....E.#',
      '#.###.#.#',
      '#a#.h.#.#',
      '#.#.#..h#',
      '#...#.#a#',
      '###.#.#.#',
      '#...g.#.#',
      '#.###.#h#',
      '#.#...h.#',
      '#...#...#',
      '##S.#####'
    ]),
    L('Where Colour Fades', 'boredom', 'Its creatures guard every narrow pass. Colour, and the castle, lie beyond.', [
      '###E#####',
      '#...#..a#',
      '#.#.g.#.#',
      '#.##.##.#',
      '#h..h..a#',
      '##..#..##',
      '#...h..a#',
      '#.##.##.#',
      '#.#.h.#.#',
      '#...#...#',
      '###.S.###'
    ]),
    L('The Golden Hills', 'hills', 'Golden grass and red stone. The castle walls rise ahead.', [
      'T..E....T',
      'T.##.##.T',
      '..#a.h#..',
      '.##.#.#h.',
      'h...#..h.',
      '#.#####.#',
      '#.a.g...#',
      '##.#.#.##',
      '.h.#.#...',
      '.T.....T.',
      '..T.S.T..'
    ]),
    L('The Red Castle', 'hills', 'The golden key waits behind the castle door. Everything stands between you and it.', [
      '###.E.###',
      '#a..g..a#',
      '#.##.##.#',
      '#.#.h.#.#',
      '#...#...#',
      '##.###.##',
      '#.h.a.h.#',
      '#.##.##.#',
      '#...#...#',
      '#.#...#.#',
      '##..S..##'
    ], { castle: true })
  ];
});
