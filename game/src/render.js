// Chase-view renderer: sky, patchwork valley, river, hills, runway,
// glowing courier rings, clouds and the Emberwing herself, all projected
// from the world each frame with a simple pinhole camera.
import { WORLD, clamp, hash2 } from './config.js';
import { fieldColour, terrainHeight, MOUNTAINS, RINGS, CLOUDS, treesNear } from './world.js';

export function makeCamera(plane, width, height, zoom = 1) {
  const back = 46 / zoom;
  const cam = {
    x: plane.x - Math.sin(plane.heading) * back,
    z: plane.z - Math.cos(plane.heading) * back,
    alt: plane.alt + 13 / zoom,
    heading: plane.heading,
    pitch: plane.pitch * 0.55,
    cx: width / 2,
    horizon: height * (0.46 + plane.pitch * 0.35),
    focal: height * 0.92 * zoom,
    width, height,
  };
  cam.fx = Math.sin(cam.heading); cam.fz = Math.cos(cam.heading);
  cam.rx = Math.cos(cam.heading); cam.rz = -Math.sin(cam.heading);
  return cam;
}

// World point -> screen point, or null when behind the camera.
export function project(cam, x, alt, z) {
  const dx = x - cam.x, dz = z - cam.z;
  const forward = dx * cam.fx + dz * cam.fz;
  if (forward < 14) return null;
  const right = dx * cam.rx + dz * cam.rz;
  const up = alt - cam.alt + forward * Math.tan(cam.pitch) * 0.4;
  return {
    x: cam.cx + (right / forward) * cam.focal,
    y: cam.horizon - (up / forward) * cam.focal,
    forward,
    scale: cam.focal / forward,
  };
}

function poly(ctx, points, fill) {
  if (points.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amount, 0, 255);
  const g = clamp(((n >> 8) & 255) + amount, 0, 255);
  const b = clamp((n & 255) + amount, 0, 255);
  return `rgb(${r|0},${g|0},${b|0})`;
}

export function drawSky(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, cam.height);
  grad.addColorStop(0, '#2e6db4');
  grad.addColorStop(0.42, '#7db8e8');
  grad.addColorStop(0.58, '#cfe8f7');
  grad.addColorStop(0.62, '#f7e3bb');
  grad.addColorStop(1, '#e8cfa0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cam.width, cam.height);
  // Sun with a warm halo, fixed in the north-east sky.
  const sun = project(cam, cam.x + 2600, cam.alt + 1500, cam.z + 4200);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    halo.addColorStop(0, 'rgba(255,244,190,0.95)');
    halo.addColorStop(0.25, 'rgba(255,224,140,0.45)');
    halo.addColorStop(1, 'rgba(255,224,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 190, sun.y - 190, 380, 380);
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4'; ctx.fill();
  }
  drawMountains(ctx, cam);
}

function drawMountains(ctx, cam) {
  const sorted = [...MOUNTAINS].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const m of sorted) {
    const peak = project(cam, m.x, m.h, m.z);
    if (!peak) continue;
    // Ridge line across the mountain's width, facing the camera.
    const dirX = m.x - cam.x, dirZ = m.z - cam.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    const px = -dirZ / len, pz = dirX / len;
    const pts = [];
    for (let i = -4; i <= 4; i++) {
      const t = i / 4;
      const ridgeH = m.h * (1 - Math.abs(t) ** 1.6) * (0.82 + hash2(m.x, i) * 0.3);
      pts.push(project(cam, m.x + px * m.r * t, ridgeH, m.z + pz * m.r * t));
    }
    const baseL = project(cam, m.x - px * m.r * 1.15, 0, m.z - pz * m.r * 1.15);
    const baseR = project(cam, m.x + px * m.r * 1.15, 0, m.z + pz * m.r * 1.15);
    if (pts.some((p) => !p) || !baseL || !baseR) continue;
    poly(ctx, [baseL, ...pts, baseR], '#5d7d8c');
    // Snow cap around the summit.
    const snow = pts.filter((p) => p.y < peak.y + (cam.horizon - peak.y) * 0.34);
    if (snow.length > 1) {
      ctx.beginPath();
      ctx.moveTo(snow[0].x, snow[0].y);
      for (const p of snow) ctx.lineTo(p.x, p.y);
      ctx.lineTo(snow[snow.length - 1].x, snow[snow.length - 1].y + 26 * peak.scale * 10);
      ctx.lineTo(snow[0].x, snow[0].y + 26 * peak.scale * 10);
      ctx.closePath();
      ctx.fillStyle = 'rgba(245,250,255,0.92)';
      ctx.fill();
    }
  }
}

export function drawTerrain(ctx, cam, plane) {
  const size = WORLD.fieldSize;
  const range = WORLD.viewDistance;
  const tiles = [];
  const minTX = Math.floor((plane.x - range) / size), maxTX = Math.floor((plane.x + range) / size);
  const minTZ = Math.floor((plane.z - range) / size), maxTZ = Math.floor((plane.z + range) / size);
  for (let tx = minTX; tx <= maxTX; tx++) {
    for (let tz = minTZ; tz <= maxTZ; tz++) {
      const cx = (tx + 0.5) * size, cz = (tz + 0.5) * size;
      const dx = cx - cam.x, dz = cz - cam.z;
      const forward = dx * cam.fx + dz * cam.fz;
      if (forward < -size || forward > range) continue;
      const right = Math.abs(dx * cam.rx + dz * cam.rz);
      if (right > forward * 1.5 + 700) continue;
      tiles.push({ tx, tz, forward });
    }
  }
  tiles.sort((a, b) => b.forward - a.forward);
  for (const { tx, tz, forward } of tiles) {
    const x0 = tx * size, z0 = tz * size, x1 = x0 + size, z1 = z0 + size;
    const corners = [
      project(cam, x0, terrainHeight(x0, z0), z0),
      project(cam, x1, terrainHeight(x1, z0), z0),
      project(cam, x1, terrainHeight(x1, z1), z1),
      project(cam, x0, terrainHeight(x0, z1), z1),
    ];
    if (corners.some((p) => !p)) continue;
    const fog = clamp(forward / range, 0, 1);
    const base = fieldColour(tx, tz);
    poly(ctx, corners, shade(base, -fog * 26 + 14));
    if (fog > 0.25) { // aerial perspective
      ctx.globalAlpha = (fog - 0.25) * 0.55;
      poly(ctx, corners, '#bcd9ea');
      ctx.globalAlpha = 1;
    }
  }
  drawRunway(ctx, cam);
  drawTrees(ctx, cam, plane);
}

function drawRunway(ctx, cam) {
  const hw = WORLD.runwayHalfWidth, hl = WORLD.runwayHalfLength;
  const corners = [
    project(cam, -hw, 1, -hl), project(cam, hw, 1, -hl),
    project(cam, hw, 1, hl), project(cam, -hw, 1, hl),
  ];
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, '#3c4148');
  // Apron and hangars beside the strip.
  poly(ctx, [project(cam, hw, 1, -160), project(cam, hw + 130, 1, -160),
             project(cam, hw + 130, 1, 190), project(cam, hw, 1, 190)], '#565d66');
  for (const hz of [-90, 60]) {
    const a = project(cam, hw + 34, 0, hz), b = project(cam, hw + 118, 0, hz);
    const c = project(cam, hw + 118, 0, hz + 86), d = project(cam, hw + 34, 0, hz + 86);
    const roof = project(cam, hw + 76, 26, hz + 43);
    if ([a, b, c, d, roof].some((p) => !p)) continue;
    poly(ctx, [a, b, roof], '#8a4f3a');
    poly(ctx, [b, c, roof], '#a05f44');
    poly(ctx, [c, d, roof], '#7c4634');
  }
  // Edge lines, centreline dashes and threshold piano keys.
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const a = project(cam, side * (hw - 2), 2, -hl), b = project(cam, side * (hw - 2), 2, hl);
    if (a && b) {
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = '#f2f4f6'; ctx.lineWidth = Math.max(1, 1.6 * a.scale); ctx.stroke();
    }
  }
  for (let z = -hl + 60; z < hl - 40; z += 90) {
    const a = project(cam, 0, 2, z), b = project(cam, 0, 2, z + 44);
    if (!a || !b) continue;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = Math.max(1, 2.2 * a.scale); ctx.stroke();
  }
  for (const endZ of [-hl + 26, hl - 26]) {
    for (let i = -3; i <= 3; i++) {
      const a = project(cam, i * 6.4 - 1.6, 2, endZ - 22);
      const b = project(cam, i * 6.4 + 1.6, 2, endZ - 22);
      const c = project(cam, i * 6.4 + 1.6, 2, endZ + 22);
      const d = project(cam, i * 6.4 - 1.6, 2, endZ + 22);
      poly(ctx, [a, b, c, d], '#f2f4f6');
    }
  }
  // Edge lights glowing along the strip.
  for (let z = -hl; z <= hl; z += 124) {
    for (const side of [-1, 1]) {
      const p = project(cam, side * (hw + 5), 3, z);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, 2.6 * p.scale), 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9a3'; ctx.fill();
    }
  }
}

function drawTrees(ctx, cam, plane) {
  const trees = treesNear(plane.x, plane.z, 1500)
    .map((t) => ({ ...t, p: project(cam, t.x, terrainHeight(t.x, t.z), t.z) }))
    .filter((t) => t.p && t.p.forward < 2200)
    .sort((a, b) => b.p.forward - a.p.forward);
  for (const t of trees) {
    const s = t.p.scale;
    const w = Math.max(1.5, t.h * 0.42 * s), h = t.h * s;
    ctx.beginPath();
    ctx.moveTo(t.p.x, t.p.y - h);
    ctx.lineTo(t.p.x - w, t.p.y);
    ctx.lineTo(t.p.x + w, t.p.y);
    ctx.closePath();
    ctx.fillStyle = '#2f5d33';
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(t.p.x - w * 0.12, t.p.y - h * 0.16, w * 0.24, h * 0.16);
  }
}

export function drawRings(ctx, cam, mission, time) {
  RINGS.forEach((ring, index) => {
    const done = index < mission.nextRing;
    const active = index === mission.nextRing;
    const fx = Math.sin(ring.heading), fz = Math.cos(ring.heading);
    const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const x = ring.x + rx * Math.cos(a) * ring.radius;
      const z = ring.z + rz * Math.cos(a) * ring.radius;
      const alt = ring.alt + Math.sin(a) * ring.radius;
      points.push(project(cam, x, alt, z));
    }
    if (points.some((p) => !p)) return;
    const pulse = active ? 0.75 + Math.sin(time * 4) * 0.25 : 1;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = done ? 'rgba(120,220,150,0.35)'
      : active ? `rgba(255,196,64,${pulse})` : 'rgba(140,210,255,0.55)';
    ctx.lineWidth = Math.max(2, (active ? 7 : 4) * points[0].scale);
    ctx.shadowColor = active ? '#ffb62e' : 'transparent';
    ctx.shadowBlur = active ? 22 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (active) { // beacon pillar so the next ring reads from far away
      const top = project(cam, ring.x, ring.alt + ring.radius + 190, ring.z);
      const bottom = project(cam, ring.x, ring.alt - ring.radius, ring.z);
      if (top && bottom) {
        ctx.beginPath(); ctx.moveTo(bottom.x, bottom.y); ctx.lineTo(top.x, top.y);
        ctx.strokeStyle = 'rgba(255,210,90,0.35)';
        ctx.lineWidth = Math.max(2, 5 * bottom.scale);
        ctx.stroke();
      }
    }
  });
}

export function drawClouds(ctx, cam, time) {
  for (const cloud of CLOUDS) {
    const drift = (time * 6) % 9000;
    const x = ((cloud.x + drift + 4500) % 9000) - 4500;
    const p = project(cam, x, cloud.alt, cloud.z);
    if (!p || p.forward > 6000) continue;
    const w = cloud.size * p.scale, h = w * 0.3;
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const [ox, oy, s] of [[0, 0, 1], [-0.42, 0.12, 0.68], [0.44, 0.1, 0.74], [0.1, -0.22, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h, w * 0.5 * s, h * 0.62 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The Emberwing from behind: orange courier livery, teal wings, spinning
// propeller blur, lit canopy and navigation lights.
export function drawAircraft(ctx, plane, width, height, time, scale = 1) {
  const cx = width / 2;
  const cy = height * 0.62 + plane.pitch * height * 0.1;
  const s = Math.min(width, height) / 620 * scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.82);
  ctx.scale(s, s);

  // Soft shadow of the airframe on the haze below.
  ctx.beginPath(); ctx.ellipse(0, 128, 190, 26, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,50,70,0.18)'; ctx.fill();

  // Main wing with teal tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, '#177e89'); wingGrad.addColorStop(0.5, '#f4f1e6');
  wingGrad.addColorStop(1, '#177e89');
  ctx.beginPath();
  ctx.moveTo(-268, 26); ctx.lineTo(-58, -6); ctx.lineTo(58, -6); ctx.lineTo(268, 26);
  ctx.lineTo(252, 52); ctx.lineTo(52, 30); ctx.lineTo(-52, 30); ctx.lineTo(-252, 52);
  ctx.closePath(); ctx.fillStyle = wingGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(20,60,70,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 150, 12); ctx.lineTo(side * 238, 34);
    ctx.strokeStyle = 'rgba(20,60,70,0.35)'; ctx.stroke();
    // Navigation lights: red left, green right, both lit.
    ctx.beginPath(); ctx.arc(side * 262, 34, 7, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff4444' : '#35e065';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0;
  }

  // Tailplane and fin.
  ctx.beginPath();
  ctx.moveTo(-96, 96); ctx.lineTo(-30, 76); ctx.lineTo(30, 76); ctx.lineTo(96, 96);
  ctx.lineTo(84, 112); ctx.lineTo(-84, 112); ctx.closePath();
  ctx.fillStyle = '#e8762c'; ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, 84); ctx.lineTo(0, 8); ctx.lineTo(16, 84); ctx.closePath();
  ctx.fillStyle = '#f08a35'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(3, 34, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3d6'; ctx.fill(); // courier roundel on the fin

  // Fuselage, tapering away from the camera toward the engine.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, '#c85a1e'); bodyGrad.addColorStop(0.5, '#ff9a3d');
  bodyGrad.addColorStop(1, '#c85a1e');
  ctx.beginPath();
  ctx.moveTo(-30, 104);
  ctx.bezierCurveTo(-48, 40, -42, -34, -20, -86);
  ctx.quadraticCurveTo(0, -104, 20, -86);
  ctx.bezierCurveTo(42, -34, 48, 40, 30, 104);
  ctx.quadraticCurveTo(0, 118, -30, 104);
  ctx.closePath(); ctx.fillStyle = bodyGrad; ctx.fill(); ctx.stroke();
  // Cream cheatline down the spine.
  ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(0, 104);
  ctx.strokeStyle = 'rgba(255,243,214,0.8)'; ctx.lineWidth = 7; ctx.stroke();

  // Canopy with a lit instrument glow inside.
  const canopyGrad = ctx.createLinearGradient(0, -88, 0, -18);
  canopyGrad.addColorStop(0, '#bfe9ff'); canopyGrad.addColorStop(0.55, '#3d7ea6');
  canopyGrad.addColorStop(1, '#1d4258');
  ctx.beginPath();
  ctx.moveTo(-24, -20);
  ctx.bezierCurveTo(-26, -66, -14, -90, 0, -92);
  ctx.bezierCurveTo(14, -90, 26, -66, 24, -20);
  ctx.quadraticCurveTo(0, -10, -24, -20);
  ctx.closePath(); ctx.fillStyle = canopyGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(16,44,60,0.7)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -30, 15, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(140,255,205,0.75)'; ctx.fill(); // panel glow
  ctx.beginPath(); ctx.ellipse(-9, -66, 6, 17, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill(); // glass highlight

  // Propeller blur disc at the nose, with two blade ghosts.
  const propR = 74;
  ctx.beginPath(); ctx.ellipse(0, -102, propR, propR * 0.94, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,44,52,0.13)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,52,0.28)'; ctx.lineWidth = 3; ctx.stroke();
  const bladeAngle = time * (14 + plane.throttle * 46);
  for (const off of [0, Math.PI]) {
    const bx = Math.cos(bladeAngle + off) * propR * 0.92;
    const by = -102 + Math.sin(bladeAngle + off) * propR * 0.86;
    ctx.beginPath(); ctx.moveTo(0, -102); ctx.lineTo(bx, by);
    ctx.strokeStyle = 'rgba(30,32,38,0.5)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, -102, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#d94f26'; ctx.fill(); ctx.stroke();

  // Fixed gear with wheel spats, always down on the little courier.
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 34, 34); ctx.lineTo(side * 58, 86);
    ctx.strokeStyle = '#33404c'; ctx.lineWidth = 8; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(side * 62, 98, 17, 24, side * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = '#177e89'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(side * 62, 112, 12, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#22262c'; ctx.fill();
  }
  ctx.restore();
}
