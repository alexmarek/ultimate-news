// scripts/2026-12-28-verify-fonts.mjs
// Gate for the subsetted woff2 fonts: every codepoint the site can render
// (Czech/German diacritics, punctuation, euro sign, arrows) that the source
// TTF has a glyph for must keep it in the woff2, and each face must keep
// its variable weight axis. Codepoints the TTF never had (the arrows)
// already fell back to the system font — that is pre-existing, not a loss.
// Run after scripts/2026-12-28-subset-fonts.mjs.

import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fontkit = createRequire(import.meta.url)('fontkit');

const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', '2026-11-13-fonts');
const TEST_STRING = 'Příliš žluťoučký kůň úpěl ďábelské ódy · Straße für Österreich äöüßÄÖÜ ẞ áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ “”‘’… – — € ← → ↑ ↓ 0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz';

const FILES = [
  ['2026-11-13-newsreader-variable.ttf', '2026-11-13-newsreader-variable.woff2'],
  ['2026-11-13-newsreader-italic-variable.ttf', '2026-11-13-newsreader-italic-variable.woff2'],
  ['2026-11-13-libre-franklin-variable.ttf', '2026-11-13-libre-franklin-variable.woff2'],
];

let failures = 0;
for (const [ttf, woff2] of FILES) {
  const source = fontkit.openSync(join(FONT_DIR, ttf));
  const subset = fontkit.openSync(join(FONT_DIR, woff2));
  const lost = [...new Set([...TEST_STRING].map((ch) => ch.codePointAt(0)).filter((cp) => source.hasGlyphForCodePoint(cp) && !subset.hasGlyphForCodePoint(cp)))];
  const axes = subset.variationAxes ? Object.keys(subset.variationAxes) : [];
  const ok = lost.length === 0 && axes.includes('wght');
  console.log(`${woff2}: ${ok ? 'ok' : 'FAILED'} (axes: ${axes.join(', ') || 'none'}${lost.length ? `, lost vs source: ${lost.map((cp) => 'U+' + cp.toString(16).toUpperCase()).join(' ')}` : ''})`);
  if (!ok) failures++;
}
if (failures) process.exit(1);
