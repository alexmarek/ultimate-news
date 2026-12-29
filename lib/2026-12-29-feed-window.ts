// lib/2026-12-29-feed-window.ts
// The front page's rolling story window. When no day is requested the feed
// shows the last 36 hours (newest first) instead of only the newest calendar
// day; a sparse feed extends to 60 hours. Pure JS on the cached payload —
// no queries, no cache changes.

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

/** Day requested: that day's edition (falling back to the newest); no day: the rolling window. */
export function viewStories<T extends { publishedAt: Date }>(stories: T[], day: string | undefined, now: Date): T[] {
  return day === undefined ? windowStories(stories, now) : selectEdition(stories, day, now).selected?.items ?? [];
}

/** Calendar yesterday of `now` in the feed time zone, via UTC date arithmetic (DST-safe). */
export function previousDay(now: Date): { key: string; date: Date } {
  const date = new Date(`${dayKey(now)}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  const key = date.toISOString().slice(0, 10);
  return { key, date: new Date(`${key}T12:00:00Z`) };
}