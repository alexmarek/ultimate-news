import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previousDay, viewStories, windowStories } from '@/lib/2026-12-29-feed-window';

// Fixed clock: Tue 29 Dec 2026, 10:00 UTC = 11:00 in the feed time zone (same calendar day in both).
const NOW = new Date('2026-12-29T10:00:00Z');
const story = (id: string, hoursAgo: number) => ({ id, publishedAt: new Date(NOW.getTime() - hoursAgo * 3_600_000) });
const ids = (stories: Array<{ id: string }>) => stories.map((s) => s.id);

test('the window keeps the newest-first stories from the last 36 hours', () => {
  const stories = [
    ...Array.from({ length: 16 }, (_, i) => story(`s${i + 1}`, i + 1)),
    story('older-37h', 37),
    story('older-61h', 61),
  ];
  assert.deepEqual(ids(windowStories(stories, NOW)), Array.from({ length: 16 }, (_, i) => `s${i + 1}`));
});

test('fewer than fifteen extends the window to 60 hours', () => {
  const stories = [story('a', 1), story('b', 5), story('c', 30), story('d', 50), story('e', 61)];
  assert.deepEqual(ids(windowStories(stories, NOW)), ['a', 'b', 'c', 'd']);
});

test('exactly fifteen stays on the 36-hour window', () => {
  const stories = [...Array.from({ length: 15 }, (_, i) => story(`s${i + 1}`, i + 1)), story('x', 40)];
  assert.deepEqual(ids(windowStories(stories, NOW)), Array.from({ length: 15 }, (_, i) => `s${i + 1}`));
});

test('an empty feed yields no stories on either path', () => {
  assert.deepEqual(windowStories([], NOW), []);
  assert.deepEqual(viewStories([], undefined, NOW), []);
  assert.deepEqual(viewStories([], '2026-12-27', NOW), []);
});

test("a requested day shows that day's edition, not the window", () => {
  const stories = [
    { id: 'today', publishedAt: new Date('2026-12-29T09:00:00Z') },
    { id: 'dec26', publishedAt: new Date('2026-12-26T15:00:00Z') }, // 67 h old: outside even the 60-hour window
    { id: 'dec25', publishedAt: new Date('2026-12-25T15:00:00Z') },
  ];
  assert.deepEqual(ids(viewStories(stories, '2026-12-26', NOW)), ['dec26']);
  assert.deepEqual(ids(viewStories(stories, '2026-12-25', NOW)), ['dec25']);
  // The same stories through the window keep only today's — the day path ignores the window.
  assert.deepEqual(ids(windowStories(stories, NOW)), ['today']);
});

test('a requested day with no stories falls back to the newest edition', () => {
  const stories = [{ id: 'today', publishedAt: new Date('2026-12-29T09:00:00Z') }];
  assert.deepEqual(ids(viewStories(stories, '2026-12-24', NOW)), ['today']);
});

test('previousDay returns the calendar day before in the feed time zone', () => {
  assert.equal(previousDay(NOW).key, '2026-12-28');
  assert.equal(previousDay(NOW).date.toISOString(), '2026-12-28T12:00:00.000Z');
  // Month boundary.
  assert.equal(previousDay(new Date('2026-11-01T10:00:00Z')).key, '2026-10-31');
  // DST fall-back: naive now − 24 h would still say 25 October in Prague.
  assert.equal(previousDay(new Date('2026-10-25T22:30:00Z')).key, '2026-10-24');
});