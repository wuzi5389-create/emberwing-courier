// The valley Emberwing Courier flies over: patchwork fields, a winding
// river and road, pine woods, villages, wind turbines, snow-topped hills,
// one grass-strip runway, the courier rings and lost golden parcels.
import { WORLD, hash2, clamp, smoothstep } from './config.js';

// The river bends through the valley; its centreline x at a given z.
export function riverX(z) {
  return 950 + Math.sin(z * 0.00045) * 520 + Math.sin(z * 0.0016) * 120;
}
// The valley road keeps to the west bank, serving the villages.
export function roadX(z) {
  return -620 + Math.sin(z * 0.0006) * 340 + Math.sin(z * 0.0019) * 90;
}

// Rolling ground, flattened around the runway so landings are fair, and
// rising into valley walls far from the strip.
export function terrainHeight(x, z) {
  const hills = Math.sin(x * 0.00035) * Math.cos(z * 0.0003) * 90
    + Math.sin((x + z) * 0.0009) * 34
    + Math.sin(x * 0.0017 - z * 0.0013) * 13;
  const distRunway = Math.hypot(Math.max(0, Math.abs(x) - 220), Math.max(0, Math.abs(z) - 900));
  const flatten = smoothstep(0, 900, distRunway);
  const rim = clamp((Math.hypot(x, z) - 4200) / 2600, 0, 1) * 620; // valley walls
  // The river carves a shallow bed so bridges and banks read from the air.
  const riverDip = (1 - smoothstep(60, 300, Math.abs(x - riverX(z)))) * 14 * flatten;
  return Math.max(0, hills * flatten + rim - riverDip);
}

const FIELD_COLOURS = [
  '#7fae4c', '#93bc57', '#c9b458', '#a8c46a', '#6d9c46',
  '#d9c06a', '#86b25a', '#b5a04e', '#79a854', '#9fbf62',
  '#8a6f4d',   // ploughed earth
  '#a58fc0',   // a lavender field, rare and unmistakable
];

// Colour of one patchwork field tile, or river blue / woodland green.
export function fieldColour(tileX, tileZ) {
  const cx = (tileX + 0.5) * WORLD.fieldSize;
  const cz = (tileZ + 0.5) * WORLD.fieldSize;
  if (Math.abs(cx - riverX(cz)) < 130) return '#4a90c2';
  const h = hash2(tileX, tileZ);
  if (h > 0.86) return '#4e7d3a'; // a copse of pines
  if (h > 0.83) return FIELD_COLOURS[11];
  if (h > 0.78) return FIELD_COLOURS[10];
  return FIELD_COLOURS[Math.floor(h * 10) % 10];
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
// Early rings are generous; the final gate asks for a tidy approach.
export const RINGS = [
  { x: 0, z: 1500, alt: 260, heading: 0, radius: 68, label: 'Ring 1 · over the strip' },
  { x: 760, z: 2350, alt: 340, heading: 0.7, radius: 64, label: 'Ring 2 · river bend' },
  { x: 1500, z: 1650, alt: 430, heading: 2.2, radius: 60, label: 'Ring 3 · pine copse' },
  { x: 1150, z: 420, alt: 360, heading: 3.0, radius: 58, label: 'Ring 4 · downwind leg' },
  { x: 240, z: -520, alt: 280, heading: -2.6, radius: 56, label: 'Ring 5 · base turn' },
  { x: -60, z: -1250, alt: 178, heading: 0.05, radius: 54, label: 'Ring 6 · final gate' },
];

// Lost golden parcels bobbing under little parachutes, just off the racing
// line. Optional, worth points, and a good excuse for a detour.
export const PARCELS = [
  { x: 330, z: 1980, alt: 315, label: 'river parcel' },
  { x: 1280, z: 2150, alt: 470, label: 'copse parcel' },
  { x: 1620, z: 900, alt: 520, label: 'ridge parcel' },
  { x: 720, z: 60, alt: 330, label: 'meadow parcel' },
  { x: -260, z: -820, alt: 255, label: 'village parcel' },
  { x: -520, z: 620, alt: 380, label: 'road parcel' },
];
export const PARCEL_RADIUS = 62;

// Villages: a church spire and a scatter of cottages along the road.
export const VILLAGES = [
  { x: -700, z: 1750, name: 'Millbrook', houses: 16, seed: 3 },
  { x: -430, z: -980, name: 'Lower Field', houses: 12, seed: 11 },
  { x: 1980, z: 350, name: 'Eastbank', houses: 13, seed: 23 },
  { x: 420, z: 3050, name: 'North Ford', houses: 10, seed: 37 },
];

// Wind turbines on the eastern ridge; blades turn in the valley breeze.
export const TURBINES = [
  { x: 2050, z: 1250 }, { x: 2280, z: 760 }, { x: 1980, z: 180 },
  { x: -1850, z: 2350 }, { x: -2150, z: 1750 },
];

// Bridges where the road hops the river (z of each crossing).
export const BRIDGES = [2680, 240, -1850];

// The windsock beside the apron; renderers point it with the wind.
export const WINDSOCK = { x: 96, z: -320 };

// Deterministic clouds drifting at courier altitude.
export const CLOUDS = Array.from({ length: 52 }, (_, i) => ({
  x: (hash2(i, 7) - 0.5) * 9000,
  z: (hash2(i, 13) - 0.5) * 9000,
  alt: 620 + hash2(i, 21) * 520,
  size: 130 + hash2(i, 31) * 240,
}));

// A loose flock that crosses the valley; offset by time in the renderer.
export const BIRDS = Array.from({ length: 9 }, (_, i) => ({
  dx: (i % 3 - 1) * 46 + hash2(i, 41) * 18,
  dz: -Math.floor(i / 3) * 58,
  dalt: hash2(i, 43) * 22,
  phase: hash2(i, 47) * Math.PI * 2,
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
      if (Math.abs(x - riverX(z)) < 120) continue;            // nor in the river
      trees.push({ x, z, h: 17 + h * 15, round: h > 0.9 });
    }
  }
  return trees;
}

// Cottages for one village, laid out deterministically around its green.
export function villageHouses(village) {
  const houses = [];
  for (let i = 0; i < village.houses; i++) {
    const a = hash2(village.seed, i) * Math.PI * 2;
    const r = 40 + hash2(i, village.seed) * 190;
    houses.push({
      x: village.x + Math.cos(a) * r,
      z: village.z + Math.sin(a) * r * 0.8,
      w: 20 + hash2(i, 5) * 16,
      h: 11 + hash2(i, 9) * 9,
      roof: ['#9c4a32', '#7c4634', '#5d6d7a', '#a05f44'][i % 4],
      wall: ['#f0e4c8', '#e8d8b8', '#f4efe2', '#e2cfae'][i % 4],
    });
  }
  return houses;
}

export function onRunway(x, z) {
  return Math.abs(x) <= WORLD.runwayHalfWidth && Math.abs(z) <= WORLD.runwayHalfLength;
}
// Near enough to the strip that a gentle arrival counts as "home".
export function nearRunway(x, z, margin = 260) {
  return Math.abs(x) <= WORLD.runwayHalfWidth + margin
    && Math.abs(z) <= WORLD.runwayHalfLength + margin;
}
