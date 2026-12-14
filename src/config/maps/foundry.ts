import type { BoxDef, HoldPoint, MapDef, MatTag, P3, Rect } from './types';

// FOUNDRY — original compact two-site layout on a 2 m grid (88 × 112 m): a courtyard fed by
// offset tunnels, a narrow A lane with a raised catwalk and balcony, and a roofed market hall
// that funnels through a 4 m gate into B. Defenders spawn north (−Z), attackers south.

/** Cell edge → world. */
const X = (c: number) => c * 2 - 44;
const Z = (r: number) => r * 2 - 56;
/** Cell centre. */
const C = (c: number, r: number, y = 0): P3 => [X(c) + 1, y, Z(r) + 1];
/** Rect from inclusive cell bounds. */
const R = (c0: number, r0: number, c1: number, r1: number): Rect => ({ x0: X(c0), z0: Z(r0), x1: X(c1 + 1), z1: Z(r1 + 1) });
/** Box from inclusive cell bounds. */
const B = (c0: number, r0: number, c1: number, r1: number, y0: number, y1: number, mat: MatTag, extra: Partial<BoxDef> = {}): BoxDef => ({
  min: [X(c0), y0, Z(r0)], max: [X(c1 + 1), y1, Z(r1 + 1)], mat, ...extra,
});
const H = (p: P3, look: P3): HoldPoint => ({ p, look });
const CW = 2.6; // catwalk deck height
const DOCK = 1.2; // B loading-dock height
const callout = (name: string, r: Rect, minY?: number) => ({ name, ...r, ...(minY === undefined ? {} : { minY }) });

export const FOUNDRY: MapDef = {
  id: 'foundry',
  name: 'Foundry',
  blurb: 'Tight smelter yards. A narrow lane and catwalk to A, a dark market hall to B, a courtyard in between.',
  cell: 2,
  grid: [
    '############################################',
    '#################..........#################',
    '####...............................#########',
    '####...............................#########',
    '####..###########..........######..#########',
    '##...........######..##########........PPP##',
    '##.......x...######..##########.x......PPP##',
    '##.X.........######..##########........PPP##',
    '##....XX.......####..##########....XX..//.##',
    '##....XX.......####..##########....XX.....##',
    '##........h.#..####..##########...........##',
    '##..........#..####..##########..h........##',
    '##..........#..####..##########........x..##',
    '##.........X##.............####...........##',
    '##..........#......X.....h.####...........##',
    '##dd#qq##########..........########dd#######',
    '##.....##########....BB....########..#######',
    '##.....##########....BB...................##',
    '##.....##########.................B.......##',
    '##.....##########.x........###............##',
    '##..x..##########...X......###..mm....mm..##',
    '##.....##########..........###..mm....mm..##',
    '##.....################..#####............##',
    '##.....################..#####...B.XX..XX.##',
    '##.....################..#####.....XX..XXB##',
    '##XX...################..#####............##',
    '##.....################..#####..mm....mm..##',
    '##.....################..#####..mm....mm..##',
    '##.....##############....#####............##',
    '##.....##############..#######.......B....##',
    '##.h...##############..#######............##',
    '##...//##############..#################..##',
    '##...//##############..#################..##',
    '##...//##############.X#################..##',
    '##.....##############..#################..##',
    '##.XX..##############..#################..##',
    '##...X.##############..#################..##',
    '##.....##############..#################..##',
    '##....X##############..#################..##',
    '##.....##############..#################..##',
    '##.....##############..#################..##',
    '##x....##############..#################..##',
    '##.....##############..#################..##',
    '##.....##############..#################..##',
    '##.....##############.x#################..##',
    '##..X..##############..#################..##',
    '##.......x......#####..#####..............##',
    '##..............#####..#####......x.......##',
    '##############..#####..#####..##############',
    '##############................##############',
    '##############................##############',
    '##############................##############',
    '##############................##############',
    '##############................##############',
    '##############................##############',
    '############################################',
  ],
  extra: [
    // A catwalk deck over lane columns 5-6 (balcony inside A site down to the stairs)
    B(5, 12, 6, 30, 2.3, CW, 'metal'),
    { min: [X(5), CW, Z(17)], max: [X(5) + 0.15, CW + 1, Z(21)], mat: 'trim', pen: true },
    { min: [X(5), CW, Z(24)], max: [X(5) + 0.15, CW + 1, Z(29)], mat: 'trim', pen: true },
    { min: [X(5), 0, Z(19)], max: [X(5) + 0.5, 2.3, Z(19) + 0.5], mat: 'metal' },
    { min: [X(5), 0, Z(27)], max: [X(5) + 0.5, 2.3, Z(27) + 0.5], mat: 'metal' },
    // Cover crates on the catwalk deck (zig-zag, breaks the deck's long sightline)
    B(5, 21, 5, 21, CW, CW + 2, 'crate', { pen: true }),
    B(6, 25, 6, 25, CW, CW + 2, 'crate', { pen: true }),
    // Pipe bridge over the lane: blocks the catwalk's long elevated sightline
    B(2, 30, 4, 30, 3.9, 6, 'metal'),
    B(2, 39, 6, 39, 3.2, 6, 'metal'),
    // Door lintels
    B(2, 15, 3, 15, 4.8, 6, 'wall'),
    B(35, 15, 36, 15, 4.8, 6, 'wall'),
    // Ceilings: market hall, mid tunnel, A link overhang, hall-window lintel
    B(30, 17, 41, 30, 5.0, 5.4, 'roof'),
    B(19, 6, 20, 11, 4.2, 4.6, 'roof'),
    B(13, 13, 16, 14, 4.2, 4.6, 'roof'),
    B(27, 17, 29, 18, 3.0, 6, 'wall'),
    // Practical light strips (visual only)
    { min: [X(31), 4.88, Z(21)], max: [X(41), 5.0, Z(21) + 0.3], mat: 'lamp', ghost: true },
    { min: [X(31), 4.88, Z(27)], max: [X(41), 5.0, Z(27) + 0.3], mat: 'lamp', ghost: true },
    { min: [X(20) - 0.15, 3.9, Z(6) + 1], max: [X(20) + 0.15, 4.2, Z(12) - 1], mat: 'lamp', ghost: true },
  ],
  stairs: [
    { x0: X(5), z0: Z(31), x1: X(7), z1: Z(34), y0: 0, y1: CW, dir: '-z', steps: 10, mat: 'metal' },
    { x0: X(39), z0: Z(8), x1: X(41), z1: Z(10), y0: 0, y1: DOCK, dir: '-z', steps: 4, mat: 'metal' },
  ],
  spawns: {
    atk: { center: [0, 0, Z(52)], half: [11, 3.5], yaw: 0 },
    def: { center: [0, 0, Z(2) + 1], half: [8, 1.6], yaw: Math.PI },
  },
  barriers: {
    atk: [
      { x0: X(14), z0: Z(49) - 0.3, x1: X(16), z1: Z(49) + 0.3 },
      { x0: X(21), z0: Z(49) - 0.3, x1: X(23), z1: Z(49) + 0.3 },
      { x0: X(28), z0: Z(49) - 0.3, x1: X(30), z1: Z(49) + 0.3 },
    ],
    def: [
      { x0: X(17) - 0.3, z0: Z(2), x1: X(17) + 0.3, z1: Z(4) },
      { x0: X(27) - 0.3, z0: Z(2), x1: X(27) + 0.3, z1: Z(4) },
      { x0: X(19), z0: Z(5) - 0.3, x1: X(21), z1: Z(5) + 0.3 },
    ],
  },
  sites: [
    { id: 'A', min: [X(2), -0.5, Z(5)], max: [X(13), 4, Z(15)], plant: [C(5, 10), C(8, 7), C(4, 12)] },
    { id: 'B', min: [X(31), -0.5, Z(5)], max: [X(42), 4, Z(15)], plant: [C(34, 10), C(37, 10), C(37, 12)] },
  ],
  callouts: [
    callout('A Catwalk', R(5, 12, 6, 33), 1.5),
    callout('B Dock', R(39, 5, 41, 8), 0.8),
    callout('Defender Spawn', R(17, 1, 26, 4)),
    callout('A Back', R(4, 2, 16, 4)),
    callout('B Back', R(27, 2, 34, 4)),
    callout('A Site', R(2, 5, 12, 14)),
    callout('B Site', R(31, 5, 41, 14)),
    callout('A Gate', R(2, 15, 6, 17)),
    callout('A Link', R(13, 8, 16, 14)),
    callout('Mid Tunnel', R(19, 5, 20, 12)),
    callout('Courtyard', R(17, 13, 26, 21)),
    callout('Hall Window', R(27, 17, 29, 18)),
    callout('B Gate', R(35, 15, 36, 16)),
    callout('Market Hall', R(30, 17, 41, 30)),
    callout('A Lane', R(2, 18, 6, 45)),
    callout('Mid Jog', R(21, 22, 24, 48)),
    callout('Hall Mouth', R(40, 31, 41, 45)),
    callout('South Alley', R(2, 46, 15, 48)),
    callout('Hall Approach', R(28, 46, 41, 48)),
    callout('Attacker Spawn', R(14, 49, 29, 54)),
  ],
  doors: [
    { id: 'doorA', label: 'A Gate', min: [X(2), 0, Z(15) + 0.7], max: [X(4), 4.8, Z(15) + 1.3], switches: [[X(4) + 1, 1.4, Z(15) - 0.05], [X(4) + 1, 1.4, Z(16) + 0.05]] },
    { id: 'doorB', label: 'B Gate', min: [X(35), 0, Z(15) + 0.7], max: [X(37), 4.8, Z(15) + 1.3], switches: [[X(37) + 1, 1.4, Z(15) - 0.05], [X(35) - 0.05, 1.4, Z(16) + 1]] },
  ],
  teleporters: [],
  props: [
    [2, 45], [16, 2], [34, 2], [12, 5], [31, 14], [17, 21], [26, 21], [30, 30], [41, 17], [41, 47], [2, 47],
  ].map(([c, r]) => ({ kind: 'barrel' as const, p: C(c, r, 0) })),
  strategy: {
    staging: {
      A: [
        [C(4, 42), C(4, 22), C(3, 17)],
        [C(4, 38), C(6, 28, CW), C(6, 18, CW)],
        [C(21, 43), C(18, 20), C(15, 14), C(13, 9)],
      ],
      B: [
        [C(21, 43), C(23, 24), C(26, 18), C(29, 17)],
        [C(32, 47), C(40, 42), C(40, 28), C(36, 19)],
      ],
    },
    entry: {
      A: [C(3, 13), C(8, 12), C(11, 7), C(4, 6)],
      B: [C(35, 16), C(36, 13), C(32, 9), C(40, 10)],
    },
    postPlant: {
      A: [H(C(3, 17), C(6, 10)), H(C(12, 9), C(6, 9)), H(C(6, 13, CW), C(5, 7)), H(C(15, 14), C(8, 10))],
      B: [H(C(36, 18), C(36, 12)), H(C(40, 13), C(34, 8)), H(C(32, 13), C(38, 9)), H(C(40, 6, DOCK), C(35, 14))],
    },
    defend: {
      A: [H(C(4, 6), C(3, 15)), H(C(11, 12), C(14, 14)), H(C(6, 13, CW), C(4, 24))],
      B: [H(C(32, 7), C(35, 15)), H(C(40, 6, DOCK), C(35, 15)), H(C(38, 12), C(36, 16))],
    },
    mid: [H(C(20, 10), C(20, 18)), H(C(25, 19), C(23, 24)), H(C(31, 18), C(28, 18)), H(C(16, 14), C(20, 18))],
  },
  theme: {
    skyTop: 0x2a4a78,
    skyBottom: 0xf0b07a,
    fog: 0xd8a882,
    sun: [-0.55, 0.42, 0.45],
    sunColor: 0xffc48a,
    ambient: 0x5a6680,
    wallA: 0x9c7a62,
    wallB: 0x6a7e92,
    floor: 0x7a746c,
    accent: 0xff5a4e,
  },
};

/** Courtyard centre, used for map metrics. */
export const FOUNDRY_MID: P3 = C(21, 17);
