// Chase-view renderer: golden-hour sky, patchwork valley, river and road,
// villages, turbines, bridges, glowing courier rings, golden parcels,
// clouds, birds and the Emberwing herself — all projected from the world
// each frame with a simple pinhole camera.
import { WORLD, WIND, clamp, hash2 } from './config.js';
import {
  fieldColour, terrainHeight, riverX, roadX, villageHouses,
  MOUNTAINS, RINGS, PARCELS, CLOUDS, BIRDS, VILLAGES, TURBINES,
  BRIDGES, WINDSOCK, treesNear,
} from './world.js';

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

function line(ctx, a, b, stroke, width) {
  if (!a || !b) return;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.stroke();
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amount, 0, 255);
  const g = clamp(((n >> 8) & 255) + amount, 0, 255);
  const b = clamp((n & 255) + amount, 0, 255);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function drawSky(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, cam.height);
  grad.addColorStop(0, '#2a5f9e');
  grad.addColorStop(0.34, '#6fb0e4');
  grad.addColorStop(0.52, '#c4e2f4');
  grad.addColorStop(0.60, '#f9e2b2');
  grad.addColorStop(0.66, '#f3cf96');
  grad.addColorStop(1, '#e0bd84');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cam.width, cam.height);
  // Sun with a warm halo, fixed in the north-east sky.
  const sun = project(cam, cam.x + 2600, cam.alt + 1500, cam.z + 4200);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 230);
    halo.addColorStop(0, 'rgba(255,246,196,0.95)');
    halo.addColorStop(0.22, 'rgba(255,224,140,0.48)');
    halo.addColorStop(0.6, 'rgba(255,205,110,0.16)');
    halo.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 230, sun.y - 230, 460, 460);
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6cc'; ctx.fill();
    // A faint lens streak through the sun.
    ctx.fillStyle = 'rgba(255,240,190,0.18)';
    ctx.fillRect(sun.x - 300, sun.y - 2, 600, 4);
  }
  drawMountains(ctx, cam);
  drawBirds(ctx, cam, time);
  // Horizon haze so the valley melts into the sky.
  const haze = ctx.createLinearGradient(0, cam.horizon - 90, 0, cam.horizon + 70);
  haze.addColorStop(0, 'rgba(220,238,248,0)');
  haze.addColorStop(0.55, 'rgba(228,240,246,0.42)');
  haze.addColorStop(1, 'rgba(228,240,246,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, cam.horizon - 90, cam.width, 160);
}

function drawBirds(ctx, cam, time) {
  // One flock crosses the valley west to east, then loops back.
  const cx = ((time * 42) % 11500) - 5750;
  const cz = 1750 + Math.sin(time * 0.05) * 500;
  ctx.strokeStyle = 'rgba(38,52,66,0.75)';
  ctx.lineCap = 'round';
  for (const bird of BIRDS) {
    const p = project(cam, cx + bird.dx, 540 + bird.dalt, cz + bird.dz);
    if (!p || p.forward > 4200) continue;
    const w = Math.max(2.5, 13 * p.scale);
    const flap = Math.sin(time * 9 + bird.phase) * w * 0.45;
    ctx.lineWidth = Math.max(1, 2.2 * p.scale);
    ctx.beginPath();
    ctx.moveTo(p.x - w, p.y - flap);
    ctx.quadraticCurveTo(p.x - w * 0.4, p.y + w * 0.18, p.x, p.y);
    ctx.quadraticCurveTo(p.x + w * 0.4, p.y + w * 0.18, p.x + w, p.y - flap);
    ctx.stroke();
  }
}

function drawMountains(ctx, cam) {
  const sorted = [...MOUNTAINS].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const m of sorted) {
    const peak = project(cam, m.x, m.h, m.z);
    if (!peak) continue;
    const dirX = m.x - cam.x, dirZ = m.z - cam.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    const px = -dirZ / len, pz = dirX / len;
    const pts = [];
    for (let i = -6; i <= 6; i++) {
      const t = i / 6;
      const ridgeH = m.h * (1 - Math.abs(t) ** 1.6) * (0.8 + hash2(m.x, i) * 0.34);
      pts.push(project(cam, m.x + px * m.r * t, ridgeH, m.z + pz * m.r * t));
    }
    const baseL = project(cam, m.x - px * m.r * 1.15, 0, m.z - pz * m.r * 1.15);
    const baseR = project(cam, m.x + px * m.r * 1.15, 0, m.z + pz * m.r * 1.15);
    if (pts.some((p) => !p) || !baseL || !baseR) continue;
    // Sunlit face and shadow face split at the summit.
    const mid = Math.floor(pts.length / 2);
    poly(ctx, [baseL, ...pts.slice(0, mid + 1), pts[mid], baseL], '#4f6d7e');
    poly(ctx, [pts[mid], ...pts.slice(mid), baseR], '#6d8b9a');
    poly(ctx, [baseL, ...pts, baseR], 'rgba(120,160,185,0.18)'); // aerial wash
    const snow = pts.filter((p) => p.y < peak.y + (cam.horizon - peak.y) * 0.34);
    if (snow.length > 1) {
      ctx.beginPath();
      ctx.moveTo(snow[0].x, snow[0].y);
      for (const p of snow) ctx.lineTo(p.x, p.y);
      ctx.lineTo(snow[snow.length - 1].x, snow[snow.length - 1].y + 26 * peak.scale * 10);
      ctx.lineTo(snow[0].x, snow[0].y + 26 * peak.scale * 10);
      ctx.closePath();
      ctx.fillStyle = 'rgba(248,251,255,0.94)';
      ctx.fill();
    }
  }
}

export function drawTerrain(ctx, cam, plane, time = 0) {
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
    // Crop rows on near fields: alternate a whisper of shade by hash.
    const rowShade = forward < 1500 && hash2(tx * 7, tz * 3) > 0.5 ? 7 : 0;
    poly(ctx, corners, shade(base, -fog * 26 + 14 + rowShade));
    if (forward < 1900) { // hedgerow edges up close
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (const p of corners.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(46,84,40,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (fog > 0.25) { // aerial perspective
      ctx.globalAlpha = (fog - 0.25) * 0.55;
      poly(ctx, corners, '#bcd9ea');
      ctx.globalAlpha = 1;
    }
  }
  drawRiverAndRoad(ctx, cam, plane, time);
  drawVillages(ctx, cam);
  drawTurbines(ctx, cam, time);
  drawRunway(ctx, cam, plane, time);
  drawTrees(ctx, cam, plane);
}

function drawRiverAndRoad(ctx, cam, plane, time) {
  // River sparkle: a bright thread that shimmers as it flows.
  for (let z = Math.floor((plane.z - 4200) / 200) * 200; z < plane.z + 4200; z += 200) {
    const a = project(cam, riverX(z), terrainHeight(riverX(z), z) + 2, z);
    const b = project(cam, riverX(z + 200), terrainHeight(riverX(z + 200), z + 200) + 2, z + 200);
    if (!a || !b || a.forward > 4600) continue;
    const shimmer = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(time * 2.4 + z * 0.01));
    line(ctx, a, b, `rgba(190,228,250,${shimmer})`, Math.max(1, 26 * a.scale));
    line(ctx, a, b, 'rgba(240,252,255,0.5)', Math.max(1, 5 * a.scale));
  }
  // The valley road, with a pale centreline.
  for (let z = Math.floor((plane.z - 4200) / 200) * 200; z < plane.z + 4200; z += 200) {
    const a = project(cam, roadX(z), terrainHeight(roadX(z), z) + 2, z);
    const b = project(cam, roadX(z + 200), terrainHeight(roadX(z + 200), z + 200) + 2, z + 200);
    if (!a || !b || a.forward > 4600) continue;
    line(ctx, a, b, '#8d8578', Math.max(1, 15 * a.scale));
    line(ctx, a, b, 'rgba(250,244,220,0.75)', Math.max(1, 1.8 * a.scale));
  }
  // Bridges hopping the river.
  for (const z of BRIDGES) {
    const cx = riverX(z);
    const deckY = terrainHeight(cx, z) + 16;
    const a = project(cam, cx - 190, deckY, z), b = project(cam, cx + 190, deckY, z);
    const a2 = project(cam, cx - 190, deckY, z + 26), b2 = project(cam, cx + 190, deckY, z + 26);
    if ([a, b, a2, b2].some((p) => !p) || a.forward > 4600) continue;
    poly(ctx, [a, b, b2, a2], '#9a8f7d');
    line(ctx, a, b, '#e8e2d2', Math.max(1, 3 * a.scale));
    for (const px of [cx - 90, cx, cx + 90]) {
      line(ctx, project(cam, px, terrainHeight(px, z), z + 13),
        project(cam, px, deckY, z + 13), '#7a7160', Math.max(1, 7 * a.scale));
    }
  }
}

function drawVillages(ctx, cam) {
  const items = [];
  for (const village of VILLAGES) {
    for (const house of villageHouses(village)) {
      const p = project(cam, house.x, terrainHeight(house.x, house.z), house.z);
      if (p && p.forward < 3800) items.push({ ...house, p });
    }
    const spireBase = project(cam, village.x, terrainHeight(village.x, village.z), village.z);
    if (spireBase && spireBase.forward < 4200) {
      items.push({ x: village.x, z: village.z, w: 22, h: 34, roof: '#5d6d7a', wall: '#e8dcc0', p: spireBase, spire: true });
    }
  }
  items.sort((a, b) => b.p.forward - a.p.forward);
  for (const house of items) {
    const s = house.p.scale;
    const w = Math.max(2, house.w * s), h = Math.max(2, house.h * s);
    const x = house.p.x, y = house.p.y;
    ctx.fillStyle = house.wall;
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.62, y - h);
    ctx.lineTo(x, y - h - w * (house.spire ? 1.5 : 0.42));
    ctx.lineTo(x + w * 0.62, y - h);
    ctx.closePath();
    ctx.fillStyle = house.roof;
    ctx.fill();
    if (w > 14) { // lit windows when close enough to see them
      ctx.fillStyle = 'rgba(255,214,120,0.9)';
      ctx.fillRect(x - w * 0.28, y - h * 0.62, w * 0.16, h * 0.3);
      ctx.fillRect(x + w * 0.12, y - h * 0.62, w * 0.16, h * 0.3);
    }
  }
}

function drawTurbines(ctx, cam, time) {
  for (const [i, t] of TURBINES.entries()) {
    const ground = terrainHeight(t.x, t.z);
    const base = project(cam, t.x, ground, t.z);
    const hub = project(cam, t.x, ground + 88, t.z);
    if (!base || !hub || base.forward > 4800) continue;
    line(ctx, base, hub, '#eef2f4', Math.max(1.5, 5 * base.scale));
    const blade = Math.max(4, 40 * hub.scale);
    const angle = time * 1.7 + i * 1.3;
    for (let k = 0; k < 3; k++) {
      const a = angle + k * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
      ctx.strokeStyle = 'rgba(245,248,250,0.92)';
      ctx.lineWidth = Math.max(1.5, 4.5 * hub.scale);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(1.5, 4 * hub.scale), 0, Math.PI * 2);
    ctx.fillStyle = '#dfe7ec'; ctx.fill();
  }
}

function drawRunway(ctx, cam, plane, time) {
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
  for (const side of [-1, 1]) {
    line(ctx, project(cam, side * (hw - 2), 2, -hl), project(cam, side * (hw - 2), 2, hl),
      '#f2f4f6', 2);
  }
  for (let z = -hl + 60; z < hl - 40; z += 90) {
    const a = project(cam, 0, 2, z), b = project(cam, 0, 2, z + 44);
    if (a && b) line(ctx, a, b, '#ffd94d', Math.max(1, 2.2 * a.scale));
  }
  for (const endZ of [-hl + 26, hl - 26]) {
    for (let i = -3; i <= 3; i++) {
      poly(ctx, [
        project(cam, i * 6.4 - 1.6, 2, endZ - 22), project(cam, i * 6.4 + 1.6, 2, endZ - 22),
        project(cam, i * 6.4 + 1.6, 2, endZ + 22), project(cam, i * 6.4 - 1.6, 2, endZ + 22),
      ], '#f2f4f6');
    }
    // Touchdown-zone bars just past each threshold.
    for (const side of [-1, 1]) {
      const tz = endZ + (endZ < 0 ? 150 : -150);
      poly(ctx, [
        project(cam, side * 9 - 2.4, 2, tz - 34), project(cam, side * 9 + 2.4, 2, tz - 34),
        project(cam, side * 9 + 2.4, 2, tz + 34), project(cam, side * 9 - 2.4, 2, tz + 34),
      ], 'rgba(242,244,246,0.85)');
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
  // PAPI glide-path lights by the south threshold: two white, two red
  // means you are on the slope; all red, you are low and slow.
  if (plane) {
    const dist = Math.max(1, -hl - plane.z);
    const idealAlt = dist * 0.052; // a gentle 3-degree slope
    const whites = plane.z < -hl ? clamp(Math.round(2 + (plane.alt - idealAlt) / 26), 0, 4) : 2;
    for (let i = 0; i < 4; i++) {
      const p = project(cam, -hw - 16 - i * 9, 4, -hl + 130);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.6, 3.4 * p.scale), 0, Math.PI * 2);
      ctx.fillStyle = i < whites ? '#ffffff' : '#ff4438';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
      ctx.fill(); ctx.shadowBlur = 0;
    }
  }
  // Windsock streaming with the valley breeze.
  const sockBase = project(cam, WINDSOCK.x, 0, WINDSOCK.z);
  const sockTop = project(cam, WINDSOCK.x, 17, WINDSOCK.z);
  const sockTip = project(cam,
    WINDSOCK.x + Math.sin(WIND.towardHeading) * 15,
    15.4 + Math.sin(time * 3) * 0.7,
    WINDSOCK.z + Math.cos(WIND.towardHeading) * 15);
  if (sockBase && sockTop && sockTip) {
    line(ctx, sockBase, sockTop, '#dfe7ec', Math.max(1, 2.4 * sockBase.scale));
    line(ctx, sockTop, sockTip, '#ff7a2e', Math.max(2, 5.5 * sockTop.scale));
    line(ctx, sockTop, {
      x: (sockTop.x + sockTip.x) / 2, y: (sockTop.y + sockTip.y) / 2,
    }, '#fff3d6', Math.max(2, 5.5 * sockTop.scale));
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
    if (t.round) { // a broadleaf among the pines
      ctx.beginPath();
      ctx.ellipse(t.p.x, t.p.y - h * 0.72, w * 1.05, h * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5d8f3e'; ctx.fill();
    } else {
      for (const [fy, fw] of [[1, 0.55], [0.72, 0.8], [0.42, 1]]) {
        ctx.beginPath();
        ctx.moveTo(t.p.x, t.p.y - h * fy);
        ctx.lineTo(t.p.x - w * fw, t.p.y - h * (fy - 0.34));
        ctx.lineTo(t.p.x + w * fw, t.p.y - h * (fy - 0.34));
        ctx.closePath();
        ctx.fillStyle = fy === 1 ? '#38683c' : '#2f5d33';
        ctx.fill();
      }
    }
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(t.p.x - w * 0.12, t.p.y - h * 0.16, w * 0.24, h * 0.16);
  }
}

// The plane's shadow racing over the fields — the best height cue there is.
export function drawGroundShadow(ctx, cam, plane) {
  const ground = terrainHeight(plane.x, plane.z);
  const agl = Math.max(0, plane.alt - ground);
  const p = project(cam, plane.x + agl * 0.32, ground + 1, plane.z + agl * 0.18);
  if (!p) return;
  const rx = Math.max(3, 30 * p.scale * (1 + agl / 900));
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, rx, rx * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(24,44,30,${clamp(0.34 - agl / 1600, 0.05, 0.34)})`;
  ctx.fill();
}

export function drawRings(ctx, cam, mission, time) {
  // Far rings first so the active one always draws on top.
  const order = RINGS.map((ring, index) => ({ ring, index }))
    .sort((a, b) => Math.hypot(b.ring.x - cam.x, b.ring.z - cam.z)
      - Math.hypot(a.ring.x - cam.x, a.ring.z - cam.z));
  for (const { ring, index } of order) {
    const done = index < mission.nextRing;
    const active = index === mission.nextRing;
    const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
    const points = [];
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      points.push(project(cam,
        ring.x + rx * Math.cos(a) * ring.radius,
        ring.alt + Math.sin(a) * ring.radius,
        ring.z + rz * Math.cos(a) * ring.radius));
    }
    if (points.some((p) => !p)) continue;
    const pulse = active ? 0.78 + Math.sin(time * 4) * 0.22 : 1;
    const trace = (width, style, blur) => {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.shadowColor = active ? '#ffb62e' : 'transparent';
      ctx.shadowBlur = blur;
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    // Outer glow, coloured band, bright core.
    trace(Math.max(3, (active ? 13 : 8) * points[0].scale),
      done ? 'rgba(120,220,150,0.16)' : active ? `rgba(255,170,40,${0.3 * pulse})` : 'rgba(120,200,255,0.18)', 0);
    trace(Math.max(2, (active ? 7 : 4) * points[0].scale),
      done ? 'rgba(120,220,150,0.4)' : active ? `rgba(255,196,64,${pulse})` : 'rgba(140,210,255,0.6)',
      active ? 22 : 0);
    trace(Math.max(1, 2 * points[0].scale),
      done ? 'rgba(220,255,230,0.5)' : 'rgba(255,250,230,0.9)', 0);
    if (active) {
      // Beacon pillar so the next ring reads from far away.
      const top = project(cam, ring.x, ring.alt + ring.radius + 210, ring.z);
      const bottom = project(cam, ring.x, ring.alt - ring.radius, ring.z);
      if (top && bottom) line(ctx, bottom, top, 'rgba(255,210,90,0.32)', Math.max(2, 5 * bottom.scale));
      // Chevrons chasing around the rim, plus the ring number.
      for (let k = 0; k < 6; k++) {
        const a = time * 1.6 + k * Math.PI / 3;
        const p = project(cam,
          ring.x + rx * Math.cos(a) * ring.radius,
          ring.alt + Math.sin(a) * ring.radius,
          ring.z + rz * Math.cos(a) * ring.radius);
        if (!p) continue;
        const s = Math.max(3, 9 * p.scale);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s * 0.8, p.y + s * 0.7);
        ctx.lineTo(p.x - s * 0.8, p.y + s * 0.7);
        ctx.closePath();
        ctx.fillStyle = '#ffe9a3'; ctx.fill();
      }
      const labelP = project(cam, ring.x, ring.alt + ring.radius + 34, ring.z);
      if (labelP) {
        ctx.font = `800 ${clamp(30 * labelP.scale, 13, 34)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff3d6';
        ctx.shadowColor = 'rgba(120,70,0,0.8)'; ctx.shadowBlur = 8;
        ctx.fillText(String(index + 1), labelP.x, labelP.y);
        ctx.shadowBlur = 0;
      }
    }
  }
}

// Golden parcels bobbing under parachutes, waiting to be scooped up.
export function drawParcels(ctx, cam, mission, time) {
  PARCELS.forEach((parcel, i) => {
    if (mission.parcels?.[i]) return;
    const bob = Math.sin(time * 1.8 + i * 1.7) * 7;
    const p = project(cam, parcel.x, parcel.alt + bob, parcel.z);
    if (!p || p.forward > 4200) return;
    const s = clamp(p.scale, 0.04, 1.6);
    const box = Math.max(4, 26 * s);
    // Glow so a parcel reads against busy fields.
    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, box * 2.4);
    glow.addColorStop(0, 'rgba(255,205,80,0.5)');
    glow.addColorStop(1, 'rgba(255,205,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - box * 2.4, p.y - box * 2.4, box * 4.8, box * 4.8);
    // Parachute canopy and strings.
    ctx.beginPath();
    ctx.arc(p.x, p.y - box * 1.15, box * 0.95, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#ff8a3d'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,214,0.85)';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + side * box * 0.9, p.y - box * 1.15);
      ctx.lineTo(p.x + side * box * 0.4, p.y - box * 0.45);
      ctx.stroke();
    }
    // The crate itself, gold with a ribbon cross.
    ctx.fillStyle = '#f2b53a';
    ctx.fillRect(p.x - box / 2, p.y - box / 2, box, box);
    ctx.strokeStyle = '#9c6a14'; ctx.lineWidth = Math.max(1, 2 * s);
    ctx.strokeRect(p.x - box / 2, p.y - box / 2, box, box);
    ctx.fillStyle = '#c94f26';
    ctx.fillRect(p.x - box * 0.09, p.y - box / 2, box * 0.18, box);
    ctx.fillRect(p.x - box / 2, p.y - box * 0.09, box, box * 0.18);
    // Sparkles.
    for (let k = 0; k < 3; k++) {
      const a = time * 2.6 + i + k * 2.1;
      const sx = p.x + Math.cos(a) * box * 1.15, sy = p.y + Math.sin(a) * box * 0.8;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, 2.6 * s), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,240,180,0.9)'; ctx.fill();
    }
  });
}

export function drawClouds(ctx, cam, time) {
  const drawn = [];
  for (const cloud of CLOUDS) {
    const drift = (time * 7) % 9000;
    const x = ((cloud.x + drift + 4500) % 9000) - 4500;
    const p = project(cam, x, cloud.alt, cloud.z);
    if (p && p.forward < 6200) drawn.push({ cloud, p });
  }
  drawn.sort((a, b) => b.p.forward - a.p.forward);
  for (const { cloud, p } of drawn) {
    const w = cloud.size * p.scale, h = w * 0.3;
    const alpha = clamp(1.15 - p.forward / 6200, 0.35, 0.9);
    // Shaded belly first, then sunlit tops.
    ctx.fillStyle = `rgba(196,214,230,${alpha * 0.85})`;
    for (const [ox, oy, s] of [[0, 0.16, 1], [-0.42, 0.24, 0.68], [0.44, 0.22, 0.74]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h, w * 0.5 * s, h * 0.58 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(255,252,246,${alpha})`;
    for (const [ox, oy, s] of [[0, 0, 1], [-0.42, 0.12, 0.68], [0.44, 0.1, 0.74], [0.1, -0.22, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h, w * 0.5 * s, h * 0.62 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Wingtip vapour trail recorded by the main loop.
export function drawTrail(ctx, cam, trail) {
  if (!trail || trail.length < 2) return;
  for (let i = 1; i < trail.length; i++) {
    const a = project(cam, trail[i - 1].x, trail[i - 1].alt, trail[i - 1].z);
    const b = project(cam, trail[i].x, trail[i].alt, trail[i].z);
    if (!a || !b) continue;
    const fade = i / trail.length;
    line(ctx, a, b, `rgba(255,255,255,${fade * 0.34})`, Math.max(1, 5 * b.scale * fade));
  }
}

// Burst particles (ring confetti, parcel sparkle, touchdown dust).
export function drawParticles(ctx, cam, particles) {
  for (const particle of particles || []) {
    const p = project(cam, particle.x, particle.alt, particle.z);
    if (!p) continue;
    const life = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.globalAlpha = life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, particle.size * p.scale * (1.6 - life * 0.6)), 0, Math.PI * 2);
    ctx.fillStyle = particle.colour;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Speed streaks at the screen edges when she is really moving.
export function drawSpeedLines(ctx, plane, width, height, time) {
  const strength = clamp((plane.speedKt - 128) / 60, 0, 1);
  if (strength <= 0) return;
  ctx.strokeStyle = `rgba(255,255,255,${0.28 * strength})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const seed = hash2(i, Math.floor(time * 9));
    const side = i % 2 === 0 ? -1 : 1;
    const x = width / 2 + side * width * (0.3 + seed * 0.19);
    const y = height * (0.14 + hash2(i, 3) * 0.7);
    const len = 26 + seed * 54 * strength;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + side * len * 0.35, y + len * 0.22);
    ctx.stroke();
  }
}

// The Emberwing from behind: orange courier livery, teal wings, spinning
// propeller blur, lit canopy, navigation lights, a strapped parcel crate,
// the pilot's fluttering scarf, drooping flaps and pop-up airbrakes.
export function drawAircraft(ctx, plane, width, height, time, scale = 1) {
  const cx = width / 2;
  const cy = height * 0.62 + plane.pitch * height * 0.1;
  const s = Math.min(width, height) / 620 * scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.82);
  ctx.scale(s, s);

  // Landing-light glow spilling ahead on low approaches.
  if (plane.alt < 340 && !plane.landed) {
    const beam = ctx.createRadialGradient(0, -120, 6, 0, -120, 230);
    beam.addColorStop(0, 'rgba(255,244,190,0.34)');
    beam.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(-230, -350, 460, 460);
  }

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
    // Flaps droop along the inner trailing edge when selected.
    if (plane.flaps) {
      ctx.beginPath();
      ctx.moveTo(side * 56, 32); ctx.lineTo(side * 148, 42);
      ctx.lineTo(side * 146, 58); ctx.lineTo(side * 58, 48);
      ctx.closePath();
      ctx.fillStyle = '#d9d2bd'; ctx.fill(); ctx.stroke();
    }
    // Airbrake panels pop up through the wing when Space is held.
    if (plane.airbrake) {
      ctx.beginPath();
      ctx.moveTo(side * 120, 16); ctx.lineTo(side * 168, 24);
      ctx.lineTo(side * 166, 2); ctx.lineTo(side * 122, -4);
      ctx.closePath();
      ctx.fillStyle = '#c94f26'; ctx.fill(); ctx.stroke();
    }
    // Navigation lights: red left, green right, both lit. The white tail
    // strobe blinks twice a second.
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
  if (Math.sin(time * Math.PI * 2) > 0.86) {
    ctx.beginPath(); ctx.arc(0, 108, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 18; ctx.fill(); ctx.shadowBlur = 0;
  }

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
  ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(0, 104);
  ctx.strokeStyle = 'rgba(255,243,214,0.8)'; ctx.lineWidth = 7; ctx.stroke();

  // The day's parcel crate strapped behind the canopy.
  ctx.fillStyle = '#b07a3f';
  ctx.fillRect(-21, 34, 42, 34);
  ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 2.5;
  ctx.strokeRect(-21, 34, 42, 34);
  ctx.beginPath();
  ctx.moveTo(-21, 51); ctx.lineTo(21, 51);
  ctx.moveTo(0, 34); ctx.lineTo(0, 68);
  ctx.strokeStyle = '#8a5a2c'; ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(-11, 41, 22, 13);
  ctx.fillStyle = '#c94f26';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('POST', 0, 48);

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
  // Pilot's head and a scarf streaming in the slipstream.
  ctx.beginPath(); ctx.arc(0, -52, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#7a4a2c'; ctx.fill();
  ctx.beginPath();
  const flutter = Math.sin(time * 13) * 7 + plane.bank * 26;
  ctx.moveTo(6, -46);
  ctx.quadraticCurveTo(26 + flutter, -30, 34 + flutter, -6 + Math.cos(time * 11) * 6);
  ctx.quadraticCurveTo(18 + flutter * 0.6, -16, 4, -34);
  ctx.closePath();
  ctx.fillStyle = '#d94f26'; ctx.fill();

  // Exhaust flicker at high power.
  if (plane.throttle > 0.55 && plane.fuel > 0) {
    const flicker = 0.6 + 0.4 * Math.sin(time * 47);
    ctx.beginPath();
    ctx.ellipse(24, -58, 7 * flicker, 16 * flicker, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,170,70,0.55)';
    ctx.fill();
  }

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
