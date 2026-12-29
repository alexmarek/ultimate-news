// lib/2026-12-29-feed-window.ts
// Which stories each home view lists, computed in pure JS on the cached
// payload. No day requested and no category: a rolling window (36 h, extended
// to 60 h when fewer than 15 stories) replaces the newest calendar day, falling
// back to the newest edition when the window holds nothing but older stories
// exist. A category without a day lists all its stories, newest first, with no
// window; a requested day shows that day's edition. No queries, no cache changes.

import { dayKey } from '@/lib/groupByDay';
import { selectEdition } from '@/lib/2026-11-13-editions';

export const WINDOW_HOURS = 36;
export const EXTENDED_WINDOW_HOURS = 60;
export const MIN_WINDOW_STORIES = 15;

/** Expects newest-first input (feed order); preserves it. Pure, no queries. */
export function windowStories<T extends { publishedAt: Date }>(stories: T[], now: Date): T[] {
  const within = (hours: number) => {
    const cutoff = now.getTime() - hours * 60 * 60 * 1000;
    return stories.filter((s) => s.publishedAt.getTime() >= cutoff);
  };
  const recent = within(WINDOW_HOURS);
  return recent.length >= MIN_WINDOW_STORIES ? recent : within(EXTENDED_WINDOW_HOURS);
}

/**
 * The story list for one home view. `stories` arrives newest-first and, for a
 * category view, already filtered to that category. A requested day shows that
 * day's edition (falling back to the newest); a category without a day shows
 * all its stories with no window; otherwise the rolling window applies, falling
 * back to the newest edition when it is empty but older stories exist.
 */
export function feedList<T extends { publishedAt: Date }>(stories: T[], day: string | undefined, category: string | undefined, now: Date): T[] {
  if (day !== undefined) return selectEdition(stories, day, now).selected?.items ?? [];
  if (category && category !== 'all') return stories;
  const recent = windowStories(stories, now);
  if (recent.length > 0 || stories.length === 0) return recent;
  return selectEdition(stories, undefined, now).selected?.items ?? [];
}

/** Calendar yesterday of `now` in the feed time zone, via UTC date arithmetic (DST-safe). */
export function previousDay(now: Date): { key: string; date: Date } {
  const date = new Date(`${dayKey(now)}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  const key = date.toISOString().slice(0, 10);
  return { key, date: new Date(`${key}T12:00:00Z`) };
}