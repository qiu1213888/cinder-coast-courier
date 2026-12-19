// Chase-view renderer. A hand-rolled perspective projection paints the
// height-field island, sea, runway, rings, village and the mail plane
// itself; there are no image assets anywhere in the game.

import { LANDMARKS, RINGS, RUNWAY, terrainHeight } from './world.js';
import { clamp, lerp } from './random.js';

export function makeCamera(plane) {
  const h = plane.heading;
  const pitch = clamp(plane.pitch * 0.55 - 0.055, -0.42, 0.42);
  const fh = { x: Math.sin(h), z: Math.cos(h) };
  const cam = {
    x: plane.x - fh.x * 44,
    y: plane.y + 15.5,
    z: plane.z - fh.z * 44,
  };
  const fwd = {
    x: fh.x * Math.cos(pitch),
    y: Math.sin(pitch),
    z: fh.z * Math.cos(pitch),
  };
  const right = { x: fwd.z, y: 0, z: -fwd.x };
  const rl = Math.hypot(right.x, right.z) || 1;
  right.x /= rl;
  right.z /= rl;
  const up = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  return { cam, fwd, right, up, focal: 880 };
}

export function project(camera, W, H, x, y, z) {
  const dx = x - camera.cam.x;
  const dy = y - camera.cam.y;
  const dz = z - camera.cam.z;
  const cz = dx * camera.fwd.x + dy * camera.fwd.y + dz * camera.fwd.z;
  if (cz < 3) return null;
  const cx = dx * camera.right.x + dy * camera.right.y + dz * camera.right.z;
  const cy = dx * camera.up.x + dy * camera.up.y + dz * camera.up.z;
  return {
    x: W / 2 + (cx / cz) * camera.focal,
    y: H * 0.455 - (cy / cz) * camera.focal,
    z: cz,
    s: camera.focal / cz,
  };
}

function poly(ctx, points, fill, stroke) {
  if (points.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  return true;
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

// Terrain vertex heights are cached once; the grid is 150 m cells over
// the whole island, near enough that hills read as real relief.
const GRID = { min: -2250, step: 150, n: 31 };
let gridHeights = null;
function heights() {
  if (gridHeights) return gridHeights;
  gridHeights = [];
  for (let j = 0; j < GRID.n; j++) {
    const row = [];
    for (let i = 0; i < GRID.n; i++) {
      row.push(terrainHeight(GRID.min + i * GRID.step, GRID.min + j * GRID.step));
    }
    gridHeights.push(row);
  }
  return gridHeights;
}

function terrainColour(h, slope, i, j, x, z) {
  const checker = ((i * 7 + j * 13) % 5) / 5;
  let base;
  if (h < -3) base = checker > 0.5 ? '#4a84ad' : '#457da6'; // open sea
  else if (h < 1.5) base = '#c9b183'; // wet sand under the shallows
  else if (h < 7) base = '#e0c896'; // beach
  else if (h < 34) base = checker > 0.55 ? '#79a75a' : '#6d9c52'; // pasture
  else if (h < 85) base = checker > 0.5 ? '#55804a' : '#4c7845'; // pine country
  else if (h < 165) base = '#6d7a5e'; // scrub
  else if (h < 260) base = '#7b7268'; // rock
  else base = '#5d554e'; // cinder
  // Dark ash apron around the volcano cone.
  const ash = Math.hypot(x + 880, z - 1080);
  if (ash < 620 && h > 90) base = ash < 300 ? '#4c453f' : '#655c50';
  const f = clamp(1.08 - slope * 0.0035, 0.62, 1.12);
  return shade(base, f);
}

function drawSkyAndSea(ctx, W, H, camera, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, '#7fb2dd');
  sky.addColorStop(0.45, '#a8cbe8');
  sky.addColorStop(0.78, '#f6d9a8');
  sky.addColorStop(1, '#f9c489');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Low dawn sun in the east, with a soft halo.
  const sun = project(camera, W, H, camera.cam.x + 4200, 620, camera.cam.z + 900);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    halo.addColorStop(0, 'rgba(255,236,180,0.95)');
    halo.addColorStop(0.25, 'rgba(255,205,120,0.55)');
    halo.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
  }
  // The sea is one vast quad at y=0; the island mesh paints over it.
  const c = camera.cam;
  const sea = [
    project(camera, W, H, c.x - 7000, 0, c.z - 7000),
    project(camera, W, H, c.x + 7000, 0, c.z - 7000),
    project(camera, W, H, c.x + 7000, 0, c.z + 7000),
    project(camera, W, H, c.x - 7000, 0, c.z + 7000),
  ];
  // A quad straddling the camera projects badly, so fall back to a
  // horizon band whose top edge follows the camera pitch.
  const horizon = H * 0.455 + Math.tan(-Math.asin(clamp(camera.fwd.y, -1, 1))) * camera.focal * 0.32;
  const grad = ctx.createLinearGradient(0, horizon, 0, H);
  grad.addColorStop(0, '#5d93b8');
  grad.addColorStop(0.35, '#3f7ba6');
  grad.addColorStop(1, '#2c5f88');
  ctx.fillStyle = grad;
  ctx.fillRect(0, Math.max(horizon, H * 0.68), W, H);
  if (sea.every(Boolean)) poly(ctx, sea, 'rgba(70,130,175,0.35)');
  // Dawn glitter: short deterministic strokes on the water.
  ctx.strokeStyle = 'rgba(255,225,160,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 70; i++) {
    const a = i * 2.39996;
    const r = 1500 + (i % 13) * 130;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (terrainHeight(x, z) > 2) continue;
    const p = project(camera, W, H, x, 0.6, z);
    if (!p || p.x < -40 || p.x > W + 40 || p.y < horizon || p.y > H) continue;
    const w = clamp(p.s * 26, 3, 34) * (0.7 + 0.3 * Math.sin(t * 1.7 + i));
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y);
    ctx.lineTo(p.x + w / 2, p.y);
    ctx.stroke();
  }
}

function drawTerrain(ctx, W, H, camera) {
  // Cells straddling the camera cannot project; when the camera is over
  // land, a pasture sheet underneath stops the sea showing through.
  if (terrainHeight(camera.cam.x, camera.cam.z) > 2) {
    const horizon = H * 0.455 + Math.tan(-Math.asin(clamp(camera.fwd.y, -1, 1))) * camera.focal * 0.32;
    ctx.fillStyle = '#6d9c52';
    ctx.fillRect(0, Math.max(horizon, H * 0.68), W, H);
  }
  const hs = heights();
  const cells = [];
  for (let j = 0; j < GRID.n - 1; j++) {
    for (let i = 0; i < GRID.n - 1; i++) {
      const x0 = GRID.min + i * GRID.step;
      const z0 = GRID.min + j * GRID.step;
      const cx = x0 + GRID.step / 2;
      const cz = z0 + GRID.step / 2;
      const dist = Math.hypot(cx - camera.cam.x, cz - camera.cam.z);
      if (dist > 3400) continue;
      const corners = [
        [x0, hs[j][i], z0],
        [x0 + GRID.step, hs[j][i + 1], z0],
        [x0 + GRID.step, hs[j + 1][i + 1], z0 + GRID.step],
        [x0, hs[j + 1][i], z0 + GRID.step],
      ];
      const pts = corners.map(([x, y, z]) => project(camera, W, H, x, y, z));
      if (pts.some((p) => !p)) continue;
      const avgH = (hs[j][i] + hs[j][i + 1] + hs[j + 1][i] + hs[j + 1][i + 1]) / 4;
      const slope = Math.max(
        Math.abs(hs[j][i + 1] - hs[j][i]),
        Math.abs(hs[j + 1][i] - hs[j][i]),
      );
      cells.push({
        pts,
        depth: Math.max(...pts.map((p) => p.z)),
        colour: terrainColour(avgH, slope, i, j, cx, cz),
      });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const cell of cells) poly(ctx, cell.pts, cell.colour, 'rgba(40,60,40,0.10)');
}

function drawRunway(ctx, W, H, camera, t) {
  const P = (x, y, z) => project(camera, W, H, x, y, z);
  const y = RUNWAY.elevation + 0.35;
  // Apron and taxiway first, under the strip itself.
  poly(ctx, [P(-170, y - 0.1, -360), P(-24, y - 0.1, -360), P(-24, y - 0.1, -120), P(-170, y - 0.1, -120)], '#8d9299');
  poly(ctx, [P(24, y - 0.1, 150), P(150, y - 0.1, 150), P(150, y - 0.1, 330), P(24, y - 0.1, 330)], '#8d9299');
  // Strip in alternating slabs so speed over it is easy to judge.
  const seg = 46;
  for (let z = RUNWAY.zMin; z < RUNWAY.zMax; z += seg) {
    const tone = Math.round((z - RUNWAY.zMin) / seg) % 2 ? '#4a4f57' : '#535963';
    poly(ctx, [
      P(-RUNWAY.halfWidth, y, z), P(RUNWAY.halfWidth, y, z),
      P(RUNWAY.halfWidth, y, z + seg), P(-RUNWAY.halfWidth, y, z + seg),
    ], tone);
  }
  // Edge lines, centreline dashes and threshold piano keys.
  for (const side of [-1, 1]) {
    poly(ctx, [
      P(side * (RUNWAY.halfWidth - 1.4), y + 0.05, RUNWAY.zMin),
      P(side * RUNWAY.halfWidth, y + 0.05, RUNWAY.zMin),
      P(side * RUNWAY.halfWidth, y + 0.05, RUNWAY.zMax),
      P(side * (RUNWAY.halfWidth - 1.4), y + 0.05, RUNWAY.zMax),
    ], '#f2ead2');
  }
  for (let z = RUNWAY.zMin + 30; z < RUNWAY.zMax - 30; z += 62) {
    poly(ctx, [P(-1.1, y + 0.06, z), P(1.1, y + 0.06, z), P(1.1, y + 0.06, z + 30), P(-1.1, y + 0.06, z + 30)], '#f7f0d8');
  }
  for (const end of [RUNWAY.zMin, RUNWAY.zMax]) {
    const dir = end === RUNWAY.zMin ? 1 : -1;
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      poly(ctx, [
        P(i * 4.6 - 1.4, y + 0.06, end + dir * 8), P(i * 4.6 + 1.4, y + 0.06, end + dir * 8),
        P(i * 4.6 + 1.4, y + 0.06, end + dir * 42), P(i * 4.6 - 1.4, y + 0.06, end + dir * 42),
      ], '#f7f0d8');
    }
  }
  // Glowing edge lights, brighter in the dawn gloom.
  for (let z = RUNWAY.zMin; z <= RUNWAY.zMax; z += 76) {
    for (const side of [-1, 1]) {
      const p = P(side * (RUNWAY.halfWidth + 3), y + 1.2, z);
      if (!p) continue;
      const r = clamp(p.s * 1.6, 1.2, 5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,205,110,0.30)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd98a';
      ctx.fill();
    }
  }
  void t;
}

function drawBox(ctx, W, H, camera, b) {
  const cos = Math.cos(b.turn || 0);
  const sin = Math.sin(b.turn || 0);
  const corner = (dx, dy, dz) => project(
    camera, W, H,
    b.x + dx * cos - dz * sin,
    b.h + dy,
    b.z + dx * sin + dz * cos,
  );
  const hw = b.w / 2;
  const hd = b.d / 2;
  const base = [corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, 0, hd), corner(-hw, 0, hd)];
  const top = [corner(-hw, b.tall, -hd), corner(hw, b.tall, -hd), corner(hw, b.tall, hd), corner(-hw, b.tall, hd)];
  if (base.some((p) => !p) || top.some((p) => !p)) return;
  const faces = [
    { pts: [base[0], base[1], top[1], top[0]], f: 0.82 },
    { pts: [base[1], base[2], top[2], top[1]], f: 0.68 },
    { pts: [base[2], base[3], top[3], top[2]], f: 0.95 },
    { pts: [base[3], base[0], top[0], top[3]], f: 0.76 },
  ];
  faces.sort((a, c) => Math.max(...c.pts.map((p) => p.z)) - Math.max(...a.pts.map((p) => p.z)));
  for (const face of faces) poly(ctx, face.pts, shade(b.paint, face.f), 'rgba(60,45,35,0.25)');
  // Pitched roof: ridge along the long axis.
  const ridgeY = b.tall + Math.min(b.w, b.d) * 0.34;
  const r0 = corner(0, ridgeY, -hd);
  const r1 = corner(0, ridgeY, hd);
  poly(ctx, [top[0], top[3], r1, r0], shade(b.roof, 0.92));
  poly(ctx, [top[1], r0, r1, top[2]], shade(b.roof, 0.74));
  poly(ctx, [top[0], r0, top[1]], shade(b.paint, 0.9));
  poly(ctx, [top[3], top[2], r1], shade(b.paint, 0.85));
  // One lit window so the village feels awake at dawn.
  const win = corner(hw * 0.35, b.tall * 0.55, hd + 0.2);
  if (win) {
    const s = clamp(win.s * 3.2, 1, 7);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(win.x - s / 2, win.y - s / 2, s, s * 1.25);
  }
}

function drawLighthouse(ctx, W, H, camera, t) {
  const { x, z } = LANDMARKS.lighthouse;
  const baseH = terrainHeight(x, z);
  const base = project(camera, W, H, x, baseH, z);
  const top = project(camera, W, H, x, baseH + 64, z);
  if (!base || !top) return;
  const wBase = clamp(base.s * 11, 2, 46);
  const wTop = clamp(top.s * 7, 1.5, 30);
  for (let i = 0; i < 5; i++) {
    const f0 = i / 5;
    const f1 = (i + 1) / 5;
    const y0 = lerp(base.y, top.y, f0);
    const y1 = lerp(base.y, top.y, f1);
    const wa = lerp(wBase, wTop, f0) / 2;
    const wb = lerp(wBase, wTop, f1) / 2;
    poly(ctx, [
      { x: base.x - wa, y: y0 }, { x: base.x + wa, y: y0 },
      { x: top.x + wb, y: y1 }, { x: top.x - wb, y: y1 },
    ], i % 2 ? '#b84a3c' : '#f3ead8');
  }
  // Lamp room, gallery and a slow rotating beam.
  const lampR = clamp(top.s * 6, 2, 20);
  ctx.beginPath();
  ctx.arc(top.x, top.y - lampR * 0.7, lampR, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9a8';
  ctx.fill();
  ctx.strokeStyle = '#333c46';
  ctx.lineWidth = Math.max(1.5, lampR * 0.28);
  ctx.stroke();
  const beamA = t * 0.45;
  const bx = top.x + Math.cos(beamA) * lampR * 16;
  const by = top.y - lampR * 0.7 + Math.sin(beamA) * lampR * 2.4;
  const beam = ctx.createLinearGradient(top.x, top.y, bx, by);
  beam.addColorStop(0, 'rgba(255,240,180,0.5)');
  beam.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - lampR * 0.7);
  ctx.lineTo(bx, by - lampR * 2.2);
  ctx.lineTo(bx, by + lampR * 2.2);
  ctx.closePath();
  ctx.fill();
}

function drawScenery(ctx, W, H, camera, scenery, t) {
  const items = [];
  for (const tree of scenery.trees) {
    const d = Math.hypot(tree.x - camera.cam.x, tree.z - camera.cam.z);
    if (d > 2100) continue;
    const p = project(camera, W, H, tree.x, tree.h, tree.z);
    if (p) items.push({ kind: 'tree', p, tree });
  }
  for (const house of scenery.houses) {
    const d = Math.hypot(house.x - camera.cam.x, house.z - camera.cam.z);
    if (d > 2600) continue;
    const p = project(camera, W, H, house.x, house.h, house.z);
    if (p) items.push({ kind: 'house', p, house });
  }
  for (const boat of scenery.boats) {
    const p = project(camera, W, H, boat.x, 0, boat.z);
    if (p) items.push({ kind: 'boat', p, boat });
  }
  items.sort((a, b) => b.p.z - a.p.z);
  for (const item of items) {
    if (item.kind === 'house') {
      drawBox(ctx, W, H, camera, item.house);
    } else if (item.kind === 'boat') {
      const { p, boat } = item;
      const s = clamp(p.s * 16, 1, 30);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = boat.tone > 0.5 ? '#e8dcc3' : '#9db8c6';
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.lineTo(s * 0.6, s * 0.34);
      ctx.lineTo(-s * 0.6, s * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(50,60,70,0.8)';
      ctx.lineWidth = Math.max(1, s * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -s * 1.5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(250,246,235,0.95)';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.5);
      ctx.lineTo(s * 0.85, -s * 0.15);
      ctx.lineTo(0, -s * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      const { p, tree } = item;
      const s = clamp(p.s * 17 * tree.s, 1, 64);
      if (s < 2.2) continue;
      const green = tree.tone > 0.6 ? '#2f5d3a' : tree.tone > 0.3 ? '#38684a' : '#2a5238';
      ctx.strokeStyle = '#5a4230';
      ctx.lineWidth = Math.max(1, s * 0.09);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - s * 0.32);
      ctx.stroke();
      ctx.fillStyle = green;
      for (let tier = 0; tier < 3; tier++) {
        const wTier = s * (0.62 - tier * 0.15);
        const yBase = p.y - s * (0.22 + tier * 0.27);
        ctx.beginPath();
        ctx.moveTo(p.x - wTier / 2, yBase);
        ctx.lineTo(p.x + wTier / 2, yBase);
        ctx.lineTo(p.x, yBase - s * 0.42);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  // Airfield buildings: hangars, tower with lit cab, windsock.
  for (const hgr of LANDMARKS.hangars) {
    drawBox(ctx, W, H, camera, {
      x: hgr.x, z: hgr.z, h: RUNWAY.elevation, w: 74, d: 52, tall: 20,
      paint: '#a8b0a4', roof: '#6b4a3e', turn: 0,
    });
  }
  const tw = LANDMARKS.tower;
  drawBox(ctx, W, H, camera, {
    x: tw.x, z: tw.z, h: RUNWAY.elevation, w: 20, d: 20, tall: 42,
    paint: '#e3d7bd', roof: '#4c5a66', turn: 0.2,
  });
  const cab = project(camera, W, H, tw.x, RUNWAY.elevation + 47, tw.z);
  if (cab) {
    const s = clamp(cab.s * 15, 2, 34);
    ctx.fillStyle = '#2c4a5e';
    ctx.fillRect(cab.x - s / 2, cab.y - s * 0.32, s, s * 0.64);
    ctx.fillStyle = 'rgba(255,217,138,0.9)';
    ctx.fillRect(cab.x - s * 0.38, cab.y - s * 0.2, s * 0.76, s * 0.34);
  }
  const ws = LANDMARKS.windsock;
  const poleBase = project(camera, W, H, ws.x, RUNWAY.elevation, ws.z);
  const poleTop = project(camera, W, H, ws.x, RUNWAY.elevation + 13, ws.z);
  if (poleBase && poleTop) {
    ctx.strokeStyle = '#e8e2d2';
    ctx.lineWidth = Math.max(1.2, poleTop.s * 0.8);
    ctx.beginPath();
    ctx.moveTo(poleBase.x, poleBase.y);
    ctx.lineTo(poleTop.x, poleTop.y);
    ctx.stroke();
    const flap = Math.sin(t * 3.1) * 0.16;
    const len = clamp(poleTop.s * 11, 3, 40);
    for (let i = 0; i < 4; i++) {
      const x0 = poleTop.x + (len * i) / 4;
      const x1 = poleTop.x + (len * (i + 1)) / 4;
      const w0 = len * 0.16 * (1 - i * 0.18);
      const w1 = len * 0.16 * (1 - (i + 1) * 0.18);
      const y0 = poleTop.y + Math.sin(flap + i * 0.5) * len * 0.05;
      const y1 = poleTop.y + Math.sin(flap + (i + 1) * 0.5) * len * 0.05;
      poly(ctx, [
        { x: x0, y: y0 - w0 }, { x: x1, y: y1 - w1 },
        { x: x1, y: y1 + w1 }, { x: x0, y: y0 + w0 },
      ], i % 2 ? '#f3ead8' : '#d96c33');
    }
  }
  drawLighthouse(ctx, W, H, camera, t);
}

function ringBasis(index) {
  const ring = RINGS[index];
  const prev = index === 0
    ? { x: 0, y: 60, z: RUNWAY.zMax }
    : RINGS[index - 1];
  let nx = ring.x - prev.x;
  let ny = ring.y - prev.y;
  let nz = ring.z - prev.z;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  // u is horizontal, perpendicular to the route; v completes the plane.
  let ux = nz;
  let uz = -nx;
  const ul = Math.hypot(ux, uz) || 1;
  ux /= ul; uz /= ul;
  const v = {
    x: ny * uz - nz * 0,
    y: nz * ux - nx * uz,
    z: nx * 0 - ny * ux,
  };
  return { n: { x: nx, y: ny, z: nz }, u: { x: ux, y: 0, z: uz }, v };
}

function drawRings(ctx, W, H, camera, state, t) {
  const order = RINGS.map((ring, i) => ({ ring, i }))
    .sort((a, b) => {
      const da = Math.hypot(a.ring.x - camera.cam.x, a.ring.z - camera.cam.z);
      const db = Math.hypot(b.ring.x - camera.cam.x, b.ring.z - camera.cam.z);
      return db - da;
    });
  for (const { ring, i } of order) {
    const done = i < state.ringsDone;
    const next = i === state.ringsDone && state.ringsDone < RINGS.length;
    const { u, v } = ringBasis(i);
    const pts = [];
    for (let k = 0; k <= 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      const px = ring.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * ring.r;
      const py = ring.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * ring.r;
      const pz = ring.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * ring.r;
      pts.push(project(camera, W, H, px, py, pz));
    }
    if (pts.some((p) => !p)) continue;
    const centre = project(camera, W, H, ring.x, ring.y, ring.z);
    const pulse = next ? 0.5 + 0.5 * Math.sin(t * 4) : 0;
    const colour = done ? 'rgba(120,220,150,0.55)' : next ? '#ffc94d' : 'rgba(110,220,215,0.75)';
    ctx.save();
    ctx.lineJoin = 'round';
    if (next) {
      ctx.strokeStyle = `rgba(255,180,60,${0.28 + pulse * 0.3})`;
      ctx.lineWidth = clamp(centre.s * 7, 4, 26);
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(centre.s * (next ? 3.4 : 2.4), 1.6, 13);
    ctx.beginPath();
    pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    // Pennant flags around the hoop, alternating cream and rust.
    for (let k = 0; k < 12; k++) {
      const p = pts[Math.floor((k / 12) * 44)];
      const s = clamp(centre.s * 5, 1.5, 15);
      ctx.fillStyle = k % 2 ? '#f3ead8' : '#d96c33';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + s, p.y + s * 0.32);
      ctx.lineTo(p.x, p.y + s * 0.64);
      ctx.closePath();
      ctx.fill();
    }
    if (centre && centre.z < 2400) {
      ctx.font = `700 ${clamp(centre.s * 11, 11, 30)}px "Trebuchet MS", Verdana, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = done ? 'rgba(190,255,205,0.9)' : '#fff6dd';
      ctx.strokeStyle = 'rgba(30,40,55,0.65)';
      ctx.lineWidth = 3;
      const label = done ? '✓' : String(i + 1);
      ctx.strokeText(label, centre.x, centre.y - ring.r * centre.s - 8);
      ctx.fillText(label, centre.x, centre.y - ring.r * centre.s - 8);
    }
    ctx.restore();
  }
}

function drawClouds(ctx, W, H, camera, scenery, t) {
  for (const cloud of scenery.clouds) {
    const x = cloud.x + ((t * cloud.drift) % 400);
    const p = project(camera, W, H, x, cloud.y, cloud.z);
    if (!p || p.z > 4200) continue;
    const s = clamp(p.s * cloud.s, 4, 340);
    ctx.fillStyle = 'rgba(255,250,240,0.82)';
    for (const [ox, oy, r] of [[-0.42, 0.08, 0.34], [-0.12, -0.1, 0.44], [0.24, -0.04, 0.4], [0.52, 0.1, 0.3]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, r * s, r * s * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(246,205,170,0.5)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.14, s * 0.62, s * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // A loose skein of gulls near the harbour, wings beating.
  ctx.strokeStyle = 'rgba(45,60,75,0.85)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const gx = 900 + i * 55 + Math.sin(t * 0.4 + i) * 30;
    const gz = -300 + i * 38 + Math.cos(t * 0.33 + i * 1.7) * 26;
    const p = project(camera, W, H, gx, 240 + Math.sin(t + i) * 7, gz);
    if (!p) continue;
    const s = clamp(p.s * 7, 2, 20);
    const flap = Math.sin(t * 7 + i * 1.3) * s * 0.55;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.2, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.2, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

function drawPlaneShadow(ctx, W, H, camera, plane) {
  const ground = Math.max(terrainHeight(plane.x, plane.z), 0);
  const p = project(camera, W, H, plane.x + 14, ground + 0.6, plane.z - 8);
  if (!p) return;
  const heightAbove = clamp(plane.y - ground, 0, 420);
  const s = clamp(p.s * 30 * (1 - heightAbove / 900), 4, 190);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-plane.heading * 0.12);
  ctx.fillStyle = `rgba(25,35,30,${clamp(0.34 - heightAbove / 1400, 0.05, 0.34)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, s, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.1, s * 0.16, s * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// The mail plane from behind and slightly above: cream fuselage, rust
// wings, spinning prop disc at the nose, lit navigation lamps.
function drawPlane(ctx, W, H, state, t) {
  const plane = state.plane;
  const cx = W / 2 + clamp(-plane.bank, -1, 1) * 26;
  const cy = H * 0.63 + clamp(plane.pitch, -0.5, 0.5) * 42;
  const scale = state.mode === 'title' ? 0.8 : 0.87;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(clamp(plane.bank, -1.15, 1.15) * 0.82);
  ctx.scale(scale, scale);
  const bob = plane.onGround ? Math.sin(t * 31) * clamp(plane.speed, 0, 30) * 0.03 : Math.sin(t * 2.1) * 1.6;
  ctx.translate(0, bob);

  const cream = '#f3e5c3';
  const creamDark = '#dcc493';
  const rust = '#c6532f';
  const rustDark = '#9c3f22';
  const ink = '#26313d';

  // Exhaust puffs trailing from the cowling when the engine works hard.
  if (plane.throttle > 0.25 && state.mode !== 'title') {
    for (let i = 0; i < 6; i++) {
      const f = ((t * 2.4 + i / 6) % 1);
      ctx.beginPath();
      ctx.arc(16 + f * 26, -58 + f * 120, 3 + f * 13, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(240,238,230,${0.20 * (1 - f)})`;
      ctx.fill();
    }
  }

  // Main wing, slightly swept, with ailerons and registration letters.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 18, -34);
    ctx.lineTo(side * 196, -6);
    ctx.quadraticCurveTo(side * 208, -2, side * 204, 10);
    ctx.lineTo(side * 188, 24);
    ctx.lineTo(side * 20, 16);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -36, 0, 26);
    g.addColorStop(0, rust);
    g.addColorStop(1, rustDark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,20,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Cream tip and aileron hinge line.
    ctx.beginPath();
    ctx.moveTo(side * 168, -12);
    ctx.lineTo(side * 204, 2);
    ctx.lineTo(side * 196, 20);
    ctx.lineTo(side * 164, 14);
    ctx.closePath();
    ctx.fillStyle = cream;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(side * 70, 12);
    ctx.lineTo(side * 186, 20);
    ctx.strokeStyle = 'rgba(70,35,22,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Roundel.
    ctx.beginPath();
    ctx.arc(side * 118, 2, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#2e5f7a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 118, 2, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = cream;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 118, 2, 5, 0, Math.PI * 2);
    ctx.fillStyle = rust;
    ctx.fill();
  };
  wing(-1);
  wing(1);
  ctx.save();
  ctx.fillStyle = 'rgba(243,229,195,0.92)';
  ctx.font = '700 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CC-7', -86, 8);
  ctx.fillText('MAIL', 86, 8);
  ctx.restore();

  // Tailplane and fin, closest to the camera so drawn larger.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 10, 92);
    ctx.lineTo(side * 84, 112);
    ctx.lineTo(side * 80, 128);
    ctx.lineTo(side * 12, 122);
    ctx.closePath();
    ctx.fillStyle = rust;
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,20,0.5)';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.quadraticCurveTo(7, 96, 5, 132);
  ctx.lineTo(-5, 132);
  ctx.quadraticCurveTo(-7, 96, 0, 58);
  ctx.closePath();
  ctx.fillStyle = rustDark;
  ctx.fill();

  // Fuselage tapering from the tail up to the engine cowling.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, creamDark);
  body.addColorStop(0.42, cream);
  body.addColorStop(0.62, '#fbf0d2');
  body.addColorStop(1, creamDark);
  ctx.beginPath();
  ctx.moveTo(0, -104);
  ctx.quadraticCurveTo(27, -96, 29, -52);
  ctx.quadraticCurveTo(27, 18, 15, 92);
  ctx.quadraticCurveTo(9, 128, 0, 134);
  ctx.quadraticCurveTo(-9, 128, -15, 92);
  ctx.quadraticCurveTo(-27, 18, -29, -52);
  ctx.quadraticCurveTo(-27, -96, 0, -104);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,65,40,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Rust cheatline along the spine.
  ctx.beginPath();
  ctx.moveTo(-7, -88);
  ctx.quadraticCurveTo(0, -94, 7, -88);
  ctx.lineTo(5, 96);
  ctx.quadraticCurveTo(0, 104, -5, 96);
  ctx.closePath();
  ctx.fillStyle = 'rgba(198,83,47,0.9)';
  ctx.fill();

  // Canopy glass with a dawn glint, and the pilot's helmet inside.
  ctx.beginPath();
  ctx.ellipse(0, -38, 17, 34, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-16, -70, 16, -6);
  glass.addColorStop(0, '#bfe0ee');
  glass.addColorStop(0.55, '#5d8aa8');
  glass.addColorStop(1, '#33566e');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -30, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = '#7a4a2e';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-6, -52, 4.5, 15, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();

  // Engine cowling and the blurred propeller disc at the nose.
  ctx.beginPath();
  ctx.ellipse(0, -96, 24, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = rust;
  ctx.fill();
  ctx.strokeStyle = rustDark;
  ctx.stroke();
  const propSpeed = state.mode === 'title' ? 2.5 : 6 + plane.throttle * 46;
  ctx.save();
  ctx.translate(0, -108);
  ctx.beginPath();
  ctx.ellipse(0, 0, 58, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,42,48,0.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,42,48,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const a = t * propSpeed + i * Math.PI;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 30, Math.sin(a) * 6.5, 30, 4.6, Math.atan2(Math.sin(a) * 6.5, Math.cos(a) * 30), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(52,44,38,0.75)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#d9d2c0';
  ctx.fill();
  ctx.restore();

  // Fixed gear with spats, always down on this little mail plane.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 20, 22);
    ctx.lineTo(side * 44, 66);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 47, 76, 11, 19, side * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = rust;
    ctx.fill();
    ctx.strokeStyle = rustDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 47, 88, 8, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#22262c';
    ctx.fill();
  }

  // Navigation lamps: red port, green starboard, blinking beacon.
  const blink = Math.sin(t * 5.2) > 0.25;
  const lamp = (x, y, colour, on) => {
    ctx.beginPath();
    ctx.arc(x, y, on ? 9 : 5, 0, Math.PI * 2);
    ctx.fillStyle = on ? colour : 'rgba(60,60,60,0.5)';
    ctx.fill();
    if (on) {
      ctx.beginPath();
      ctx.arc(x, y, 17, 0, Math.PI * 2);
      ctx.fillStyle = colour.replace('1)', '0.22)');
      ctx.fill();
    }
  };
  lamp(-204, 4, 'rgba(255,70,55,1)', true);
  lamp(204, 4, 'rgba(70,255,140,1)', true);
  lamp(0, 128, 'rgba(255,90,60,1)', blink);
  ctx.restore();
}

export function drawScene(ctx, W, H, state, t) {
  const camera = makeCamera(state.plane);
  drawSkyAndSea(ctx, W, H, camera, t);
  drawTerrain(ctx, W, H, camera);
  drawRunway(ctx, W, H, camera, t);
  drawScenery(ctx, W, H, camera, state.scenery, t);
  drawRings(ctx, W, H, camera, state, t);
  drawClouds(ctx, W, H, camera, state.scenery, t);
  drawPlaneShadow(ctx, W, H, camera, state.plane);
  drawPlane(ctx, W, H, state, t);
  return camera;
}
