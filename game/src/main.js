// Emberwing Courier entry point: game states, camera views, particles,
// sound, the frame loop and the deterministic ?shot= scenes used for the
// entry screenshots.
import { createPlane, updatePlane, landingVerdict } from './aircraft.js';
import { createInput } from './input.js';
import { createMission, updateMission } from './missions.js';
import {
  makeCamera, drawSky, drawTerrain, drawGroundShadow, drawRings,
  drawParcels, drawClouds, drawTrail, drawParticles, drawSpeedLines,
  drawAircraft,
} from './render.js';
import { drawHud, drawTitle, drawResult, drawPaused } from './hud.js';
import { createAudio } from './audio.js';
import { RINGS, PARCELS } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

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
let particles = [];
let trail = [];
let shake = 0;
let exhaustAcc = 0;
let stallHornAt = 0;

const VIEWS = [
  { name: 'CHASE', zoom: 1, scale: 1 },
  { name: 'CLOSE', zoom: 1.45, scale: 1.28 },
  { name: 'WIDE', zoom: 0.72, scale: 0.76 },
  { name: 'COCKPIT', zoom: 1.18, scale: 0 },
];
let viewIndex = 0;

let best = 0;
try { best = Number(localStorage.getItem('emberwing-best')) || 0; } catch { best = 0; }
function saveBest() {
  if (mission.score > best) {
    best = mission.score;
    try { localStorage.setItem('emberwing-best', String(best)); } catch { /* private mode */ }
  }
}

// Screenshot scenes: the real game, posed mid-sortie so each frame shows
// terrain, rings or runway, the aircraft and lit instruments together.
const SHOTS = {
  1: { // Cover: chase view toward Ring 1, runway and river below.
    plane: { x: -120, z: 420, alt: 300, heading: 0.1, pitch: 0.03, bank: -0.18, speedKt: 112, throttle: 0.66, fuel: 88 },
    nextRing: 0, score: 0, scale: 1, combo: 0, parcels: 0,
  },
  2: { // Final approach: low over the threshold, flaps down, rings done.
    plane: { x: 26, z: -1080, alt: 118, heading: -0.02, pitch: -0.05, bank: 0.06, speedKt: 74, throttle: 0.34, fuel: 41, flaps: true },
    nextRing: RINGS.length, score: 1640, scale: 1.08, combo: 6, parcels: 4,
  },
  3: { // High over the valley: snow hills, clouds, banked toward Ring 3.
    plane: { x: 980, z: 1180, alt: 760, heading: 0.85, pitch: 0.06, bank: 0.52, speedKt: 126, throttle: 0.78, fuel: 67 },
    nextRing: 2, score: 620, scale: 0.94, combo: 3, parcels: 1,
    grade: 'GREAT', gradePoints: 220,
  },
  4: { // Low pass along the river bend, instruments lit, ring ahead.
    plane: { x: 560, z: 1980, alt: 330, heading: 0.62, pitch: 0.02, bank: -0.34, speedKt: 108, throttle: 0.6, fuel: 74 },
    nextRing: 1, score: 310, scale: 1.16, combo: 2, parcels: 2,
  },
};

function applyShot(name) {
  const shot = SHOTS[name];
  if (!shot) return false;
  plane = { ...createPlane(), ...shot.plane, verticalSpeed: 1.6, gearDown: true, windKt: 9 };
  mission = createMission();
  mission.nextRing = shot.nextRing;
  mission.ringsDone = shot.nextRing;
  mission.score = shot.score;
  mission.combo = shot.combo || 0;
  mission.bestCombo = shot.combo || 0;
  mission.parcelsDone = shot.parcels || 0;
  mission.parcels = PARCELS.map((_, i) => i < (shot.parcels || 0));
  mission.perfectRings = Math.min(2, shot.nextRing);
  if (shot.grade) {
    mission.lastGrade = shot.grade;
    mission.gradePoints = shot.gradePoints;
    mission.gradeTimer = 2;
  }
  mission.time = 96;
  mission.message = '';
  mission.messageTimer = 0;
  aircraftScale = shot.scale;
  viewIndex = 0;
  // A short, fixed vapour trail so the frame reads as motion.
  trail = Array.from({ length: 26 }, (_, i) => ({
    x: plane.x - Math.sin(plane.heading) * (26 - i) * 15,
    z: plane.z - Math.cos(plane.heading) * (26 - i) * 15,
    alt: plane.alt - (26 - i) * 0.5,
  }));
  particles = [];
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
  particles = [];
  trail = [];
  shake = 0;
  state = 'flying';
  audio.start();
  status.textContent = 'New courier sortie started. Thread Ring 1 over the strip.';
}

canvas.addEventListener('pointerdown', () => {
  if (state === 'title' && !shotMode) restart();
});

function burst(x, alt, z, colours, count, speed, size, life) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    particles.push({
      x, alt, z,
      vx: Math.cos(a) * v, vz: Math.sin(a) * v,
      valt: (Math.random() - 0.25) * speed * 0.8,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      size: size * (0.6 + Math.random() * 0.9),
      colour: colours[i % colours.length],
    });
  }
  if (particles.length > 420) particles.splice(0, particles.length - 420);
}

function updateParticles(dt) {
  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.z += p.vz * dt; p.alt += p.valt * dt;
    p.valt -= 14 * dt;                 // confetti and dust settle
    p.vx *= 1 - dt * 1.4; p.vz *= 1 - dt * 1.4;
  }
  particles = particles.filter((p) => p.life > 0);
}

// A simple cockpit frame for the COCKPIT view: pillars, coaming, nose.
function drawCockpit() {
  ctx.fillStyle = 'rgba(24,32,40,0.92)';
  ctx.beginPath();
  ctx.moveTo(0, height); ctx.lineTo(0, height * 0.72);
  ctx.quadraticCurveTo(width * 0.5, height * 0.6, width, height * 0.72);
  ctx.lineTo(width, height); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c85a1e';
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.74, width * 0.09, height * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(140,255,205,0.8)';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(width / 2 + i * width * 0.055, height * 0.86, Math.min(26, width * 0.02), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(24,32,40,0.9)';
  ctx.lineWidth = Math.max(10, width * 0.018);
  ctx.beginPath(); ctx.moveTo(width * 0.06, height); ctx.lineTo(width * 0.16, height * 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(width * 0.94, height); ctx.lineTo(width * 0.84, height * 0.3); ctx.stroke();
  // Gunsight-style centre mark so the nose has a reference.
  ctx.strokeStyle = 'rgba(255,196,64,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(width / 2, height * 0.46, 16, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width / 2 - 26, height * 0.46); ctx.lineTo(width / 2 - 8, height * 0.46);
  ctx.moveTo(width / 2 + 8, height * 0.46); ctx.lineTo(width / 2 + 26, height * 0.46);
  ctx.stroke();
}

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
    if (state === 'ended' && input.consume('Enter')) restart();
    if (state !== 'title' && input.consume('KeyR')) restart();
    if (state === 'flying' && input.consume('KeyF')) {
      plane.flaps = !plane.flaps;
      status.textContent = plane.flaps ? 'Flaps down.' : 'Flaps up.';
    }
    if (input.consume('KeyC')) viewIndex = (viewIndex + 1) % VIEWS.length;
    if (input.consume('KeyM')) {
      audio.start();
      status.textContent = audio.toggleMute() ? 'Sound muted.' : 'Sound on.';
    }
  }

  if (state === 'flying' && !shotMode) {
    time += dt;
    const prev = { x: plane.x, z: plane.z, alt: plane.alt };
    const prevRings = mission.ringsDone;
    const prevParcels = mission.parcelsDone;
    const prevParcelFlags = [...mission.parcels];
    const controls = input.read(width, height);
    updatePlane(plane, { ...controls, flaps: plane.flaps }, dt);
    updateMission(mission, plane, prev, dt);

    if (mission.ringsDone > prevRings) {
      const ring = RINGS[mission.ringsDone - 1];
      burst(ring.x, ring.alt, ring.z,
        mission.lastGrade === 'PERFECT' ? ['#ffe9a3', '#ffc440', '#ffffff'] : ['#ffc440', '#57e389', '#fff3d6'],
        mission.lastGrade === 'PERFECT' ? 46 : 30, 26, 5.5, 1.15);
      audio.chime(mission.lastGrade === 'PERFECT' ? 'perfect' : 'ring');
      shake = Math.max(shake, mission.lastGrade === 'PERFECT' ? 2.4 : 1.2);
      status.textContent = mission.message;
    }
    if (mission.parcelsDone > prevParcels) {
      const i = mission.parcels.findIndex((done, idx) => done && !prevParcelFlags[idx]);
      if (i >= 0) burst(PARCELS[i].x, PARCELS[i].alt, PARCELS[i].z,
        ['#f2b53a', '#ffe9a3', '#ff8a3d'], 30, 18, 5, 1);
      audio.chime('parcel');
      status.textContent = mission.message;
    }
    if (plane.stalled) {
      shake = Math.max(shake, 1.6);
      if (time - stallHornAt > 1.1) { audio.stallHorn(true); stallHornAt = time; }
    }
    // Exhaust puffs trail behind a working engine.
    exhaustAcc += dt * (plane.throttle > 0.25 && plane.fuel > 0 ? 16 : 0);
    while (exhaustAcc > 1) {
      exhaustAcc -= 1;
      particles.push({
        x: plane.x - Math.sin(plane.heading) * 9 + (Math.random() - 0.5) * 3,
        z: plane.z - Math.cos(plane.heading) * 9 + (Math.random() - 0.5) * 3,
        alt: plane.alt - 1,
        vx: -Math.sin(plane.heading) * 7, vz: -Math.cos(plane.heading) * 7,
        valt: 1.2, life: 0.85, maxLife: 0.85, size: 3.4,
        colour: 'rgba(235,240,245,0.75)',
      });
    }
    // Vapour trail, sampled a few times a second.
    if (!trail.length || Math.hypot(plane.x - trail[trail.length - 1].x,
      plane.z - trail[trail.length - 1].z) > 16) {
      trail.push({ x: plane.x, z: plane.z, alt: plane.alt });
      if (trail.length > 42) trail.shift();
    }
    updateParticles(dt);
    shake = Math.max(0, shake - dt * 7);

    if (mission.finished) {
      state = 'ended';
      saveBest();
      audio.thud(plane.crashed || plane.touchdown === 'hard');
      burst(plane.x, plane.alt + 3, plane.z,
        plane.crashed ? ['#8a8f96', '#c94f26', '#555b63'] : ['#e8dcc0', '#cbb98a', '#ffffff'],
        plane.crashed ? 60 : 36, plane.crashed ? 30 : 16, 6, 1.4);
      shake = plane.crashed ? 7 : 2.6;
      status.textContent = landingVerdict(plane, mission.ringsDone, RINGS.length).title;
    }
  } else if (state === 'title') {
    time += dt;
    // Gentle title flypast over the valley behind the menu.
    plane.heading = Math.sin(time * 0.07) * 0.5;
    plane.bank = Math.cos(time * 0.07) * 0.22;
    plane.pitch = 0.03;
    plane.x = Math.sin(time * 0.045) * 500;
    plane.z = 900 + Math.cos(time * 0.045) * 500;
    plane.alt = 430 + Math.sin(time * 0.3) * 26;
    plane.speedKt = 112;
    plane.throttle = 0.66;
    plane.windKt = 8;
    updateParticles(dt);
  } else if (state === 'ended' && !shotMode) {
    time += dt;
    updateParticles(dt);
    shake = Math.max(0, shake - dt * 7);
  }
  if (!shotMode) audio.update(plane, state === 'flying');

  const view = VIEWS[viewIndex];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (shake > 0 && !shotMode) {
    ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
  }
  const cam = makeCamera(plane, width, height, shotMode ? 1 : view.zoom);
  drawSky(ctx, cam, time);
  drawTerrain(ctx, cam, plane, time);
  drawGroundShadow(ctx, cam, plane);
  drawTrail(ctx, cam, trail);
  drawRings(ctx, cam, mission, time);
  drawParcels(ctx, cam, mission, time);
  drawClouds(ctx, cam, time);
  drawParticles(ctx, cam, particles);
  if (state === 'flying' || state === 'paused') drawSpeedLines(ctx, plane, width, height, time);
  if (!shotMode && view.name === 'COCKPIT' && state !== 'title') {
    drawCockpit();
  } else {
    drawAircraft(ctx, plane, width, height, time,
      aircraftScale * (shotMode ? 1 : view.scale));
  }
  if (state !== 'title') {
    drawHud(ctx, plane, mission, width, height, {
      view: view.name, muted: audio.muted, touch: input.touch, time,
    });
  }
  if (state === 'title') drawTitle(ctx, width, height, time, best);
  if (state === 'paused') drawPaused(ctx, width, height);
  if (state === 'ended') {
    drawResult(ctx, plane, mission,
      landingVerdict(plane, mission.ringsDone, RINGS.length), width, height, best);
  }
}
requestAnimationFrame(frame);
