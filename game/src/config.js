// Emberwing Courier: shared tuning constants for the flight model and world.
export const WORLD = {
  runwayHalfWidth: 26,          // metres either side of the centreline
  runwayHalfLength: 620,        // metres either side of the threshold midpoint
  fieldSize: 260,               // patchwork field tile size in metres
  viewDistance: 5200,           // terrain drawn this far ahead
  ceiling: 2400,                // soft altitude ceiling in metres
};

export const PLANE = {
  stallSpeedKt: 52,
  cruiseSpeedKt: 118,
  maxSpeedKt: 178,
  maxBankRad: 1.05,
  maxPitchRad: 0.42,
  startFuel: 100,
  fuelBurnPerSecond: 0.55,      // at full throttle; idle sips far less
};

export const KT_TO_MS = 0.514444;
export const M_TO_FT = 3.28084;

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
// Deterministic hash so the countryside is the same on every flight.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
