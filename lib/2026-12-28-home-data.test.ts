// lib/2026-12-28-home-data.test.ts
// Gate: the home feed's narrow select must carry topicType and tone, the
// columns the brief balancer reads. Dropping one from the query would
// silently starve the balancing, so fail here (and in the type check, where
// HomeStory requires both) instead.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./2026-12-28-home-data.ts', import.meta.url), 'utf8');

/** The first `{ ... }` object literal after `marker`, with balanced braces. */
function firstObjectAfter(marker: string): string {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `expected to find "${marker}" in lib/2026-12-28-home-data.ts`);
  const open = source.indexOf('{', start);
  assert.ok(open >= 0, `expected an opening brace after "${marker}"`);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  assert.fail(`unbalanced braces after "${marker}"`);
}

test('the home feed select includes topicType and tone', () => {
  // The first select in the file belongs to the feed query (the first
  // findMany in the Promise.all); the category and latest-fetch selects
  // follow it.
  const select = firstObjectAfter('select: {');
  assert.match(select, /topicType:\s*true/);
  assert.match(select, /tone:\s*true/);
});