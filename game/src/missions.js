// The courier mission: thread every glowing ring in order, scoop up any
// lost golden parcels you fancy, then bring the Emberwing home to the
// strip before the fuel runs dry. Centred, swift rings build a combo.
import { SCORING, bearingTo, angleDelta } from './config.js';
import { RINGS, PARCELS, PARCEL_RADIUS } from './world.js';

export function createMission() {
  return {
    nextRing: 0,
    ringsDone: 0,
    score: 0,
    time: 0,
    message: 'Thread Ring 1 over the strip',
    messageTimer: 5,
    finished: false,
    combo: 0,                 // consecutive rings without a long pause
    bestCombo: 0,
    lastRingAt: 0,
    lastGrade: '',            // PERFECT / GREAT / GOOD for the HUD popup
    gradeTimer: 0,
    gradePoints: 0,
    parcels: PARCELS.map(() => false),
    parcelsDone: 0,
    perfectRings: 0,
    breakdown: null,          // filled in at the end for the result screen
    stars: 0,
  };
}

// Crossing test that also reports how centred the pass was (0 = dead
// centre, 1 = just inside the rim), or null when the ring was missed.
function ringCrossing(plane, ring, prev) {
  const fx = Math.sin(ring.heading), fz = Math.cos(ring.heading);
  const before = (prev.x - ring.x) * fx + (prev.z - ring.z) * fz;
  const after = (plane.x - ring.x) * fx + (plane.z - ring.z) * fz;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return null;
  const t = before / (before - after);
  const crossX = prev.x + (plane.x - prev.x) * t;
  const crossZ = prev.z + (plane.z - prev.z) * t;
  const crossAlt = prev.alt + (plane.alt - prev.alt) * t;
  const lateral = Math.hypot(crossX - ring.x, crossZ - ring.z);
  const offset = Math.hypot(lateral, crossAlt - ring.alt);
  return offset < ring.radius ? offset / ring.radius : null;
}

export function updateMission(mission, plane, prev, dt) {
  if (mission.finished) return;
  mission.time += dt;
  mission.messageTimer = Math.max(0, mission.messageTimer - dt);
  mission.gradeTimer = Math.max(0, mission.gradeTimer - dt);
  // A combo cools off if you dawdle between rings.
  if (mission.combo > 0 && mission.time - mission.lastRingAt > SCORING.swiftRingSeconds) {
    mission.combo = 0;
  }

  if (mission.nextRing < RINGS.length) {
    const ring = RINGS[mission.nextRing];
    const centred = ringCrossing(plane, ring, prev);
    if (centred !== null) {
      const swift = mission.ringsDone === 0
        || mission.time - mission.lastRingAt <= SCORING.swiftRingSeconds;
      mission.combo = swift ? mission.combo + 1 : 1;
      mission.bestCombo = Math.max(mission.bestCombo, mission.combo);
      mission.lastRingAt = mission.time;
      let grade, base;
      if (centred < 0.28) { grade = 'PERFECT'; base = SCORING.ringPerfect; mission.perfectRings += 1; }
      else if (centred < 0.58) { grade = 'GREAT'; base = SCORING.ringGreat; }
      else { grade = 'GOOD'; base = SCORING.ringGood; }
      const points = base + (mission.combo - 1) * SCORING.comboStep
        + (swift && mission.ringsDone > 0 ? SCORING.swiftRingBonus : 0);
      mission.score += points;
      mission.lastGrade = grade;
      mission.gradePoints = points;
      mission.gradeTimer = 2.2;
      mission.ringsDone += 1;
      mission.nextRing += 1;
      mission.message = mission.nextRing < RINGS.length
        ? `${ring.label} threaded! Next: ${RINGS[mission.nextRing].label}`
        : 'All rings threaded — bring her home to the strip';
      mission.messageTimer = 4;
    }
  }

  // Golden parcels: optional pickups bobbing just off the racing line.
  PARCELS.forEach((parcel, i) => {
    if (mission.parcels[i]) return;
    const d = Math.hypot(plane.x - parcel.x, plane.z - parcel.z, plane.alt - parcel.alt);
    if (d < PARCEL_RADIUS) {
      mission.parcels[i] = true;
      mission.parcelsDone += 1;
      mission.score += SCORING.parcel;
      mission.lastGrade = 'PARCEL +90';
      mission.gradePoints = SCORING.parcel;
      mission.gradeTimer = 2.2;
      mission.message = `Golden ${parcel.label} scooped up! (${mission.parcelsDone}/${PARCELS.length})`;
      mission.messageTimer = 3.5;
    }
  });

  if (plane.landed || plane.crashed) {
    mission.finished = true;
    const breakdown = {
      rings: mission.score, landing: 0, fuel: 0, hull: 0, time: 0, allRings: 0,
    };
    if (plane.landed) {
      breakdown.landing = SCORING.landingBase;
      breakdown.fuel = Math.round(plane.fuel * 2);
      breakdown.hull = Math.round(Math.max(0, 100 - plane.damage));
      breakdown.time = Math.max(0, Math.round(420 - mission.time));
      if (mission.ringsDone === RINGS.length) breakdown.allRings = SCORING.allRingsBonus;
      if (plane.touchdown === 'greased') breakdown.landing += 120;
      if (plane.touchdown === 'rough field') breakdown.landing = 60;
      mission.score += breakdown.landing + breakdown.fuel + breakdown.hull
        + breakdown.time + breakdown.allRings;
    }
    mission.breakdown = breakdown;
    // Stars: one for landing, one for every ring, one for a tidy sortie.
    mission.stars = 0;
    if (plane.landed) mission.stars += 1;
    if (plane.landed && mission.ringsDone === RINGS.length) mission.stars += 1;
    if (plane.landed && mission.ringsDone === RINGS.length
      && plane.damage < 25 && mission.parcelsDone >= 3) mission.stars += 1;
  }
}

export function objectiveText(mission) {
  if (mission.finished) return 'Sortie complete';
  if (mission.nextRing < RINGS.length) return `Objective: ${RINGS[mission.nextRing].label}`;
  return 'Objective: land on the runway';
}

// Where the pilot should point the nose next, and how far away it is.
// After the last ring the target is the runway threshold.
export function objectiveTarget(mission, plane) {
  const target = mission.nextRing < RINGS.length
    ? RINGS[mission.nextRing]
    : { x: 0, z: -420, alt: 60, label: 'runway' };
  const dx = target.x - plane.x, dz = target.z - plane.z;
  return {
    ...target,
    distance: Math.hypot(dx, dz),
    altDelta: target.alt - plane.alt,
    bearing: bearingTo(plane.x, plane.z, target.x, target.z),
    relativeBearing: angleDelta(plane.heading, bearingTo(plane.x, plane.z, target.x, target.z)),
  };
}
