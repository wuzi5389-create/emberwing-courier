// Lit instruments over the chase view: compass tape, speed and altitude
// tapes, artificial horizon, throttle/fuel/damage bars and a valley minimap.
import { M_TO_FT, clamp } from './config.js';
import { RINGS } from './world.js';
import { objectiveText } from './missions.js';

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
  // Fixed aircraft symbol in the middle of the glass.
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + r * 0.16);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + r * 0.16);
  ctx.strokeStyle = ACCENT; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = ACCENT; ctx.fill();
}

function drawBar(ctx, x, y, w, title, fraction, colour, text) {
  label(ctx, title, x, y, 12, 'rgba(200,230,255,0.9)', 'left');
  ctx.beginPath(); ctx.roundRect(x + 74, y - 8, w, 16, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x + 74, y - 8, Math.max(6, w * clamp(fraction, 0, 1)), 16, 8);
  ctx.fillStyle = colour; ctx.fill();
  label(ctx, text, x + 82 + w, y, 13, INK, 'left');
}

function drawMinimap(ctx, plane, mission, x, y, size) {
  panel(ctx, x, y, size, size + 24);
  label(ctx, 'VALLEY MAP', x + size / 2, y + 13, 11, 'rgba(200,230,255,0.85)');
  const mapY = y + 24;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, mapY + 5, size - 10, size - 10, 9); ctx.clip();
  ctx.fillStyle = '#79a854'; ctx.fillRect(x, mapY, size, size);
  const toMap = (wx, wz) => [
    x + size / 2 + wx / 6800 * size,
    mapY + size / 2 - wz / 6800 * size,
  ];
  // River ribbon.
  ctx.beginPath();
  for (let z = -3400; z <= 3400; z += 170) {
    const riverX = 950 + Math.sin(z * 0.00045) * 520 + Math.sin(z * 0.0016) * 120;
    const [mx, my] = toMap(riverX, z);
    if (z === -3400) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.strokeStyle = '#4a90c2'; ctx.lineWidth = 7; ctx.stroke();
  // Runway.
  const [rx1, ry1] = toMap(0, -620), [rx2, ry2] = toMap(0, 620);
  ctx.beginPath(); ctx.moveTo(rx1, ry1); ctx.lineTo(rx2, ry2);
  ctx.strokeStyle = '#2c3138'; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 1.6; ctx.stroke();
  // Rings: done green, next amber and pulsing, later pale blue.
  RINGS.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(mx, my, i === mission.nextRing ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = i < mission.nextRing ? GOOD : i === mission.nextRing ? ACCENT : '#bfe2ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,30,45,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
  });
  // The plane as a heading arrow.
  const [px, py] = toMap(plane.x, plane.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(plane.heading);
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.strokeStyle = '#c85a1e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.restore();
}

export function drawHud(ctx, plane, mission, width, height) {
  drawCompass(ctx, plane, width);
  const tapeH = Math.min(300, height * 0.42);
  const tapeY = height / 2 - tapeH / 2;
  drawTape(ctx, 18, tapeY, tapeH, plane.speedKt, 10, (v) => `${v}`, 'SPEED KT',
    plane.stalled ? BAD : INK);
  drawTape(ctx, width - 104, tapeY, tapeH, plane.alt * M_TO_FT, 200,
    (v) => `${v}`, 'ALT FT', INK);
  label(ctx, `${plane.verticalSpeed >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(plane.verticalSpeed * M_TO_FT * 60))} fpm`,
    width - 61, tapeY + tapeH + 22, 14, plane.verticalSpeed < -6 ? BAD : GOOD);

  // Objective and score banner under the compass.
  panel(ctx, width / 2 - 235, 98, 470, 42);
  label(ctx, objectiveText(mission), width / 2, 112, 16, ACCENT);
  const mins = Math.floor(mission.time / 60), secs = Math.floor(mission.time % 60);
  label(ctx, `Score ${mission.score}   ·   Rings ${mission.ringsDone}/${RINGS.length}   ·   ${mins}:${String(secs).padStart(2, '0')}`,
    width / 2, 131, 13, INK, 'center', 600);
  if (mission.messageTimer > 0) {
    ctx.globalAlpha = clamp(mission.messageTimer, 0, 1);
    label(ctx, mission.message, width / 2, height * 0.24, 24, '#fff7dd');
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
  label(ctx, plane.gearDown ? 'GEAR ▼ DOWN' : 'GEAR UP', 244, clusterY + 150, 13, GOOD);

  const mapSize = Math.min(196, height * 0.27);
  drawMinimap(ctx, plane, mission, width - mapSize - 18, height - mapSize - 42, mapSize);

  // Warnings that demand the pilot's eyes.
  const warnings = [];
  if (plane.stalled) warnings.push('STALL — nose down, add power');
  if (plane.fuel <= 0) warnings.push('ENGINE OUT — glide to the strip');
  else if (plane.fuel < 18) warnings.push('LOW FUEL');
  if (plane.alt < 90 && plane.verticalSpeed < -7) warnings.push('SINK RATE');
  warnings.forEach((text, i) => {
    const y = height * 0.31 + i * 40;
    panel(ctx, width / 2 - 190, y - 17, 380, 34, 9);
    label(ctx, text, width / 2, y, 17, BAD);
  });
}

export function drawTitle(ctx, width, height, time) {
  ctx.fillStyle = 'rgba(8,20,34,0.42)';
  ctx.fillRect(0, 0, width, height);
  label(ctx, 'EMBERWING COURIER', width / 2, height * 0.2, Math.min(64, width * 0.062), '#fff3d6');
  label(ctx, 'Thread the glowing rings over the valley, then land her home.', width / 2, height * 0.2 + 52, 20, INK, 'center', 600);
  const lines = [
    '↑ ↓  pitch (↓ pulls the nose up)      ← → / A D  bank and turn',
    'W / S  throttle up and down      hold mouse to steer',
    'P pause · R restart · watch fuel, speed and the stall',
  ];
  lines.forEach((line, i) => label(ctx, line, width / 2, height * 0.66 + i * 34, 18, INK, 'center', 600));
  if (Math.sin(time * 3.2) > -0.25) {
    label(ctx, 'Press Enter or click to fly', width / 2, height * 0.82, 26, ACCENT);
  }
}

export function drawResult(ctx, plane, mission, verdict, width, height) {
  ctx.fillStyle = 'rgba(8,20,34,0.55)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 330, height * 0.24, 660, 300, 20);
  label(ctx, verdict.title, width / 2, height * 0.24 + 58, 38, '#fff3d6');
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  const words = verdict.detail.split(' ');
  let line = '', ly = height * 0.24 + 112;
  for (const word of words) {
    if ((line + word).length > 58) { ctx.fillText(line, width / 2, ly); ly += 28; line = ''; }
    line += word + ' ';
  }
  ctx.fillText(line, width / 2, ly);
  label(ctx, `Score ${mission.score}   ·   Rings ${mission.ringsDone}/${RINGS.length}   ·   Fuel left ${Math.round(plane.fuel)}%`,
    width / 2, height * 0.24 + 218, 20, ACCENT);
  label(ctx, 'Press R to fly again', width / 2, height * 0.24 + 262, 20, INK);
}

export function drawPaused(ctx, width, height) {
  ctx.fillStyle = 'rgba(8,20,34,0.45)';
  ctx.fillRect(0, 0, width, height);
  label(ctx, 'PAUSED', width / 2, height * 0.42, 48, '#fff3d6');
  label(ctx, 'Press P to keep flying', width / 2, height * 0.42 + 56, 20, INK);
}
