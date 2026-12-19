// The little courier plane: throttle, bank and pitch discipline, fuel and
// damage. Speed is kept in knots for the instruments, position in metres.
import { PLANE, KT_TO_MS, clamp, wrapAngle } from './config.js';
import { terrainHeight, onRunway } from './world.js';

export function createPlane() {
  return {
    x: 0, z: -2600, alt: 320,          // south of the strip, lined up north
    heading: 0, pitch: 0, bank: 0,
    speedKt: 104, throttle: 0.62,
    fuel: PLANE.startFuel, damage: 0,
    verticalSpeed: 0, stalled: false,
    landed: false, crashed: false, gearDown: true,
  };
}

// Advance the flight model one step. input: {pitch, roll, throttleDelta}
// each in -1..1 (pitch +1 = pull back and climb, like a real stick).
export function updatePlane(p, input, dt) {
  if (p.landed || p.crashed) return;
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);

  // Controls bite harder with airspeed; near the stall they go mushy.
  const authority = clamp((p.speedKt - 34) / 70, 0.18, 1);
  const targetBank = input.roll * PLANE.maxBankRad * authority;
  p.bank += (targetBank - p.bank) * Math.min(1, dt * 3.2);
  const targetPitch = input.pitch * PLANE.maxPitchRad * authority;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.4);

  // Banked lift turns the plane; steeper and slower turns tighter.
  const speedMs = Math.max(12, p.speedKt * KT_TO_MS);
  p.heading = wrapAngle(p.heading + Math.tan(p.bank) * 9.81 / speedMs * dt);

  // Energy: throttle adds speed, climbing and drag take it away.
  const thrust = p.throttle * 21;
  const drag = 3.2 + (p.speedKt / 66) ** 2 * 3.3 + Math.abs(p.bank) * 5;
  const gravityAlongPath = Math.sin(p.pitch) * 17;
  p.speedKt = clamp(p.speedKt + (thrust - drag - gravityAlongPath) * dt, 26, PLANE.maxSpeedKt + 30);

  p.stalled = p.speedKt < PLANE.stallSpeedKt;
  let climb = Math.sin(p.pitch) * p.speedKt * KT_TO_MS;
  if (p.stalled) climb -= (PLANE.stallSpeedKt - p.speedKt) * 0.38; // nose drops, height bleeds
  if (p.fuel <= 0) climb -= 2.2;                                    // dead engine glide
  p.verticalSpeed = climb;
  p.alt += climb * dt;
  if (p.alt > 2400) { p.alt = 2400; p.pitch = Math.min(p.pitch, 0); }

  p.x += Math.sin(p.heading) * speedMs * dt;
  p.z += Math.cos(p.heading) * speedMs * dt;

  // Fuel burn rewards a gentle throttle hand.
  p.fuel = Math.max(0, p.fuel - PLANE.fuelBurnPerSecond * (0.12 + p.throttle ** 1.6) * dt);
  if (p.fuel <= 0) p.throttle = 0;

  // Ground contact: a gentle arrival on the strip is a landing, anything
  // else bends the airframe.
  const ground = terrainHeight(p.x, p.z);
  if (p.alt <= ground + 2) {
    const aligned = Math.abs(wrapAngle(p.heading)) < 0.22 || Math.abs(Math.abs(wrapAngle(p.heading)) - Math.PI) < 0.22;
    const gentle = p.verticalSpeed > -5.5 && p.speedKt < 102 && Math.abs(p.bank) < 0.32;
    if (onRunway(p.x, p.z) && aligned && gentle) {
      p.landed = true;
      p.alt = ground + 2;
      if (p.verticalSpeed < -2.6) p.damage = Math.min(100, p.damage + 14); // a firm arrival
    } else {
      p.crashed = true;
      p.damage = 100;
      p.alt = ground + 2;
    }
  }
}

// How the sortie ended, in words the result screen can show.
export function landingVerdict(p, ringsDone, ringsTotal) {
  if (p.crashed) return { title: 'Down in the valley', detail: 'The Emberwing is bent, but the pilot walks away. Fly the approach slower and flatter.' };
  if (!p.landed) return { title: 'Still airborne', detail: 'The courier run is not finished yet.' };
  if (ringsDone < ringsTotal) return { title: 'Landed, parcels undelivered', detail: `You touched down safely with ${ringsTotal - ringsDone} ring(s) still glowing. The valley keeps its secrets.` };
  if (p.damage > 20) return { title: 'Delivered, with a thump', detail: 'Every ring threaded and the strip found again — the mechanics will have words about that arrival.' };
  return { title: 'Perfect courier run', detail: 'Every ring threaded, a greased landing, and fuel to spare. The valley post flies again tomorrow.' };
}
