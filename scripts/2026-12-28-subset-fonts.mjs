// scripts/2026-12-28-subset-fonts.mjs
// Subset the three local variable TTFs to latin + latin-ext as woff2.
// The ranges are the Google Fonts unicode-range values for these families
// (fetched 2026-12-28), plus the four arrows EditionNavigation renders.
// Variable axes are preserved (glyph subsetting only, no instancing).
// The TTFs stay in the repo as the regeneration source.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', '2026-11-13-fonts');

const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF';
// subset-font takes literal text, not range notation: expand every range
// into the characters themselves so HarfBuzz keeps their glyphs.
function expandRanges(spec) {
  const codepoints = new Set();
  for (const token of spec.split(/[\s,]+/).filter(Boolean)) {
    const match = /^U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?$/.exec(token);
    if (!match) throw new Error(`bad unicode range token: ${token}`);
    const from = parseInt(match[1], 16);
    const to = match[2] ? parseInt(match[2], 16) : from;
    for (let cp = from; cp <= to; cp++) codepoints.add(cp);
  }
  return [...codepoints].sort((a, b) => a - b).map((cp) => String.fromCodePoint(cp)).join('');
}
const TEXT = expandRanges(`${LATIN} ${LATIN_EXT} U+2190-2193`);

const FILES = [
  '2026-11-13-newsreader-variable.ttf',
  '2026-11-13-newsreader-italic-variable.ttf',
  '2026-11-13-libre-franklin-variable.ttf',
];

for (const file of FILES) {
  const input = await readFile(join(FONT_DIR, file));
  const output = await subsetFont(input, TEXT, { targetFormat: 'woff2' });
  const outPath = join(FONT_DIR, file.replace(/\.ttf$/, '.woff2'));
  await writeFile(outPath, output);
  console.log(`${file}: ${(input.length / 1024).toFixed(0)}KB -> ${outPath.split('/').pop()}: ${(output.length / 1024).toFixed(0)}KB`);
}
