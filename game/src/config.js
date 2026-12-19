// Emberwing Courier: shared tuning constants for the flight model and world.
export const WORLD = {
  runwayHalfWidth: 26,          // metres either side of the centreline
  runwayHalfLength: 780,        // metres either side of the threshold midpoint;
                                // a generous strip so the final gate's height
                                // can be traded for a tidy touchdown
  fieldSize: 260,               // patchwork field tile size in metres
  viewDistance: 5200,           // terrain drawn this far ahead
  ceiling: 2400,                // soft altitude ceiling in metres
};

export const PLANE = {
  stallSpeedKt: 52,
  flapsStallSpeedKt: 41,        // full flap buys a slower, steeper approach
  flapMaxSpeedKt: 112,          // above this the flaps complain loudly
  cruiseSpeedKt: 118,
  maxSpeedKt: 178,
  maxBankRad: 1.05,
  maxPitchRad: 0.42,
  startFuel: 100,
  fuelBurnPerSecond: 0.36,      // at full throttle; idle sips far less.
                                // Sized so a full ring tour + landing fits
                                // in one tank with a little to spare.
};

// A steady valley breeze out of the north-west, with slow gusts on top.
// heading is where the wind blows *toward*, in radians (0 = north).
export const WIND = {
  towardHeading: 2.55,          // blowing toward the south-east
  baseKt: 7,
  gustKt: 5,
  gustPeriod: 17,               // seconds per gust cycle
};

// Scoring knobs, kept together so the mission and HUD agree.
export const SCORING = {
  ringPerfect: 220,
  ringGreat: 160,
  ringGood: 110,
  comboStep: 30,                // extra points per link in the streak
  parcel: 90,
  swiftRingSeconds: 50,         // beat this between rings for a time bonus
  swiftRingBonus: 60,
  landingBase: 180,
  allRingsBonus: 300,
};

export const KT_TO_MS = 0.514444;
export const M_TO_FT = 3.28084;

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
// Signed smallest turn from angle a to angle b, in radians.
export function angleDelta(a, b) { return wrapAngle(b - a); }
// Bearing (radians, 0 = north, clockwise) from one world point to another.
export function bearingTo(x0, z0, x1, z1) { return Math.atan2(x1 - x0, z1 - z0); }
export function formatClock(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function formatDistance(metres) {
  return metres < 950 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;
}
// Deterministic hash so the countryside is the same on every flight.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
