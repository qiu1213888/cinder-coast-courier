// Cinder Coast Courier — game state, flight model and input.
//
// You fly the dawn mail run around a volcanic island: take off from the
// strip, thread eight golden rings over the harbour, the cinder cone
// and the lighthouse coast, then land back on the runway. Keyboard and
// mouse both fly her; everything runs offline from static files.

import { buildScenery, onRunway, RINGS, RUNWAY, terrainHeight } from './world.js';
import { drawScene } from './render.js';
import { drawHud, iconButtons, playButton, restartButton } from './hud.js';
import { FlightAudio } from './audio.js';
import { clamp } from './random.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261219;
const shot = params.get('shot');
const audio = new FlightAudio();

const START = { x: 0, z: -392, heading: 0 };

function freshPlane() {
  return {
    x: START.x,
    y: RUNWAY.elevation + 2.2,
    z: START.z,
    heading: START.heading,
    pitch: 0,
    bank: 0,
    speed: 0,
    throttle: 0,
    vspeed: 0,
    onGround: true,
  };
}

const state = {
  mode: 'title',
  plane: freshPlane(),
  scenery: buildScenery(seed),
  ringsDone: 0,
  score: 0,
  time: 0,
  fuel: 100,
  message: '',
  messageT: 0,
  stall: false,
  terrainWarn: false,
  help: false,
  muted: false,
  endReason: '',
  landingGrade: '',
  warnedFuel: false,
  prevRingDist: null,
};

const keys = new Set();
const mouse = { down: false, dx: 0, dy: 0, x: 0, y: 0 };

function say(message, seconds = 3.2) {
  state.message = message;
  state.messageT = seconds;
}

function reset(mode = 'flying') {
  state.plane = freshPlane();
  state.ringsDone = 0;
  state.score = 0;
  state.time = 0;
  state.fuel = 100;
  state.stall = false;
  state.terrainWarn = false;
  state.endReason = '';
  state.landingGrade = '';
  state.warnedFuel = false;
  state.prevRingDist = null;
  state.mode = mode;
  if (mode === 'flying') say('Full throttle with W — the villages are waiting', 4);
}

function endFlight(won, reason) {
  state.mode = won ? 'victory' : 'crashed';
  state.endReason = reason;
  state.plane.throttle = 0;
  if (won) {
    const timeBonus = Math.max(0, Math.round((420 - state.time) * 4));
    const fuelBonus = Math.round(state.fuel) * 6;
    state.score += timeBonus + fuelBonus;
    audio.fanfare();
  } else {
    audio.crash();
  }
}

// Ring capture: crossing the hoop's plane within its radius, or simply
// passing close through the middle, both count — generous and readable.
function checkRing() {
  if (state.ringsDone >= RINGS.length) return;
  const ring = RINGS[state.ringsDone];
  const p = state.plane;
  const dist = Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z);
  const prev = state.prevRingDist;
  state.prevRingDist = dist;
  if (dist > ring.r * 0.92) return;
  if (prev !== null && dist > prev && prev > ring.r * 0.92) return;
  const centred = dist < ring.r * 0.42;
  const gained = 1000 + (centred ? 500 : Math.round((1 - dist / ring.r) * 300));
  state.score += gained;
  state.ringsDone += 1;
  state.prevRingDist = null;
  audio.ringChime(centred);
  if (state.ringsDone >= RINGS.length) {
    say('All eight delivered — bring her home to the strip', 4.5);
  } else {
    say(centred ? `Dead centre! +${gained}` : `Ring ${state.ringsDone} threaded  +${gained}`, 3);
  }
}

function step(dt) {
  const p = state.plane;
  if (state.mode !== 'flying') return;
  state.time += dt;
  if (state.messageT > 0) state.messageT -= dt;

  // --- Controls -----------------------------------------------------
  const throttleUp = keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight');
  const throttleDown = keys.has('KeyS') || keys.has('ControlLeft');
  if (throttleUp) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (throttleDown) p.throttle = clamp(p.throttle - dt * 0.7, 0, 1);

  let pitchInput = 0;
  let bankInput = 0;
  if (keys.has('ArrowUp')) pitchInput += 1;
  if (keys.has('ArrowDown')) pitchInput -= 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) bankInput -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) bankInput += 1;
  if (mouse.down) {
    bankInput += clamp(mouse.dx / 130, -1, 1);
    pitchInput += clamp(-mouse.dy / 110, -1, 1);
  }

  // --- Fuel and engine ----------------------------------------------
  const engineOn = state.fuel > 0;
  if (engineOn) state.fuel = Math.max(0, state.fuel - dt * (0.25 + p.throttle * 1.05));
  if (state.fuel < 18 && !state.warnedFuel) {
    state.warnedFuel = true;
    audio.warning();
    say('Fuel is low — mind the way home', 3.5);
  }
  const thrust = engineOn ? p.throttle : 0;

  // --- Attitude ------------------------------------------------------
  const authority = clamp(p.speed / 38, 0.25, 1);
  if (p.onGround) {
    p.bank += (0 - p.bank) * Math.min(1, dt * 6);
    // Nose wheel steering at taxi speed, rudder as she gathers pace.
    p.heading += bankInput * dt * clamp(p.speed / 22, 0, 0.5) * 0.55;
    const targetPitch = pitchInput > 0 && p.speed > 30 ? 0.16 : 0;
    p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 3.2);
  } else {
    const targetBank = clamp(bankInput, -1, 1) * 0.95;
    p.bank += (targetBank - p.bank) * Math.min(1, dt * 2.6);
    p.pitch = clamp(p.pitch + pitchInput * dt * 0.62 * authority, -0.62, 0.58);
    if (!pitchInput) p.pitch += (0.02 - p.pitch) * Math.min(1, dt * 0.35);
    // Coordinated turn: bank rolls into heading, faster when slow.
    p.heading += Math.sin(p.bank) * dt * clamp(30 / Math.max(p.speed, 18), 0.42, 1.05);
  }

  // --- Speed, stall and climb ---------------------------------------
  const maxSpeed = 86;
  const drag = 0.0038 * p.speed * p.speed + Math.abs(p.bank) * 2.2;
  const accel = thrust * 15.5 - drag - Math.sin(p.pitch) * 17;
  p.speed = clamp(p.speed + accel * dt, 0, maxSpeed + 26);
  if (keys.has('Space') && p.onGround) p.speed = Math.max(0, p.speed - dt * 26);

  state.stall = !p.onGround && p.speed < 27;
  if (state.stall) {
    p.pitch = clamp(p.pitch - dt * 0.5, -0.62, 0.58);
    if (Math.random() < dt * 1.4) audio.warning();
  }
  const lift = p.onGround ? 0 : clamp((p.speed - 24) / 30, 0, 1);
  const climb = Math.sin(p.pitch) * p.speed * lift - (state.stall ? 7.5 : 0);
  p.vspeed += (climb - p.vspeed) * Math.min(1, dt * 2.4);

  // --- Move ----------------------------------------------------------
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  p.x += fx * p.speed * dt;
  p.z += fz * p.speed * dt;
  p.y += p.vspeed * dt;
  // Soft world edge: a gentle headwind turns her back toward the isle.
  const distHome = Math.hypot(p.x, p.z);
  if (distHome > 3300) {
    say('Open sea — turn back to the island', 2.5);
    p.speed = Math.max(30, p.speed - dt * 9);
  }
  p.y = Math.min(p.y, 760);

  // --- Ground contact -------------------------------------------------
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  const floorY = ground + 2.2;
  state.terrainWarn = !p.onGround && p.y - ground < 42 && p.vspeed < -4;
  if (p.y <= floorY) {
    const sink = -p.vspeed;
    const wasAirborne = !p.onGround;
    p.y = floorY;
    // Rotation: rolling fast with the nose up, she leaves the ground.
    // (Checked here, inside the ground branch, because y sits exactly
    // on the floor for the whole takeoff roll.)
    if (p.onGround && p.speed > 31 && p.pitch > 0.05) {
      p.onGround = false;
      p.y = floorY + 0.6;
      p.vspeed = Math.max(p.vspeed, 2.6);
      say(state.ringsDone === 0 ? 'Airborne! Ring 1 waits over the harbour climb' : 'Airborne again', 3.2);
    } else
    if (wasAirborne) {
      const onStrip = onRunway(p.x, p.z);
      const aligned = Math.abs(Math.sin(p.heading)) < 0.42;
      if (ground <= 1) {
        endFlight(false, 'She ditched in the sea short of the coast.');
        return;
      }
      if (!onStrip && sink > 3.2) {
        endFlight(false, 'A heavy arrival in the rough — the mail is scattered.');
        return;
      }
      if (onStrip && sink > 8.5) {
        endFlight(false, 'She slammed onto the strip and the gear folded.');
        return;
      }
      if (Math.abs(p.bank) > 0.62 && sink > 2.5) {
        endFlight(false, 'A wingtip caught the ground in the flare.');
        return;
      }
      audio.thump(sink > 5);
      p.onGround = true;
      p.vspeed = 0;
      p.pitch = 0;
      if (onStrip && state.ringsDone >= RINGS.length) {
        const smooth = sink < 2.2;
        const centred = Math.abs(p.x) < 7;
        state.landingGrade = smooth && centred && aligned
          ? 'greased it on, dead on the centreline'
          : smooth ? 'a gentle touchdown' : 'firm, but she is down in one piece';
        state.score += smooth ? 1500 : 800;
        if (centred) state.score += 400;
        endFlight(true, 'Touchdown on the home strip — every letter delivered.');
        return;
      }
      if (onStrip) {
        say('Touch and go! The rings still wait — power up and climb', 4);
      } else {
        say('Down in a field. Throttle up to bounce back into the air', 4);
      }
    } else {
      p.vspeed = 0;
      // Rolling over rough ground scrubs speed and shakes her.
      if (!onRunway(p.x, p.z) && ground > 1) p.speed = Math.max(0, p.speed - dt * 7);
      if (ground <= 1 && p.speed < 4) {
        endFlight(false, 'She rolled into the shallows and settled.');
        return;
      }
    }
  } else if (p.y > floorY + 3) {
    p.onGround = false;
  }

  checkRing();
  audio.update(p.throttle, p.speed, !p.onGround, state.mode === 'flying');
}

// --- Screenshot staging -----------------------------------------------
// ?shot=cover|takeoff|coast|final places the plane at a real moment of
// the route with the flight frozen, so screenshots are honest renders
// of the game's own scene, HUD and instruments.
function stageShot(name) {
  const p = state.plane;
  state.mode = 'flying';
  state.help = false;
  if (name === 'takeoff') {
    Object.assign(p, { x: 0, y: RUNWAY.elevation + 2.2, z: -180, heading: 0.02, pitch: 0.05, bank: 0, speed: 34, throttle: 0.96, vspeed: 0, onGround: true });
    state.ringsDone = 0;
    state.score = 0;
    state.time = 9;
    state.fuel = 99;
    say('Rolling — ease her up at 65 knots', 99);
  } else if (name === 'coast') {
    Object.assign(p, { x: 1046, y: 246, z: 342, heading: 2.08, pitch: 0.03, bank: -0.46, speed: 61, throttle: 0.72, vspeed: 1.5, onGround: false });
    state.ringsDone = 3;
    state.score = 4350;
    state.time = 128;
    state.fuel = 76;
    say('Banking down the lighthouse coast to ring 4', 99);
  } else if (name === 'final') {
    Object.assign(p, { x: 26, y: 128, z: -1180, heading: 0.03, pitch: -0.07, bank: 0.08, speed: 39, throttle: 0.34, vspeed: -3.4, onGround: false });
    state.ringsDone = 8;
    state.score = 11250;
    state.time = 264;
    state.fuel = 41;
    say('Final approach — strip ahead, flare gently', 99);
  } else {
    // cover: climbing toward ring 1 with the strip behind and below.
    Object.assign(p, { x: -34, y: 138, z: 640, heading: 0.1, pitch: 0.07, bank: -0.18, speed: 56, throttle: 0.82, vspeed: 4.2, onGround: false });
    state.ringsDone = 0;
    state.score = 0;
    state.time = 34;
    state.fuel = 94;
    say('Ring 1 over the harbour climb', 99);
  }
  state.messageT = 99;
}
if (shot) stageShot(shot);

// --- Input --------------------------------------------------------------
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}
function inside(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const point = canvasPoint(event);
  for (const btn of iconButtons(W)) {
    if (!inside(point, btn)) continue;
    if (btn.id === 'pause') togglePause();
    if (btn.id === 'help') state.help = !state.help;
    if (btn.id === 'mute') toggleMute();
    return;
  }
  if (state.mode === 'title' && inside(point, playButton(W, H))) {
    reset('flying');
    return;
  }
  if ((state.mode === 'victory' || state.mode === 'crashed') && inside(point, restartButton(W, H))) {
    reset('flying');
    return;
  }
  mouse.down = true;
  mouse.x = point.x;
  mouse.y = point.y;
  mouse.dx = 0;
  mouse.dy = 0;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!mouse.down) return;
  const point = canvasPoint(event);
  mouse.dx = point.x - mouse.x;
  mouse.dy = point.y - mouse.y;
});
const releaseMouse = () => {
  mouse.down = false;
  mouse.dx = 0;
  mouse.dy = 0;
};
canvas.addEventListener('pointerup', releaseMouse);
canvas.addEventListener('pointercancel', releaseMouse);

function togglePause() {
  if (state.mode === 'flying') state.mode = 'paused';
  else if (state.mode === 'paused') state.mode = 'flying';
}
function toggleMute() {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
}

window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'Enter') {
    if (state.mode === 'title' || state.mode === 'victory' || state.mode === 'crashed') reset('flying');
  }
  if (event.code === 'KeyR' && state.mode !== 'title') reset('flying');
  if (event.code === 'KeyH') state.help = !state.help;
  if (event.code === 'KeyM') toggleMute();
  if (event.code === 'Escape') {
    if (state.help) state.help = false;
    else togglePause();
  }
  if (event.code === 'KeyP') togglePause();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  releaseMouse();
  if (state.mode === 'flying' && !shot) state.mode = 'paused';
});

// --- Main loop ------------------------------------------------------------
let last = performance.now();
let visualT = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  visualT += dt;
  if (!shot) {
    // Fixed substeps keep the flight model stable on slow frames.
    const steps = Math.max(1, Math.round(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) step(dt / steps);
    if (state.mode !== 'flying') {
      audio.update(0, 0, false, false);
      if (state.messageT > 0) state.messageT -= dt;
    }
  }
  const camera = drawScene(ctx, W, H, state, visualT);
  drawHud(ctx, W, H, state, camera, visualT);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small read-only handle for automated play-testing.
window.CinderCoast = {
  state,
  reset,
  stageShot,
  snapshot() {
    const p = state.plane;
    return {
      mode: state.mode,
      ringsDone: state.ringsDone,
      score: state.score,
      fuel: Math.round(state.fuel),
      x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z),
      speed: Math.round(p.speed), throttle: Number(p.throttle.toFixed(2)),
      heading: Math.round(((p.heading * 180) / Math.PI % 360 + 360) % 360),
      onGround: p.onGround,
    };
  },
};
