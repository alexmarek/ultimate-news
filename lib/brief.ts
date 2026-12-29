// lib/brief.ts
// Picks the stories for the daily brief: the most important ones for the
// reader (importance, set by Claude at ingest), newest first on ties, one
// item per story when several sources report the same event. Two balance
// rules keep a busy news day from crowding out the rest: at most two of
// the five are politics/conflict (by topic type, not by section — a
// climate agreement filed under Environment is still politics), and at
// least one is constructive (progress, solutions, things working) when
// such a story is available. Major events (importance 5) always make it
// in: the cap never hides one, and a constructive swap never displaces
// one. Travel is left out: inspiration, not "must know". Science and
// Positive News are eligible — importance, not section, decides.
// Articles without a topic type or tone (ingested before that
// classification existed, or via the fallback summariser) are treated as
// unknown: never counted toward the cap, never counted as constructive.

import { firstSentence } from '@/lib/summary';
import { STOPWORDS } from '@/lib/text';
import { isPoliticsOrConflict, parseTone } from '@/lib/topicTone';

export interface BriefCandidate {
  id?: string;
  primaryArea: string;
  importance: number | null;
  publishedAt: Date;
  title?: string;
  summary?: string | null;
  clusterId?: string | null;
  topicType?: string | null;
  tone?: string | null;
}

function storyWords(a: BriefCandidate): Set<string> {
  const text = `${a.title ?? ''} ${firstSentence(a.summary)}`.toLowerCase();
  return new Set((text.match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !STOPWORDS.has(w)));
}

/**
 * Two articles about the same event (e.g. the same news from tagesschau and FAZ):
 * the same story cluster, or headline + first sentence sharing most of their key words.
 */
export function sameStory(a: BriefCandidate, b: BriefCandidate): boolean {
  if (a.clusterId && a.clusterId === b.clusterId) return true;
  const wa = storyWords(a);
  const wb = storyWords(b);
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared >= 4 && shared / Math.min(wa.size, wb.size) >= 0.4;
}

export const BRIEF_SIZE = 5;
/** Stories rated below this are never "must know", even on a quiet day. */
const MIN_IMPORTANCE = 3;
/** At most this many politics/conflict (non-major) stories in the brief. */
const MAX_POLITICS_CONFLICT = 2;
/** Importance at which a story is a major event: the cap never hides it. */
const MAJOR_IMPORTANCE = 5;
/** Inspiration rather than news: this section stays out of the brief. */
const EXCLUDED_AREAS = new Set(['Travel']);

const isMajor = (a: BriefCandidate) => (a.importance ?? 0) >= MAJOR_IMPORTANCE;
const countsTowardCap = (a: BriefCandidate) => isPoliticsOrConflict(a.topicType) && !isMajor(a);
const isConstructive = (a: BriefCandidate) => parseTone(a.tone) === 'constructive';
const politicsCount = (picked: BriefCandidate[]) => picked.filter(countsTowardCap).length;

function rankedOrder<T extends BriefCandidate>(a: T, b: T) {
  return (b.importance ?? 0) - (a.importance ?? 0) || b.publishedAt.getTime() - a.publishedAt.getTime() || (a.id ?? '').localeCompare(b.id ?? '');
}

/**
 * Guarantee at least one constructive story when one is available: a full
 * brief without one displaces the weakest non-major pick (lowest
 * importance, then oldest) for the best constructive story. Never displaces a major
 * event, and never breaks the politics/conflict cap.
 */
function ensureConstructive<T extends BriefCandidate>(picked: T[], ranked: T[], size: number): T[] {
  if (picked.some(isConstructive)) return picked;
  if (picked.length < size) return picked; // Short brief: the greedy pass already took every eligible story.
  const candidate = ranked.find((a) => isConstructive(a) && !picked.includes(a) && !picked.some((p) => sameStory(p, a)));
  if (!candidate) return picked;
  let weakest = -1;
  picked.forEach((p, i) => {
    if (isMajor(p)) return;
    if (weakest === -1 || rankedOrder(p, picked[weakest]) > 0) weakest = i;
  });
  if (weakest === -1) return picked;
  const rest = picked.filter((_, i) => i !== weakest);
  if (countsTowardCap(candidate) && politicsCount(rest) >= MAX_POLITICS_CONFLICT) return picked;
  const insertAt = rest.findIndex((p) => ranked.indexOf(p) > ranked.indexOf(candidate));
  if (insertAt === -1) rest.push(candidate);
  else rest.splice(insertAt, 0, candidate);
  return rest;
}

export function pickBrief<T extends BriefCandidate>(articles: T[], size = BRIEF_SIZE): T[] {
  const ranked = articles
    .filter((a) => (a.importance ?? 0) >= MIN_IMPORTANCE && !EXCLUDED_AREAS.has(a.primaryArea))
    .sort(rankedOrder);
  const picked: T[] = [];
  for (const a of ranked) {
    if (picked.length === size) break;
    if (countsTowardCap(a) && politicsCount(picked) >= MAX_POLITICS_CONFLICT) continue;
    if (picked.some((p) => sameStory(p, a))) continue;
    picked.push(a);
  }
  return ensureConstructive(picked, ranked, size);
}
