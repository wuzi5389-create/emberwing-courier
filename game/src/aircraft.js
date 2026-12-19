// The little courier plane: throttle, bank and pitch discipline, flaps,
// airbrake, valley wind with gusts, fuel and damage. Speed is kept in
// knots for the instruments, position in metres.
import { PLANE, WIND, KT_TO_MS, clamp, wrapAngle } from './config.js';
import { terrainHeight, onRunway } from './world.js';

export function createPlane() {
  return {
    x: 0, z: -2600, alt: 320,          // south of the strip, lined up north
    heading: 0, pitch: 0, bank: 0,
    speedKt: 104, throttle: 0.62,
    fuel: PLANE.startFuel, damage: 0,
    verticalSpeed: 0, stalled: false,
    landed: false, crashed: false, gearDown: true,
    flaps: false, airbrake: false, flapWarning: false,
    windKt: WIND.baseKt, gust: 0, time: 0,
    touchdown: '',                      // '', 'greased', 'firm', 'hard', 'rough field'
    distanceFlown: 0, maxAlt: 320,
  };
}

// Current wind strength in knots; gusts breathe slowly over the valley.
export function windStrengthKt(time) {
  const gust = Math.sin(time * Math.PI * 2 / WIND.gustPeriod)
    + 0.5 * Math.sin(time * 0.9 + 1.7);
  return Math.max(0, WIND.baseKt + gust * WIND.gustKt * 0.66);
}

// Advance the flight model one step.
// input: {pitch, roll, throttleDelta, rudder, brake, flaps} — axes in
// -1..1 (pitch +1 = pull back and climb, like a real stick), brake and
// flaps are held/toggled booleans owned by the caller.
export function updatePlane(p, input, dt) {
  if (p.landed || p.crashed) return;
  p.time += dt;
  p.flaps = !!input.flaps;
  p.airbrake = !!input.brake;
  p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt * 0.55, 0, 1);

  // Controls bite harder with airspeed; near the stall they go mushy.
  const stallKt = p.flaps ? PLANE.flapsStallSpeedKt : PLANE.stallSpeedKt;
  const authority = clamp((p.speedKt - 30) / 70, 0.18, 1);
  const targetBank = (input.roll || 0) * PLANE.maxBankRad * authority;
  p.bank += (targetBank - p.bank) * Math.min(1, dt * 3.2);
  const targetPitch = (input.pitch || 0) * PLANE.maxPitchRad * authority;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.4);

  // Stall buffet: the wings rock and complain before they let go.
  p.stalled = p.speedKt < stallKt;
  if (p.stalled) p.bank += Math.sin(p.time * 11) * 0.16 * dt * 4;

  // Banked lift turns the plane; steeper and slower turns tighter.
  // Rudder (Q/E) yaws gently for lining up on final.
  const speedMs = Math.max(12, p.speedKt * KT_TO_MS);
  p.heading = wrapAngle(p.heading
    + Math.tan(p.bank) * 9.81 / speedMs * dt
    + (input.rudder || 0) * 0.16 * authority * dt);

  // Energy: throttle adds speed; drag, climb, flaps and the airbrake
  // take it away. A near-empty tank makes the engine cough.
  const sputter = p.fuel > 0 && p.fuel < 8 ? 0.72 + 0.28 * Math.sin(p.time * 13) : 1;
  const thrust = p.throttle * 21 * sputter;
  let drag = 3.2 + (p.speedKt / 66) ** 2 * 3.3 + Math.abs(p.bank) * 5;
  if (p.flaps) drag += 4.6;
  if (p.airbrake) drag += 9.5;
  p.flapWarning = p.flaps && p.speedKt > PLANE.flapMaxSpeedKt;
  if (p.flapWarning) p.damage = Math.min(60, p.damage + dt * 0.8); // strained hinges
  const gravityAlongPath = Math.sin(p.pitch) * 17;
  p.speedKt = clamp(p.speedKt + (thrust - drag - gravityAlongPath) * dt, 24, PLANE.maxSpeedKt + 30);

  let climb = Math.sin(p.pitch) * p.speedKt * KT_TO_MS;
  if (p.flaps) climb += 0.6;                                   // flap lift
  if (p.stalled) climb -= (stallKt - p.speedKt) * 0.42;        // height bleeds
  if (p.fuel <= 0) climb -= 2.2;                               // dead engine glide
  // Ground effect: a cushion of air that floats a tidy flare.
  const ground = terrainHeight(p.x, p.z);
  const agl = p.alt - ground;
  if (agl < 26 && climb < 0) climb *= 0.62 + 0.38 * clamp(agl / 26, 0, 1);
  // Light thermal bumps over sun-warmed fields — but not in the flare,
  // where a random bubble would float a tidy landing past the strip.
  if (agl > 60) {
    climb += Math.sin(p.x * 0.004 + p.time * 0.7) * Math.cos(p.z * 0.003) * (agl < 420 ? 0.55 : 0.2);
  }
  p.verticalSpeed = climb;
  p.alt += climb * dt;
  p.maxAlt = Math.max(p.maxAlt, p.alt);
  if (p.alt > 2400) { p.alt = 2400; p.pitch = Math.min(p.pitch, 0); }

  // Airspeed along the heading, plus the wind pushing the whole valley.
  p.windKt = windStrengthKt(p.time);
  p.gust = p.windKt - WIND.baseKt;
  const windMs = p.windKt * KT_TO_MS;
  const vx = Math.sin(p.heading) * speedMs + Math.sin(WIND.towardHeading) * windMs;
  const vz = Math.cos(p.heading) * speedMs + Math.cos(WIND.towardHeading) * windMs;
  p.x += vx * dt;
  p.z += vz * dt;
  p.distanceFlown += Math.hypot(vx, vz) * dt;

  // Fuel burn rewards a gentle throttle hand.
  p.fuel = Math.max(0, p.fuel - PLANE.fuelBurnPerSecond * (0.12 + p.throttle ** 1.6) * dt);
  if (p.fuel <= 0) p.throttle = 0;

  // Ground contact: a gentle arrival on the strip is a landing, a very
  // gentle one on flat meadow is a rough-field arrival, anything else
  // bends the airframe.
  const groundNow = terrainHeight(p.x, p.z);
  if (p.alt <= groundNow + 2) {
    const aligned = Math.abs(wrapAngle(p.heading)) < 0.24
      || Math.abs(Math.abs(wrapAngle(p.heading)) - Math.PI) < 0.24;
    const sink = -p.verticalSpeed;
    const gentle = sink < 6.2 && p.speedKt < 108 && Math.abs(p.bank) < 0.34;
    p.alt = groundNow + 2;
    if (onRunway(p.x, p.z) && aligned && gentle) {
      p.landed = true;
      if (sink < 1.4 && p.speedKt < 88) p.touchdown = 'greased';
      else if (sink < 3.0) p.touchdown = 'firm';
      else { p.touchdown = 'hard'; p.damage = Math.min(100, p.damage + 16); }
      if (p.touchdown === 'firm') p.damage = Math.min(100, p.damage + 5);
    } else if (gentle && sink < 3.2 && p.speedKt < 82 && Math.abs(p.bank) < 0.2 && groundNow < 60) {
      p.landed = true;                       // down in a meadow, walking away
      p.touchdown = 'rough field';
      p.damage = Math.min(100, p.damage + 26);
    } else {
      p.crashed = true;
      p.touchdown = 'crashed';
      p.damage = 100;
    }
  }
}

// How the sortie ended, in words the result screen can show.
export function landingVerdict(p, ringsDone, ringsTotal) {
  if (p.crashed) return { title: 'Down in the valley', detail: 'The Emberwing is bent, but the pilot walks away. Fly the approach slower and flatter — flaps (F) and the airbrake (Space) help.' };
  if (!p.landed) return { title: 'Still airborne', detail: 'The courier run is not finished yet.' };
  if (p.touchdown === 'rough field') return { title: 'Down in a meadow', detail: 'A safe arrival, just not on the strip. The farmers will tow her home by tractor.' };
  if (ringsDone < ringsTotal) return { title: 'Landed, parcels undelivered', detail: `You touched down safely with ${ringsTotal - ringsDone} ring(s) still glowing. The valley keeps its secrets.` };
  if (p.touchdown === 'greased') return { title: 'Perfect courier run', detail: 'Every ring threaded and a greased landing — the wheels barely whispered. The valley post flies again tomorrow.' };
  if (p.damage > 20) return { title: 'Delivered, with a thump', detail: 'Every ring threaded and the strip found again — the mechanics will have words about that arrival.' };
  return { title: 'Delivered safe and sound', detail: 'Every ring threaded, the strip found again, and fuel to spare. A proper day\'s courier work.' };
}
