// The valley Emberwing Courier flies over: patchwork fields, a river,
// pine woods, snow-topped hills, one grass-strip runway and the courier rings.
import { WORLD, hash2, clamp } from './config.js';

// The river bends through the valley; its centreline x at a given z.
export function riverX(z) {
  return 950 + Math.sin(z * 0.00045) * 520 + Math.sin(z * 0.0016) * 120;
}

// Rolling ground, flattened around the runway so landings are fair.
export function terrainHeight(x, z) {
  const hills = Math.sin(x * 0.00035) * Math.cos(z * 0.0003) * 90
    + Math.sin((x + z) * 0.0009) * 34;
  const distRunway = Math.hypot(Math.max(0, Math.abs(x) - 220), Math.max(0, Math.abs(z) - 900));
  const flatten = clamp(distRunway / 900, 0, 1);
  const rim = clamp((Math.hypot(x, z) - 4200) / 2600, 0, 1) * 620; // valley walls
  return Math.max(0, hills * flatten + rim);
}

const FIELD_COLOURS = [
  '#7fae4c', '#93bc57', '#c9b458', '#a8c46a', '#6d9c46',
  '#d9c06a', '#86b25a', '#b5a04e', '#79a854', '#9fbf62',
];

// Colour of one patchwork field tile, or river blue / woodland green.
export function fieldColour(tileX, tileZ) {
  const cx = (tileX + 0.5) * WORLD.fieldSize;
  const cz = (tileZ + 0.5) * WORLD.fieldSize;
  if (Math.abs(cx - riverX(cz)) < 130) return '#4a90c2';
  const h = hash2(tileX, tileZ);
  if (h > 0.86) return '#4e7d3a'; // a copse of pines
  return FIELD_COLOURS[Math.floor(h * FIELD_COLOURS.length) % FIELD_COLOURS.length];
}

// Snow-topped hills ringing the valley, placed once and never moved.
export const MOUNTAINS = [
  { x: -3400, z: 2600, r: 1500, h: 980 }, { x: -1800, z: 4200, r: 1700, h: 1180 },
  { x: 600, z: 4800, r: 1900, h: 1320 }, { x: 3000, z: 3400, r: 1600, h: 1040 },
  { x: 4300, z: 600, r: 1500, h: 920 }, { x: 3900, z: -2600, r: 1700, h: 1100 },
  { x: 1200, z: -4600, r: 1800, h: 1240 }, { x: -1600, z: -4300, r: 1600, h: 1020 },
  { x: -4200, z: -1400, r: 1500, h: 940 }, { x: -4600, z: 900, r: 1400, h: 860 },
];

// Courier rings: fly through each glowing ring in order, then land.
// heading is the direction of travel the ring faces, in radians (0 = north).
export const RINGS = [
  { x: 0, z: 1500, alt: 260, heading: 0, radius: 62, label: 'Ring 1 · over the strip' },
  { x: 760, z: 2350, alt: 340, heading: 0.7, radius: 58, label: 'Ring 2 · river bend' },
  { x: 1500, z: 1650, alt: 430, heading: 2.2, radius: 56, label: 'Ring 3 · pine copse' },
  { x: 1150, z: 420, alt: 360, heading: 3.0, radius: 54, label: 'Ring 4 · downwind leg' },
  { x: 240, z: -520, alt: 280, heading: -2.6, radius: 52, label: 'Ring 5 · base turn' },
  { x: -60, z: -1250, alt: 210, heading: 0.05, radius: 50, label: 'Ring 6 · final gate' },
];

// Deterministic clouds drifting at courier altitude.
export const CLOUDS = Array.from({ length: 46 }, (_, i) => ({
  x: (hash2(i, 7) - 0.5) * 9000,
  z: (hash2(i, 13) - 0.5) * 9000,
  alt: 620 + hash2(i, 21) * 520,
  size: 130 + hash2(i, 31) * 240,
}));

// Pine trees scattered on woodland tiles near the flight path.
export function treesNear(cx, cz, range) {
  const trees = [];
  const step = 130;
  for (let gx = Math.floor((cx - range) / step); gx <= Math.floor((cx + range) / step); gx++) {
    for (let gz = Math.floor((cz - range) / step); gz <= Math.floor((cz + range) / step); gz++) {
      const h = hash2(gx * 3, gz * 5);
      if (h < 0.72) continue;
      const x = gx * step + h * 80;
      const z = gz * step + hash2(gz, gx) * 80;
      if (Math.abs(x) < 190 && Math.abs(z) < 1000) continue; // keep the strip clear
      trees.push({ x, z, h: 17 + h * 15 });
    }
  }
  return trees;
}

export function onRunway(x, z) {
  return Math.abs(x) <= WORLD.runwayHalfWidth && Math.abs(z) <= WORLD.runwayHalfLength;
}
