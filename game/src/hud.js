// Instruments and overlays: lit gauges on a leather dashboard, a compass
// tape, objective card, minimap, title / help / pause / result panels.
// Every number the brief asks for — altitude, speed, heading — is here.

import { RINGS, RUNWAY } from './world.js';
import { clamp } from './random.js';
import { project } from './render.js';

const SANS = '"Trebuchet MS", Verdana, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

export function playButton(W, H) {
  return { x: W * 0.085, y: H * 0.655, w: 252, h: 56 };
}
export function restartButton(W, H) {
  return { x: W / 2 - 126, y: H * 0.66, w: 252, h: 56 };
}
export function iconButtons(W) {
  return [
    { id: 'pause', x: W - 168, y: 16, w: 44, h: 44, label: '❚❚' },
    { id: 'help', x: W - 114, y: 16, w: 44, h: 44, label: '?' },
    { id: 'mute', x: W - 60, y: 16, w: 44, h: 44, label: '♪' },
  ];
}

function panel(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function text(ctx, str, x, y, font, colour, align = 'left') {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function headingDeg(plane) {
  return ((plane.heading * 180) / Math.PI % 360 + 360) % 360;
}
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function drawCompass(ctx, W, state) {
  const w = 380;
  const x = W / 2 - w / 2;
  const y = 14;
  panel(ctx, x, y, w, 46, 10, 'rgba(24,32,44,0.78)', 'rgba(255,220,160,0.45)');
  const hdg = headingDeg(state.plane);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, 38, 8);
  ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const px = W / 2 + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * 3.1;
    if (px < x + 8 || px > x + w - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? '#ffd98a' : 'rgba(240,230,205,0.55)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + 34);
    ctx.lineTo(px, y + (major ? 22 : 28));
    ctx.stroke();
    if (major) {
      text(ctx, COMPASS[deg / 45], px, y + 19, `700 15px ${SANS}`, '#ffe9b8', 'center');
    } else if (deg % 30 === 0) {
      text(ctx, String(deg).padStart(3, '0'), px, y + 19, `600 11px ${SANS}`, 'rgba(240,230,205,0.8)', 'center');
    }
  }
  ctx.restore();
  // Fixed lubber line and the numeric heading readout.
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + 44);
  ctx.lineTo(W / 2 + 8, y + 44);
  ctx.lineTo(W / 2, y + 34);
  ctx.closePath();
  ctx.fillStyle = '#ffc94d';
  ctx.fill();
  panel(ctx, W / 2 - 44, y + 48, 88, 26, 7, 'rgba(24,32,44,0.82)', 'rgba(255,220,160,0.4)');
  text(ctx, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + 66, `700 15px ${SANS}`, '#ffe9b8', 'center');
}

function gauge(ctx, cx, cy, r, label, value, unit, frac, warn) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1b2431';
  ctx.fill();
  ctx.strokeStyle = warn ? '#ff7a5c' : '#c9a86a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 5, 0, Math.PI * 2);
  ctx.fillStyle = '#f3ead2';
  ctx.fill();
  // Tick ring and the needle sweeping -120°..+120°.
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (0.75 + (i / 10) * 1.5);
    ctx.strokeStyle = '#5a4a33';
    ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11));
    ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    ctx.stroke();
  }
  const na = Math.PI * (0.75 + clamp(frac, 0, 1) * 1.5);
  ctx.strokeStyle = '#c6532f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 12), cy + Math.sin(na) * (r - 12));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#26313d';
  ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, `700 10px ${SANS}`, '#7a5c33', 'center');
  text(ctx, value, cx, cy + r + 17, `700 16px ${SANS}`, warn ? '#ffb59d' : '#ffe9b8', 'center');
  text(ctx, unit, cx, cy + r + 31, `600 10px ${SANS}`, 'rgba(240,230,205,0.75)', 'center');
}

function drawDashboard(ctx, W, H, state) {
  const plane = state.plane;
  const top = H - 118;
  const grad = ctx.createLinearGradient(0, top, 0, H);
  grad.addColorStop(0, 'rgba(43,34,28,0.94)');
  grad.addColorStop(0.12, 'rgba(58,44,34,0.96)');
  grad.addColorStop(1, 'rgba(30,23,19,0.98)');
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, top + 26);
  ctx.quadraticCurveTo(W / 2, top - 22, W, top + 26);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Brass rivets along the coaming.
  ctx.fillStyle = '#c9a86a';
  for (let x = 36; x < W; x += 72) {
    ctx.beginPath();
    ctx.arc(x, top + 16 - Math.sin((x / W) * Math.PI) * 17, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const altFt = Math.max(0, Math.round((plane.y - RUNWAY.elevation) * 3.281));
  const knots = Math.round(plane.speed * 1.944);
  const vsi = Math.round(plane.vspeed * 196.85);
  const cy = top + 43;
  gauge(ctx, 118, cy, 37, 'ALTITUDE', String(altFt), 'feet', altFt / 1600, false);
  gauge(ctx, 252, cy, 37, 'AIRSPEED', String(knots), 'knots', knots / 170, state.stall);
  gauge(ctx, W - 252, cy, 37, 'VERT SPEED', `${vsi > 0 ? '+' : ''}${vsi}`, 'ft/min', 0.5 + vsi / 2400, vsi < -900);
  gauge(ctx, W - 118, cy, 37, 'FUEL', `${Math.round(state.fuel)}%`, 'tank', state.fuel / 100, state.fuel < 18);
  // Throttle quadrant in the middle: a brass lever in a slotted arc.
  const qx = W / 2;
  text(ctx, 'THROTTLE', qx, top + 30, `700 11px ${SANS}`, '#ffd98a', 'center');
  panel(ctx, qx - 110, top + 40, 220, 20, 10, '#1b2431', 'rgba(201,168,106,0.7)');
  const fillW = 212 * clamp(plane.throttle, 0, 1);
  if (fillW > 4) {
    panel(ctx, qx - 106, top + 44, fillW, 12, 6, plane.throttle > 0.85 ? '#ff9a4d' : '#ffc94d');
  }
  const leverX = qx - 106 + fillW;
  ctx.beginPath();
  ctx.arc(leverX, top + 50, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#8c4a2e';
  ctx.fill();
  ctx.strokeStyle = '#e8c98a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, `${Math.round(plane.throttle * 100)}%`, qx, top + 84, `700 17px ${SANS}`, '#ffe9b8', 'center');
  text(ctx, plane.onGround ? 'ON GROUND — W/S throttle · ↑ climb' : '←/→ bank · ↑/↓ pitch · W/S throttle', qx, top + 104, `600 12px ${SANS}`, 'rgba(240,230,205,0.72)', 'center');
  // Artificial horizon ball left of the throttle.
  const hx = qx - 196;
  const hy = cy;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, 34, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-plane.bank);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * 44;
  ctx.fillStyle = '#7fb2dd';
  ctx.fillRect(-60, -60 + pitchPx, 120, 60);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-60, pitchPx, 120, 60);
  ctx.strokeStyle = '#f7ead2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-60, pitchPx);
  ctx.lineTo(60, pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(hx, hy, 34, 0, Math.PI * 2);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#ffc94d';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hx - 22, hy);
  ctx.lineTo(hx - 7, hy);
  ctx.lineTo(hx, hy + 6);
  ctx.lineTo(hx + 7, hy);
  ctx.lineTo(hx + 22, hy);
  ctx.stroke();
  text(ctx, 'ATTITUDE', hx, hy + 52, `700 10px ${SANS}`, 'rgba(240,230,205,0.75)', 'center');
}

function drawObjective(ctx, state) {
  panel(ctx, 16, 16, 308, 118, 12, 'rgba(24,32,44,0.80)', 'rgba(255,220,160,0.45)');
  text(ctx, '✉  CINDER COAST COURIER', 32, 42, `700 16px ${SANS}`, '#ffe9b8');
  const done = state.ringsDone;
  const goal = done < RINGS.length
    ? `Fly through ring ${done + 1} of ${RINGS.length}`
    : 'All mail delivered — land on the strip';
  text(ctx, goal, 32, 66, `600 15px ${SANS}`, '#f7ead2');
  // Ring pips.
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath();
    ctx.arc(42 + i * 30, 90, 10, 0, Math.PI * 2);
    ctx.fillStyle = i < done ? '#7ed491' : i === done ? '#ffc94d' : 'rgba(240,230,205,0.25)';
    ctx.fill();
    text(ctx, i < done ? '✓' : String(i + 1), 42 + i * 30, 95, `700 11px ${SANS}`, '#26313d', 'center');
  }
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  text(ctx, `Score ${state.score.toLocaleString('en-US')}`, 32, 122, `700 15px ${SANS}`, '#ffd98a');
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, 308, 122, `700 15px ${SANS}`, '#f7ead2', 'right');
}

function drawMinimap(ctx, W, H, state) {
  const cx = W - 104;
  const cy = H - 238;
  const r = 82;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(35,80,110,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,160,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.clip();
  const map = (x, z) => [cx + (x / 2400) * r, cy - (z / 2400) * r];
  // Island blob, volcano and runway.
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.72, r * 0.82, 0.15, 0, Math.PI * 2);
  ctx.fillStyle = '#5d8a52';
  ctx.fill();
  const [vx, vy] = map(-880, 1080);
  ctx.beginPath();
  ctx.arc(vx, vy, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#6b5a4a';
  ctx.fill();
  const [r0x, r0y] = map(0, RUNWAY.zMin);
  const [r1x, r1y] = map(0, RUNWAY.zMax);
  ctx.strokeStyle = '#f3ead2';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(r0x, r0y);
  ctx.lineTo(r1x, r1y);
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    const [x, y] = map(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(x, y, i === state.ringsDone ? 6 : 4.4, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ringsDone ? '#7ed491' : i === state.ringsDone ? '#ffc94d' : 'rgba(150,230,225,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,32,44,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });
  const [px, py] = map(state.plane.x, state.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3.4);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = '#fff3c4';
  ctx.fill();
  ctx.strokeStyle = '#26313d';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', cx, cy - r + 16, `700 13px ${SANS}`, '#ffe9b8', 'center');
}

function drawNextRingArrow(ctx, W, H, camera, state) {
  if (state.ringsDone >= RINGS.length || state.mode !== 'flying') return;
  const ring = RINGS[state.ringsDone];
  const p = project(camera, W, H, ring.x, ring.y, ring.z);
  const dist = Math.round(Math.hypot(ring.x - state.plane.x, ring.y - state.plane.y, ring.z - state.plane.z));
  if (p && p.x > 70 && p.x < W - 70 && p.y > 90 && p.y < H - 170) {
    // On screen: a small diamond marker with the distance.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#ffc94d';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    text(ctx, `${dist} m`, p.x, p.y + ring.r * p.s + 24, `700 14px ${SANS}`, '#ffe9b8', 'center');
    return;
  }
  // Off screen or behind: clamp an arrow to the frame edge.
  let dx;
  let dy;
  if (p) {
    dx = p.x - W / 2;
    dy = p.y - H / 2;
  } else {
    const toRing = Math.atan2(ring.x - state.plane.x, ring.z - state.plane.z);
    let rel = toRing - state.plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    dx = Math.sin(rel);
    dy = -Math.cos(rel) * 0.4 + 0.25;
  }
  const len = Math.hypot(dx, dy) || 1;
  const ax = clamp(W / 2 + (dx / len) * (W / 2 - 84), 64, W - 64);
  const ay = clamp(H / 2 + (dy / len) * (H / 2 - 150), 110, H - 190);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -13);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-12, 13);
  ctx.closePath();
  ctx.fillStyle = '#ffc94d';
  ctx.fill();
  ctx.strokeStyle = '#7a4a12';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  text(ctx, `ring ${state.ringsDone + 1} · ${dist} m`, ax, ay + 34, `700 13px ${SANS}`, '#ffe9b8', 'center');
}

function drawMessage(ctx, W, state, t) {
  if (!state.message || state.messageT <= 0) return;
  const alpha = clamp(state.messageT / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 27px ${SERIF}`;
  const w = ctx.measureText(state.message).width + 56;
  panel(ctx, W / 2 - w / 2, 104, w, 48, 12, 'rgba(24,32,44,0.82)', 'rgba(255,201,77,0.8)');
  text(ctx, state.message, W / 2, 137, `700 27px ${SERIF}`, '#ffe9b8', 'center');
  ctx.restore();
  void t;
}

function drawWarnings(ctx, W, state, t) {
  const warnings = [];
  if (state.stall && state.mode === 'flying') warnings.push('STALL — nose down, add power');
  if (state.fuel < 18 && state.mode === 'flying') warnings.push(state.fuel <= 0 ? 'ENGINE OUT — glide to the strip' : 'LOW FUEL');
  if (state.terrainWarn && state.mode === 'flying') warnings.push('TERRAIN — pull up');
  warnings.forEach((w, i) => {
    if (Math.sin(t * 6 + i) < -0.35) return;
    ctx.font = `700 19px ${SANS}`;
    const width = ctx.measureText(w).width + 44;
    panel(ctx, W / 2 - width / 2, 164 + i * 42, width, 34, 9, 'rgba(140,40,25,0.88)', '#ffb59d');
    text(ctx, w, W / 2, 188 + i * 42, `700 19px ${SANS}`, '#fff1e6', 'center');
  });
}

function bigButton(ctx, rect, label) {
  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  grad.addColorStop(0, '#e08a3c');
  grad.addColorStop(1, '#b6532a');
  panel(ctx, rect.x, rect.y, rect.w, rect.h, 14, grad, '#ffe0ae');
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 8, `700 22px ${SANS}`, '#fff8ea', 'center');
}

function drawTitle(ctx, W, H, state) {
  const x = W * 0.055;
  panel(ctx, x, H * 0.09, 560, H * 0.72, 20, 'rgba(22,30,42,0.86)', 'rgba(255,220,160,0.55)');
  text(ctx, '✉  DAWN POST · ISLE OF CINDER', x + 38, H * 0.09 + 48, `700 14px ${SANS}`, '#ffc94d');
  text(ctx, 'Cinder Coast', x + 36, H * 0.09 + 106, `700 62px ${SERIF}`, '#fff3d6');
  text(ctx, 'Courier', x + 36, H * 0.09 + 168, `700 62px ${SERIF}`, '#ffd98a');
  const lines = [
    'Eight villages wait for the morning mail. Thread every',
    'golden ring around the volcano coast, then bring the',
    'little cream-and-rust mail plane home to the strip.',
    '',
    'W / S throttle · ↑ climb · ↓ descend · ← → bank & turn',
    'Hold the mouse and drag to steer · Space wheel brake',
    'H help · M mute · Esc pause · R restart',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, x + 38, H * 0.09 + 214 + i * 27, `600 17px ${SANS}`, i < 3 ? '#f0e4c8' : 'rgba(240,228,200,0.82)');
  });
  bigButton(ctx, playButton(W, H), '▶  Start the mail run');
  text(ctx, 'or press Enter', x + 38, playButton(W, H).y + 88, `600 14px ${SANS}`, 'rgba(240,228,200,0.75)');
  void state;
}

function drawHelp(ctx, W, H) {
  panel(ctx, W / 2 - 330, H * 0.12, 660, H * 0.68, 18, 'rgba(22,30,42,0.94)', 'rgba(255,220,160,0.6)');
  text(ctx, 'How to fly the mail run', W / 2, H * 0.12 + 52, `700 32px ${SERIF}`, '#ffe9b8', 'center');
  const rows = [
    ['Take off', 'Hold W for full throttle; at 65 knots ease ↑ to lift off.'],
    ['Rings', 'Fly through the golden ring; the arrow and minimap guide you.'],
    ['Banking', '← / → (or A / D) roll the wings; the plane turns as it banks.'],
    ['Pitch', '↑ climbs, ↓ descends. Too slow and steep and she will stall.'],
    ['Mouse', 'Hold the left button and drag: up/down pitch, left/right bank.'],
    ['Landing', 'After ring 8, line up with the strip, slow below 80 knots,'],
    ['', 'flare gently and touch down on the centreline.'],
    ['Brake', 'Space on the ground.  R restarts, Esc pauses, M mutes.'],
    ['Scoring', '1,000 a ring, centre bonus, smooth-landing and time bonus.'],
  ];
  rows.forEach(([k, v], i) => {
    const y = H * 0.12 + 104 + i * 38;
    text(ctx, k, W / 2 - 292, y, `700 16px ${SANS}`, '#ffc94d');
    text(ctx, v, W / 2 - 150, y, `600 16px ${SANS}`, '#f0e4c8');
  });
  text(ctx, 'Press H or click ? to close', W / 2, H * 0.12 + 104 + rows.length * 38 + 8, `600 14px ${SANS}`, 'rgba(240,228,200,0.7)', 'center');
}

function drawEnd(ctx, W, H, state) {
  const won = state.mode === 'victory';
  panel(ctx, W / 2 - 340, H * 0.14, 680, H * 0.62, 20, 'rgba(22,30,42,0.92)', won ? 'rgba(255,201,77,0.85)' : 'rgba(255,150,120,0.7)');
  text(ctx, won ? '✉  Mail delivered!' : 'The mail run ends early', W / 2, H * 0.14 + 74, `700 44px ${SERIF}`, won ? '#ffe9b8' : '#ffb59d', 'center');
  text(ctx, state.endReason, W / 2, H * 0.14 + 118, `600 18px ${SANS}`, '#f0e4c8', 'center');
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  const rows = [
    ['Rings threaded', `${state.ringsDone} / ${RINGS.length}`],
    ['Flight time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Fuel remaining', `${Math.max(0, Math.round(state.fuel))}%`],
    ['Final score', state.score.toLocaleString('en-US')],
  ];
  rows.forEach(([k, v], i) => {
    const y = H * 0.14 + 178 + i * 44;
    text(ctx, k, W / 2 - 220, y, `600 18px ${SANS}`, 'rgba(240,228,200,0.85)');
    text(ctx, v, W / 2 + 220, y, `700 20px ${SANS}`, '#ffd98a', 'right');
  });
  if (won && state.landingGrade) {
    text(ctx, `Landing: ${state.landingGrade}`, W / 2, H * 0.14 + 178 + rows.length * 44, `700 19px ${SANS}`, '#a8e6b0', 'center');
  }
  bigButton(ctx, restartButton(W, H), '↻  Fly it again');
  text(ctx, 'or press R / Enter', W / 2, restartButton(W, H).y + 88, `600 14px ${SANS}`, 'rgba(240,228,200,0.75)', 'center');
}

export function drawHud(ctx, W, H, state, camera, t) {
  drawCompass(ctx, W, state);
  drawObjective(ctx, state);
  for (const btn of iconButtons(W)) {
    panel(ctx, btn.x, btn.y, btn.w, btn.h, 11, 'rgba(24,32,44,0.80)', 'rgba(255,220,160,0.45)');
    const label = btn.id === 'mute' && state.muted ? '✕' : btn.label;
    text(ctx, label, btn.x + btn.w / 2, btn.y + 30, `700 19px ${SANS}`, '#ffe9b8', 'center');
  }
  drawNextRingArrow(ctx, W, H, camera, state);
  drawMinimap(ctx, W, H, state);
  drawDashboard(ctx, W, H, state);
  drawMessage(ctx, W, state, t);
  drawWarnings(ctx, W, state, t);
  if (state.mode === 'title') drawTitle(ctx, W, H, state);
  if (state.mode === 'paused') {
    panel(ctx, W / 2 - 190, H * 0.3, 380, 150, 18, 'rgba(22,30,42,0.92)', 'rgba(255,220,160,0.6)');
    text(ctx, 'Paused', W / 2, H * 0.3 + 66, `700 40px ${SERIF}`, '#ffe9b8', 'center');
    text(ctx, 'Esc or click ❚❚ to resume', W / 2, H * 0.3 + 108, `600 16px ${SANS}`, '#f0e4c8', 'center');
  }
  if (state.mode === 'victory' || state.mode === 'crashed') drawEnd(ctx, W, H, state);
  if (state.help) drawHelp(ctx, W, H);
}
