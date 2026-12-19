// Emberwing Courier entry point: game states, the frame loop and the
// deterministic ?shot= scenes used for the entry screenshots.
import { createPlane, updatePlane, landingVerdict } from './aircraft.js';
import { createInput } from './input.js';
import { createMission, updateMission } from './missions.js';
import { makeCamera, drawSky, drawTerrain, drawRings, drawClouds, drawAircraft } from './render.js';
import { drawHud, drawTitle, drawResult, drawPaused } from './hud.js';
import { RINGS } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);

let width = 0, height = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  width = innerWidth; height = innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
}
addEventListener('resize', resize);
resize();

let plane = createPlane();
let mission = createMission();
let state = 'title'; // title | flying | paused | ended
let time = 0;
let aircraftScale = 1;

// Screenshot scenes: the real game, posed mid-sortie so each frame shows
// terrain, rings or runway, the aircraft and lit instruments together.
const SHOTS = {
  1: { // Cover: chase view toward Ring 1, runway and river below.
    plane: { x: -120, z: 420, alt: 300, heading: 0.1, pitch: 0.03, bank: -0.18, speedKt: 112, throttle: 0.66, fuel: 88 },
    nextRing: 0, score: 0, scale: 1,
  },
  2: { // Final approach: low over the threshold, gear down, rings done.
    plane: { x: 26, z: -1080, alt: 118, heading: -0.02, pitch: -0.05, bank: 0.06, speedKt: 78, throttle: 0.34, fuel: 41 },
    nextRing: RINGS.length, score: 1180, scale: 1.08,
  },
  3: { // High over the valley: snow hills, clouds, banked toward Ring 3.
    plane: { x: 980, z: 1180, alt: 760, heading: 0.85, pitch: 0.06, bank: 0.52, speedKt: 126, throttle: 0.78, fuel: 67 },
    nextRing: 2, score: 460, scale: 0.94,
  },
  4: { // Low pass along the river bend, instruments lit, ring ahead.
    plane: { x: 560, z: 1980, alt: 330, heading: 0.62, pitch: 0.02, bank: -0.34, speedKt: 108, throttle: 0.6, fuel: 74 },
    nextRing: 1, score: 210, scale: 1.16,
  },
};

function applyShot(name) {
  const shot = SHOTS[name];
  if (!shot) return false;
  plane = { ...createPlane(), ...shot.plane, verticalSpeed: 1.6, gearDown: true };
  mission = createMission();
  mission.nextRing = shot.nextRing;
  mission.ringsDone = shot.nextRing;
  mission.score = shot.score;
  mission.time = 96;
  mission.message = '';
  mission.messageTimer = 0;
  aircraftScale = shot.scale;
  state = 'flying';
  time = 12.4; // fixed propeller and ring pulse for a repeatable frame
  return true;
}

const shotParam = new URLSearchParams(location.search).get('shot');
const shotMode = shotParam ? applyShot(shotParam) : false;

function restart() {
  plane = createPlane();
  mission = createMission();
  aircraftScale = 1;
  state = 'flying';
  status.textContent = 'New courier sortie started. Thread Ring 1 over the strip.';
}

canvas.addEventListener('pointerdown', () => {
  if (state === 'title') restart();
});

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (!shotMode) {
    if (state === 'title' && (input.consume('Enter') || input.consume('Space'))) restart();
    if ((state === 'flying' || state === 'paused') && input.consume('KeyP')) {
      state = state === 'flying' ? 'paused' : 'flying';
    }
    if (state !== 'title' && input.consume('KeyR')) restart();
  }

  if (state === 'flying' && !shotMode) {
    time += dt;
    const prev = { x: plane.x, z: plane.z, alt: plane.alt };
    updatePlane(plane, input.read(width, height), dt);
    updateMission(mission, plane, prev, dt);
    if (mission.finished) {
      state = 'ended';
      status.textContent = landingVerdict(plane, mission.ringsDone, RINGS.length).title;
    }
  } else if (state === 'title') {
    time += dt;
    // Gentle title flypast over the valley behind the menu.
    plane.heading = Math.sin(time * 0.07) * 0.5;
    plane.bank = Math.cos(time * 0.07) * 0.22;
    plane.x = Math.sin(time * 0.045) * 500;
    plane.z = 900 + Math.cos(time * 0.045) * 500;
    plane.alt = 430 + Math.sin(time * 0.3) * 26;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cam = makeCamera(plane, width, height);
  drawSky(ctx, cam, time);
  drawTerrain(ctx, cam, plane);
  drawRings(ctx, cam, mission, time);
  drawClouds(ctx, cam, time);
  drawAircraft(ctx, plane, width, height, time, aircraftScale);
  if (state !== 'title') drawHud(ctx, plane, mission, width, height);
  if (state === 'title') drawTitle(ctx, width, height, time);
  if (state === 'paused') drawPaused(ctx, width, height);
  if (state === 'ended') {
    drawResult(ctx, plane, mission,
      landingVerdict(plane, mission.ringsDone, RINGS.length), width, height);
  }
}
requestAnimationFrame(frame);
