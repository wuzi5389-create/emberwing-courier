// The courier mission: thread every glowing ring in order, then bring
// the Emberwing home to the strip before the fuel runs dry.
import { RINGS } from './world.js';

export function createMission() {
  return {
    nextRing: 0,
    ringsDone: 0,
    score: 0,
    time: 0,
    message: 'Thread Ring 1 over the strip',
    messageTimer: 5,
    finished: false,
  };
}

function ringPassed(plane, ring, prev) {
  // Signed distance along the ring's facing direction, before and after.
  const fx = Math.sin(ring.heading), fz = Math.cos(ring.heading);
  const before = (prev.x - ring.x) * fx + (prev.z - ring.z) * fz;
  const after = (plane.x - ring.x) * fx + (plane.z - ring.z) * fz;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return false;
  const t = before / (before - after);
  const crossX = prev.x + (plane.x - prev.x) * t;
  const crossZ = prev.z + (plane.z - prev.z) * t;
  const crossAlt = prev.alt + (plane.alt - prev.alt) * t;
  const lateral = Math.hypot(crossX - ring.x, crossZ - ring.z);
  return Math.hypot(lateral, crossAlt - ring.alt) < ring.radius;
}

export function updateMission(mission, plane, prev, dt) {
  if (mission.finished) return;
  mission.time += dt;
  mission.messageTimer = Math.max(0, mission.messageTimer - dt);

  if (mission.nextRing < RINGS.length) {
    const ring = RINGS[mission.nextRing];
    if (ringPassed(plane, ring, prev)) {
      mission.ringsDone += 1;
      mission.nextRing += 1;
      const centred = Math.max(0, 40 - Math.abs(plane.alt - ring.alt) * 0.4);
      mission.score += 100 + Math.round(centred);
      mission.message = mission.nextRing < RINGS.length
        ? `${ring.label} threaded! Next: ${RINGS[mission.nextRing].label}`
        : 'All rings threaded — bring her home to the strip';
      mission.messageTimer = 4;
    }
  }

  if (plane.landed || plane.crashed) {
    mission.finished = true;
    if (plane.landed) {
      mission.score += 150 + Math.round(plane.fuel * 2) - Math.round(plane.damage);
      if (mission.ringsDone === RINGS.length) mission.score += 250;
    }
  }
}

export function objectiveText(mission) {
  if (mission.finished) return 'Sortie complete';
  if (mission.nextRing < RINGS.length) return `Objective: ${RINGS[mission.nextRing].label}`;
  return 'Objective: land on the runway';
}
