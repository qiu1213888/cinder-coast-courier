// The island of Cinder Coast: one analytic height field shared by the
// renderer and the flight physics, so what you see is what you can hit.
// Coordinates are metres: x east, z north, y up. Heading 0 is north.

import { clamp, lerp, makeRng, pick, range, smoothstep } from './random.js';

export const RUNWAY = {
  x: 0,
  zMin: -460,
  zMax: 460,
  halfWidth: 19,
  elevation: 14,
};

// Eight mail rings loop the island: out over the harbour, round the
// volcano shoulder, along the lighthouse coast and home down the valley.
// Each ring faces the previous one, so the course reads as a route.
export const RINGS = [
  { x: 0, y: 150, z: 980, r: 46 },
  { x: 620, y: 210, z: 1420, r: 46 },
  { x: 1250, y: 260, z: 980, r: 44 },
  { x: 1420, y: 220, z: 120, r: 44 },
  { x: 980, y: 300, z: -720, r: 42 },
  { x: 180, y: 340, z: -1280, r: 42 },
  { x: -760, y: 280, z: -980, r: 44 },
  { x: -980, y: 190, z: -160, r: 46 },
];

function cone(x, z, cx, cz, radius, height) {
  const d = Math.hypot(x - cx, z - cz) / radius;
  if (d >= 1) return 0;
  const t = 1 - d;
  return height * t * t * (3 - 2 * t);
}

// Raw island height before the airfield flattening.
function islandHeight(x, z) {
  const dist = Math.hypot(x * 0.92, z);
  const falloff = smoothstep(2350, 1250, dist);
  let h = -26 + falloff * 58;
  // Rolling pasture and pine hills.
  h += falloff * 26 * Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.0013 - 0.6);
  h += falloff * 14 * Math.sin(x * 0.0042 - z * 0.0028);
  h += falloff * 7 * Math.cos(z * 0.006 + x * 0.0031);
  // The cinder cone in the north-west, with a shallow crater dip.
  h += cone(x, z, -880, 1080, 820, 330);
  h -= cone(x, z, -880, 1080, 190, 58);
  // A shoulder ridge down the east coast and a headland by the light.
  h += cone(x, z, 1280, 420, 760, 150);
  h += cone(x, z, 1050, -1050, 620, 105);
  h += cone(x, z, -1250, -760, 700, 120);
  return h;
}

export function terrainHeight(x, z) {
  let h = islandHeight(x, z);
  // Flatten the airfield plateau and its approach fans so the strip sits
  // on level ground with clear climb-out and final-approach paths.
  const across = smoothstep(300, 90, Math.abs(x - RUNWAY.x));
  const along = smoothstep(1050, 560, Math.abs(z));
  const flat = Math.max(across * along, smoothstep(150, 60, Math.abs(x)) * smoothstep(1250, 700, Math.abs(z)));
  h = lerp(h, RUNWAY.elevation, clamp(flat, 0, 1));
  return h;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.zMin && z <= RUNWAY.zMax;
}

const HOUSE_PAINTS = ['#e8dcc3', '#d9b48f', '#b7c9c2', '#e3a58f', '#cfd6e4', '#ead9a8'];
const ROOF_PAINTS = ['#8c4a3a', '#5d6e7a', '#7a4a56', '#4f6152'];

// Scenery is generated once from the seed: pines on the hills, a harbour
// village on the east shore, farmhouses in the valley, drifting clouds.
export function buildScenery(seed) {
  const rng = makeRng(seed);
  const trees = [];
  for (let i = 0; i < 900 && trees.length < 340; i++) {
    const x = range(rng, -1850, 1850);
    const z = range(rng, -1850, 1850);
    const h = terrainHeight(x, z);
    if (h < 20 || h > 240) continue;
    if (Math.abs(x) < 190 && Math.abs(z) < 760) continue;
    trees.push({ x, z, h, s: range(rng, 0.75, 1.5), tone: rng() });
  }
  const houses = [];
  // Harbour village clustered around the east bay.
  for (let i = 0; i < 46; i++) {
    const x = 1080 + range(rng, -210, 230);
    const z = -420 + range(rng, -330, 330);
    const h = terrainHeight(x, z);
    if (h < 4 || h > 70) continue;
    houses.push({
      x, z, h, w: range(rng, 22, 40), d: range(rng, 20, 34),
      tall: range(rng, 11, 22), paint: pick(rng, HOUSE_PAINTS),
      roof: pick(rng, ROOF_PAINTS), turn: range(rng, -0.5, 0.5),
    });
  }
  // Scattered valley farmhouses, kept clear of the strip.
  for (let i = 0; i < 60 && houses.length < 86; i++) {
    const x = range(rng, -1200, 1200);
    const z = range(rng, -1500, 1500);
    const h = terrainHeight(x, z);
    if (h < 16 || h > 90) continue;
    if (Math.abs(x) < 260 && Math.abs(z) < 820) continue;
    houses.push({
      x, z, h, w: range(rng, 24, 42), d: range(rng, 20, 34),
      tall: range(rng, 10, 18), paint: pick(rng, HOUSE_PAINTS),
      roof: pick(rng, ROOF_PAINTS), turn: range(rng, -1.2, 1.2),
    });
  }
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: range(rng, -2600, 2600), z: range(rng, -2600, 2600),
      y: range(rng, 380, 620), s: range(rng, 90, 260), drift: range(rng, 1.5, 4),
    });
  }
  const boats = [];
  for (let i = 0; i < 14; i++) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, 1750, 2400);
    boats.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, turn: range(rng, 0, 6.28), tone: rng() });
  }
  return { trees, houses, clouds, boats };
}

export const LANDMARKS = {
  lighthouse: { x: 1330, z: -1180 },
  hangars: [
    { x: -155, z: -310 }, { x: -155, z: -180 }, { x: 168, z: 300 },
  ],
  tower: { x: 152, z: 40 },
  windsock: { x: 58, z: -380 },
};
