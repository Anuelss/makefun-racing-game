// EMBER DRIFT — hand-in program.
//
// Stages the entry for grading: copies the game and its screenshots into
// the output directory, then writes the dossier the scorer re-derives
// from those same files. Runs on Node 22 with the standard library plus
// the kit's dossier library; nothing is installed and nothing is fetched.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The repository root is the directory this file lives in.
const repoRoot = dirname(fileURLToPath(import.meta.url));

// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

mkdirSync(outputDir, { recursive: true });

// Hand over the whole game and every screenshot, byte for byte.
for (const folder of ['game', 'screenshots']) {
  cpSync(join(repoRoot, folder), join(outputDir, folder), { recursive: true });
}

// The dossier caps are the bounty's own: 160 KiB of source text, at most
// four screenshots of 256 KiB each, and the game tree the gate allows.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});

writeFileSync(join(outputDir, 'dossier.json'), dossier);
