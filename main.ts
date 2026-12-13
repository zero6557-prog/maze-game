// Lumen Labyrinth hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into /output and writes
// /output/dossier.json with the vendored make.fun library. It only ever
// creates directories and writes into the output folder; it never deletes
// the output folder itself, which is a mount point in the grader.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, passed through so a local run refuses exactly what
// the grader would: at most 4 screenshots of 256 KiB, a game tree of at
// most 993 entries and 48 MiB, paths up to 1000 bytes, and a dossier
// text of at most 160 KiB for the judge.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(dir: string): { entries: number; bytes: number } {
  let entries = 0;
  let bytes = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const info = statSync(path);
    entries++;
    if (info.isDirectory()) {
      const inner = countTree(path);
      entries += inner.entries;
      bytes += inner.bytes;
    } else {
      bytes += info.size;
    }
  }
  return { entries, bytes };
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const game = countTree(join(out, 'game'));
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(
    'Lumen Labyrinth handed in: game/ ' + game.entries + ' entries, '
    + game.bytes + ' bytes; ' + shots.length + ' screenshots; dossier.json '
    + dossier.length + ' bytes.',
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: dossier refused: ' + err.message);
  process.exitCode = 1;
}
