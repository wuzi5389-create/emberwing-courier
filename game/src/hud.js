// Lit instruments over the chase view: compass tape, speed and altitude
// tapes, artificial horizon, throttle/fuel/hull bars, an objective arrow
// with distance, combo and grade popups, status chips and a valley minimap.
import { M_TO_FT, WIND, WORLD, clamp, formatClock, formatDistance } from './config.js';
import { RINGS, PARCELS, VILLAGES, riverX, terrainHeight } from './world.js';
import { objectiveText, objectiveTarget } from './missions.js';

const PANEL = 'rgba(10,24,38,0.62)';
const INK = '#eaf6ff';
const ACCENT = '#ffc440';
const GOOD = '#57e389';
const BAD = '#ff5a4e';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,215,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, colour = INK, align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function headingDeg(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}

function drawCompass(ctx, plane, width) {
  const w = Math.min(460, width * 0.44), x = width / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 46);
  const heading = headingDeg(plane);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 38, 9); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const value = Math.round((heading + d) / 5) * 5;
    const px = width / 2 + (value - heading) * (w / 130);
    const norm = ((value % 360) + 360) % 360;
    ctx.beginPath(); ctx.moveTo(px, y + 34); ctx.lineTo(px, y + (norm % 45 === 0 ? 22 : 28));
    ctx.strokeStyle = 'rgba(220,240,255,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    if (norm % 45 === 0) label(ctx, names[norm], px, y + 14, 14, norm === 0 ? ACCENT : INK);
  }
  // Objective bug on the tape: an amber diamond where the next ring sits.
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + 46); ctx.lineTo(width / 2 + 8, y + 46); ctx.lineTo(width / 2, y + 58);
  ctx.closePath(); ctx.fillStyle = ACCENT; ctx.fill();
  label(ctx, `${String(Math.round(heading)).padStart(3, '0')}°`, width / 2, y + 76, 19, ACCENT);
}

function drawTape(ctx, x, y, h, value, step, format, title, colour) {
  panel(ctx, x, y, 86, h);
  label(ctx, title, x + 43, y + 17, 12, 'rgba(200,230,255,0.85)');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 28, 78, h - 62, 8); ctx.clip();
  const centre = y + h / 2;
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const py = centre - (v - value) * (h / (step * 7));
    label(ctx, format(v), x + 43, py, 15, 'rgba(230,245,255,0.9)', 'center', 600);
  }
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x + 8, centre - 17, 70, 34, 8);
  ctx.fillStyle = 'rgba(255,196,64,0.2)'; ctx.fill();
  ctx.strokeStyle = ACCENT; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, format(Math.round(value)), x + 43, centre, 21, colour);
}

function drawHorizon(ctx, plane, x, y, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bank);
  const pitchPx = clamp(plane.pitch, -0.5, 0.5) * r * 1.5;
  ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#fff'; ctx.fillRect(-r * 1.6, pitchPx - 1.5, r * 3.2, 3);
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchPx - deg * r / 34;
    ctx.fillRect(-r * 0.32, py - 1, r * 0.64, 2);
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(180,225,255,0.8)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + r * 0.16);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + r * 0.16);
  ctx.strokeStyle = ACCENT; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = ACCENT; ctx.fill();
  // Bank pointer at the top of the glass.
  ctx.save(); ctx.translate(x, y); ctx.rotate(-plane.bank);
  ctx.beginPath(); ctx.moveTo(0, -r + 3); ctx.lineTo(-6, -r + 14); ctx.lineTo(6, -r + 14);
  ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
}

function drawBar(ctx, x, y, w, title, fraction, colour, text) {
  label(ctx, title, x, y, 12, 'rgba(200,230,255,0.9)', 'left');
  ctx.beginPath(); ctx.roundRect(x + 74, y - 8, w, 16, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x + 74, y - 8, Math.max(6, w * clamp(fraction, 0, 1)), 16, 8);
  ctx.fillStyle = colour; ctx.fill();
  label(ctx, text, x + 82 + w, y, 13, INK, 'left');
}

function chip(ctx, x, y, text, on, colour = GOOD) {
  ctx.font = '800 12px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 22;
  ctx.beginPath(); ctx.roundRect(x, y - 12, w, 24, 12);
  ctx.fillStyle = on ? 'rgba(20,50,38,0.78)' : 'rgba(10,24,38,0.5)';
  ctx.fill();
  ctx.strokeStyle = on ? colour : 'rgba(160,215,255,0.3)';
  ctx.lineWidth = 1.4; ctx.stroke();
  label(ctx, text, x + w / 2, y + 1, 12, on ? colour : 'rgba(200,230,255,0.55)');
  return w;
}

function drawMinimap(ctx, plane, mission, x, y, size) {
  panel(ctx, x, y, size, size + 24);
  label(ctx, 'VALLEY MAP', x + size / 2, y + 13, 11, 'rgba(200,230,255,0.85)');
  label(ctx, 'N ↑', x + size - 22, y + 13, 11, ACCENT);
  const mapY = y + 24;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, mapY + 5, size - 10, size - 10, 9); ctx.clip();
  ctx.fillStyle = '#79a854'; ctx.fillRect(x, mapY, size, size);
  // A few field blocks so the map feels like the valley, not a blank.
  ctx.fillStyle = 'rgba(201,180,88,0.5)';
  ctx.fillRect(x + size * 0.12, mapY + size * 0.2, size * 0.24, size * 0.18);
  ctx.fillRect(x + size * 0.55, mapY + size * 0.62, size * 0.3, size * 0.2);
  ctx.fillStyle = 'rgba(78,125,58,0.55)';
  ctx.fillRect(x + size * 0.62, mapY + size * 0.1, size * 0.26, size * 0.22);
  const toMap = (wx, wz) => [
    x + size / 2 + wx / 6800 * size,
    mapY + size / 2 - wz / 6800 * size,
  ];
  ctx.beginPath();
  for (let z = -3400; z <= 3400; z += 170) {
    const [mx, my] = toMap(riverX(z), z);
    if (z === -3400) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.strokeStyle = '#4a90c2'; ctx.lineWidth = 7; ctx.stroke();
  const [rx1, ry1] = toMap(0, -WORLD.runwayHalfLength), [rx2, ry2] = toMap(0, WORLD.runwayHalfLength);
  ctx.beginPath(); ctx.moveTo(rx1, ry1); ctx.lineTo(rx2, ry2);
  ctx.strokeStyle = '#2c3138'; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 1.6; ctx.stroke();
  // Villages as cream dots, parcels as gold diamonds.
  for (const village of VILLAGES) {
    const [mx, my] = toMap(village.x, village.z);
    ctx.beginPath(); ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f0e4c8'; ctx.fill();
  }
  PARCELS.forEach((parcel, i) => {
    if (mission.parcels?.[i]) return;
    const [mx, my] = toMap(parcel.x, parcel.z);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f2b53a'; ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
    ctx.restore();
  });
  // Route line through the rings still to come.
  ctx.beginPath();
  const [px0, py0] = toMap(plane.x, plane.z);
  ctx.moveTo(px0, py0);
  for (let i = mission.nextRing; i < RINGS.length; i++) {
    const [mx, my] = toMap(RINGS[i].x, RINGS[i].z);
    ctx.lineTo(mx, my);
  }
  if (mission.nextRing >= RINGS.length) { const [mx, my] = toMap(0, -420); ctx.lineTo(mx, my); }
  ctx.strokeStyle = 'rgba(255,233,163,0.55)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
  RINGS.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(mx, my, i === mission.nextRing ? 9 : 6, 0, Math.PI * 2);
    ctx.fillStyle = i < mission.nextRing ? GOOD : i === mission.nextRing ? ACCENT : '#bfe2ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,30,45,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
    label(ctx, String(i + 1), mx, my + 0.5, 9, '#12304a');
  });
  const [px, py] = toMap(plane.x, plane.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(plane.heading);
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.strokeStyle = '#c85a1e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.restore();
}

export function drawHud(ctx, plane, mission, width, height, opts = {}) {
  const time = opts.time || 0;
  const compact = width < 860;
  // Stall vignette: the edges of vision pulse red.
  if (plane.stalled) {
    const pulse = 0.16 + 0.12 * Math.sin(time * 9);
    const vg = ctx.createRadialGradient(width / 2, height / 2, height * 0.32, width / 2, height / 2, height * 0.78);
    vg.addColorStop(0, 'rgba(255,60,40,0)');
    vg.addColorStop(1, `rgba(255,60,40,${pulse})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, width, height);
  }
  drawCompass(ctx, plane, width);
  const tapeH = Math.min(300, height * 0.42);
  const tapeY = height / 2 - tapeH / 2;
  drawTape(ctx, 18, tapeY, tapeH, plane.speedKt, 10, (v) => `${v}`, 'SPEED KT',
    plane.stalled ? BAD : INK);
  drawTape(ctx, width - 104, tapeY, tapeH, plane.alt * M_TO_FT, 200,
    (v) => `${v}`, 'ALT FT', INK);
  const aglFt = Math.max(0, Math.round((plane.alt - terrainHeight(plane.x, plane.z)) * M_TO_FT));
  label(ctx, `${plane.verticalSpeed >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(plane.verticalSpeed * M_TO_FT * 60))} fpm`,
    width - 61, tapeY + tapeH + 20, 14, plane.verticalSpeed < -6 ? BAD : GOOD);
  label(ctx, `${aglFt} ft AGL`, width - 61, tapeY + tapeH + 42, 12,
    aglFt < 220 ? ACCENT : 'rgba(200,230,255,0.8)', 'center', 600);

  // Objective banner: what, how far, which way, and how much higher.
  const bannerW = Math.min(560, width * 0.62);
  const bannerX = width / 2 - bannerW / 2;
  panel(ctx, bannerX, 98, bannerW, 52);
  const target = objectiveTarget(mission, plane);
  label(ctx, objectiveText(mission), width / 2 - 34, 114, compact ? 14 : 16, ACCENT);
  label(ctx,
    `Score ${mission.score}  ·  Rings ${mission.ringsDone}/${RINGS.length}`
    + `  ·  Parcels ${mission.parcelsDone || 0}/${PARCELS.length}  ·  ${formatClock(mission.time)}`,
    width / 2 - 34, 136, 13, INK, 'center', 600);
  // Bearing arrow in its own little compass rose.
  const ax = bannerX + bannerW - 40, ay = 124;
  ctx.beginPath(); ctx.arc(ax, ay, 21, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,196,64,0.14)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,64,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(target.relativeBearing);
  ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fillStyle = ACCENT; ctx.fill();
  ctx.restore();
  label(ctx, formatDistance(target.distance), ax, ay + 34, 12, ACCENT);
  if (Math.abs(target.altDelta) > 45) {
    label(ctx, target.altDelta > 0 ? `climb ${Math.round(target.altDelta)} m` : `descend ${Math.round(-target.altDelta)} m`,
      bannerX + 62, 124, 12, 'rgba(200,230,255,0.9)', 'center', 600);
  }

  // Grade popup and combo flame.
  if (mission.gradeTimer > 0 && mission.lastGrade) {
    const a = clamp(mission.gradeTimer / 0.7, 0, 1);
    ctx.globalAlpha = a;
    const pop = 1 + Math.max(0, mission.gradeTimer - 1.9) * 0.9;
    label(ctx, mission.lastGrade, width / 2, height * 0.2, 34 * pop,
      mission.lastGrade === 'PERFECT' ? '#ffe9a3' : '#fff7dd');
    label(ctx, `+${mission.gradePoints}`, width / 2, height * 0.2 + 34, 19, ACCENT);
    ctx.globalAlpha = 1;
  }
  if (mission.combo >= 2) {
    label(ctx, `COMBO ×${mission.combo}`, width / 2, height * 0.2 + 66, 17,
      mission.combo >= 4 ? '#ff9a3d' : ACCENT);
  }
  if (mission.messageTimer > 0 && mission.message) {
    ctx.globalAlpha = clamp(mission.messageTimer, 0, 1);
    label(ctx, mission.message, width / 2, height * 0.285, compact ? 17 : 22, '#fff7dd');
    ctx.globalAlpha = 1;
  }

  // Bottom-left instrument cluster.
  const clusterY = height - 196;
  panel(ctx, 18, clusterY, 330, 178);
  drawHorizon(ctx, plane, 96, clusterY + 88, 62);
  drawBar(ctx, 176, clusterY + 38, 92, 'THR', plane.throttle, ACCENT, `${Math.round(plane.throttle * 100)}%`);
  drawBar(ctx, 176, clusterY + 76, 92, 'FUEL', plane.fuel / 100,
    plane.fuel < 22 ? BAD : GOOD, `${Math.round(plane.fuel)}%`);
  drawBar(ctx, 176, clusterY + 114, 92, 'HULL', 1 - plane.damage / 100,
    plane.damage > 40 ? BAD : GOOD, `${Math.round(100 - plane.damage)}%`);
  label(ctx, 'GEAR ▼ DOWN', 244, clusterY + 150, 13, GOOD);

  const mapSize = Math.min(196, height * 0.27);
  if (!compact) drawMinimap(ctx, plane, mission, width - mapSize - 18, height - mapSize - 42, mapSize);

  // Status chips along the bottom centre: flaps, brake, wind, view, sound.
  const chips = [
    ['FLAPS F', !!plane.flaps, GOOD],
    ['BRAKE ␣', !!plane.airbrake, ACCENT],
    [`WIND ${Math.round(plane.windKt ?? 7)} kt`, (plane.gust || 0) > 2.5, ACCENT],
  ];
  if (opts.view) chips.push([`VIEW ${opts.view} C`, false, GOOD]);
  if (opts.muted) chips.push(['MUTED M', true, BAD]);
  ctx.font = '800 12px system-ui, sans-serif';
  const totalW = chips.reduce((sum, [text]) => sum + ctx.measureText(text).width + 30, -8);
  let chipX = width / 2 - totalW / 2;
  for (const [text, on, colour] of chips) {
    chipX += chip(ctx, chipX, height - 26, text, on, colour) + 8;
  }
  // Wind direction arrow beside the chips.
  ctx.save();
  ctx.translate(chipX + 8, height - 26);
  ctx.rotate(WIND.towardHeading - plane.heading);
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(5, 6); ctx.lineTo(0, 2); ctx.lineTo(-5, 6);
  ctx.closePath(); ctx.fillStyle = 'rgba(200,230,255,0.85)'; ctx.fill();
  ctx.restore();

  // Touch thumb controls, drawn where the thumbs actually are.
  const touch = opts.touch;
  if (touch?.active) {
    if (touch.stickId !== null) {
      ctx.beginPath(); ctx.arc(touch.stickOx, touch.stickOy, 52, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(touch.stickX, touch.stickY, 24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,196,64,0.55)'; ctx.fill();
    }
    if (touch.throttleId !== null) {
      label(ctx, 'THROTTLE', width - 70, height * 0.5, 13, ACCENT);
      label(ctx, touch.throttleDelta > 0.1 ? '▲ more' : touch.throttleDelta < -0.1 ? '▼ less' : '— hold',
        width - 70, height * 0.5 + 26, 14, INK);
    }
  }

  // Warnings that demand the pilot's eyes.
  const warnings = [];
  if (plane.stalled) warnings.push('STALL — nose down, add power');
  if (plane.flapWarning) warnings.push('FLAPS OVERSPEED — slow down or raise flaps (F)');
  if (plane.fuel <= 0) warnings.push('ENGINE OUT — glide to the strip');
  else if (plane.fuel < 18) warnings.push('LOW FUEL');
  if (aglFt < 260 && plane.verticalSpeed < -7) warnings.push('SINK RATE');
  else if (aglFt < 150 && plane.verticalSpeed < -3 && Math.abs(plane.x) > 160) {
    warnings.push('TERRAIN — climb or turn');
  }
  warnings.forEach((text, i) => {
    const y = height * 0.34 + i * 40;
    const w = Math.min(520, width * 0.8);
    panel(ctx, width / 2 - w / 2, y - 17, w, 34, 9);
    label(ctx, text, width / 2, y, compact ? 14 : 17, BAD);
  });
}

export function drawTitle(ctx, width, height, time, best = 0) {
  ctx.fillStyle = 'rgba(8,20,34,0.42)';
  ctx.fillRect(0, 0, width, height);
  const titleSize = Math.min(66, width * 0.064);
  ctx.shadowColor = 'rgba(90,45,0,0.65)'; ctx.shadowBlur = 18;
  label(ctx, 'EMBERWING COURIER', width / 2, height * 0.17, titleSize, '#fff3d6');
  ctx.shadowBlur = 0;
  label(ctx, 'Thread the glowing rings over the valley, scoop the golden parcels, then land her home.',
    width / 2, height * 0.17 + titleSize * 0.72, Math.min(20, width * 0.024), INK, 'center', 600);
  if (best > 0) label(ctx, `Best sortie: ${best} points`, width / 2, height * 0.17 + titleSize * 0.72 + 32, 16, ACCENT);

  const panelW = Math.min(720, width * 0.92);
  const panelY = height * 0.56;
  panel(ctx, width / 2 - panelW / 2, panelY, panelW, 196, 18);
  label(ctx, 'TODAY\'S POST RUN', width / 2, panelY + 28, 15, ACCENT);
  const lines = [
    '6 rings in order — centred and swift passes build a combo',
    'Golden parcels bob just off the line: detour for +90 each',
    'Watch the valley wind, your fuel, and the stall; land on the strip',
  ];
  lines.forEach((line, i) => label(ctx, line, width / 2, panelY + 58 + i * 27, 16, INK, 'center', 600));
  label(ctx, '↑↓ pitch (↓ = nose up) · ←→/AD bank · W/S throttle · Q/E rudder',
    width / 2, panelY + 146, 15, 'rgba(200,230,255,0.92)', 'center', 600);
  label(ctx, 'F flaps · Space airbrake · C camera · M mute · P pause · R restart · mouse/touch/gamepad work too',
    width / 2, panelY + 172, 15, 'rgba(200,230,255,0.92)', 'center', 600);
  if (Math.sin(time * 3.2) > -0.25) {
    label(ctx, 'Press Enter or click to fly', width / 2, panelY + 238, 26, ACCENT);
  }
}

export function drawResult(ctx, plane, mission, verdict, width, height, best = 0) {
  ctx.fillStyle = 'rgba(8,20,34,0.55)';
  ctx.fillRect(0, 0, width, height);
  const panelW = Math.min(700, width * 0.94);
  const panelH = Math.min(470, height * 0.86);
  const x = width / 2 - panelW / 2, y = height / 2 - panelH / 2;
  panel(ctx, x, y, panelW, panelH, 20);
  label(ctx, verdict.title, width / 2, y + 46, Math.min(38, panelW * 0.058), '#fff3d6');
  // Stars earned.
  const stars = mission.stars || 0;
  for (let i = 0; i < 3; i++) {
    label(ctx, i < stars ? '★' : '☆', width / 2 + (i - 1) * 54, y + 92, 42,
      i < stars ? ACCENT : 'rgba(200,230,255,0.35)');
  }
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const words = verdict.detail.split(' ');
  let line = '', ly = y + 128;
  for (const word of words) {
    if ((line + word).length > 62) { ctx.fillText(line, width / 2, ly); ly += 24; line = ''; }
    line += word + ' ';
  }
  ctx.fillText(line, width / 2, ly);

  const b = mission.breakdown || {};
  const rows = [
    ['Rings, parcels & combos', b.rings ?? mission.score],
    ['Landing', b.landing || 0],
    ['All rings bonus', b.allRings || 0],
    ['Fuel remaining', b.fuel || 0],
    ['Hull intact', b.hull || 0],
    ['Swift sortie', b.time || 0],
  ].filter(([, v]) => v > 0);
  let ry = ly + 38;
  for (const [name, value] of rows) {
    label(ctx, name, width / 2 - 150, ry, 15, 'rgba(200,230,255,0.9)', 'left', 600);
    label(ctx, `+${value}`, width / 2 + 150, ry, 15, INK, 'right');
    ry += 24;
  }
  label(ctx, `SCORE  ${mission.score}`, width / 2, ry + 14, 27, ACCENT);
  if (best > 0) {
    label(ctx, mission.score >= best ? 'A new best sortie!' : `Best: ${best}`,
      width / 2, ry + 46, 15, GOOD, 'center', 600);
  }
  label(ctx,
    `${formatClock(mission.time)} · ${(plane.distanceFlown / 1000 || 0).toFixed(1)} km flown`
    + ` · best combo ×${Math.max(1, mission.bestCombo || 1)}`
    + ` · perfect rings ${mission.perfectRings || 0}`
    + ` · parcels ${mission.parcelsDone || 0}/${PARCELS.length}`
    + (plane.touchdown ? ` · touchdown: ${plane.touchdown}` : ''),
    width / 2, y + panelH - 58, 14, 'rgba(200,230,255,0.9)', 'center', 600);
  label(ctx, 'Press R to fly again', width / 2, y + panelH - 28, 19, INK);
}

export function drawPaused(ctx, width, height) {
  ctx.fillStyle = 'rgba(8,20,34,0.45)';
  ctx.fillRect(0, 0, width, height);
  label(ctx, 'PAUSED', width / 2, height * 0.4, 48, '#fff3d6');
  label(ctx, 'Press P to keep flying · R to restart', width / 2, height * 0.4 + 56, 20, INK);
  label(ctx, 'F flaps · Space airbrake · C camera · M mute · Q/E rudder',
    width / 2, height * 0.4 + 92, 16, 'rgba(200,230,255,0.9)', 'center', 600);
}
