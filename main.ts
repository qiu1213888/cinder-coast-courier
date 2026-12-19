// Cinder Coast Courier entry program (Node 22, standard library only).
//
// The playable game is plain static files in game/ beside this file.
// Running the program copies game/ and screenshots/ into the output
// directory and writes dossier.json there with the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The output directory is only ever created and filled, never removed,
// so a pre-created or mounted /output works exactly like a fresh one.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Check the screenshots before copying anything: the entry carries 3 or
// 4 real renders of the game, each at most 256 KiB.
const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((name) => /\.(jpe?g|png)$/i.test(name)).sort()
  : [];
if (shots.length < 3 || shots.length > 4) {
  console.error(`Cinder Coast Courier: expected 3 or 4 screenshots, found ${shots.length}`);
  process.exit(1);
}
for (const name of shots) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > 262144) {
    console.error(`Cinder Coast Courier: screenshot ${name} is ${bytes} bytes, over the 256 KiB cap`);
    process.exit(1);
  }
}
if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('Cinder Coast Courier: game/index.html is missing');
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// Caps mirror the scorer's limits for a game entry.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Cinder Coast Courier: dossier written (${dossier.length} bytes, ${shots.length} screenshots)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`Cinder Coast Courier: dossier refused: ${err.message}`);
  process.exitCode = 1;
}
