// EMBER DRIFT's hand-in program (Node 22, standard library only). The game
// is this directory's game/ folder — plain static files a desktop browser
// loads offline (game/index.html and its ES modules, no library, no network
// request) — and this program copies game/ and screenshots/ beside it to
// /output and writes /output/dossier.json, the summary the judge reads, with
// the vendored make.fun library. Both grader runs must write the same bytes.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: game/ at most 993 files and 48 MiB, screenshots at
// most 4 files of 256 KiB, dossier text at most 160 KiB. buildDossier enforces
// them and refuses the entry if any is over; the error it throws names the first.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyInto(srcDir, destDir) {
  if (!existsSync(srcDir)) {
    throw new Error(`main.ts: ${srcDir} is missing — the entry ships game/ and screenshots/ beside main.ts`);
  }
  mkdirSync(destDir, { recursive: true });
  cpSync(srcDir, destDir, { recursive: true });
}

function checkShots() {
  // A quick pre-flight with plain words, before buildDossier's own refusal:
  // the dossier only accepts whole PNG or JPEG screenshots, 3 or 4 of them.
  const dir = join(here, 'screenshots');
  if (!existsSync(dir)) return ['screenshots/ is missing'];
  const names = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    names.push(name);
    const size = statSync(join(dir, name)).size;
    if (size > 262144) return [`screenshots/${name} is ${size} bytes (max 262144)`];
  }
  if (names.length < 3) return [`screenshots/ holds ${names.length} images (need 3 or 4)`];
  if (names.length > 4) return [`screenshots/ holds ${names.length} images (max 4)`];
  return [];
}

const problems = checkShots();
if (problems.length > 0) {
  for (const p of problems) console.error(`main.ts: ${p}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  copyInto(join(here, 'game'), join(out, 'game'));
  copyInto(join(here, 'screenshots'), join(out, 'screenshots'));
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}
