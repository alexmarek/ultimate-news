// scripts/2026-12-28-brief-diff.ts
// Before/after proof for PR 2 (brief/source balance) on synthetic fixtures —
// no database, no network. Run: npx tsx scripts/2026-12-28-brief-diff.ts
//
// "Before" is a faithful replica of the pre-PR2 pickBrief (importance desc,
// newest first, max 2 per section, Science/Positive News/Travel excluded).
// "After" is the real lib/brief.ts pickBrief. Real-data before/after and
// dry runs of the new sources are owner steps (see
// docs/2026-12-28-brief-balance-notes.md) and are [Unverified] here.

import { pickBrief, sameStory, type BriefCandidate } from '@/lib/brief';

const LEISURE = new Set(['Science', 'Positive News', 'Travel']);

function oldPickBrief(articles: BriefCandidate[], size = 5): BriefCandidate[] {
  const ranked = articles
    .filter((a) => (a.importance ?? 0) >= 3 && !LEISURE.has(a.primaryArea))
    .sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0) || b.publishedAt.getTime() - a.publishedAt.getTime());
  const perCategory = new Map<string, number>();
  const picked: BriefCandidate[] = [];
  for (const a of ranked) {
    const n = perCategory.get(a.primaryArea) ?? 0;
    if (n >= 2 || picked.some((p) => sameStory(p, a))) continue;
    perCategory.set(a.primaryArea, n + 1);
    picked.push(a);
    if (picked.length === size) break;
  }
  return picked;
}

const d = (day: number, hour = 12) => new Date(Date.UTC(2026, 11, day, hour));
const row = (id: string, primaryArea: string, importance: number, day: number, hour: number, topicType: string, tone: string): BriefCandidate => ({
  id, primaryArea, importance, publishedAt: d(day, hour), topicType, tone,
  title: `${id} headline`, summary: `**${id} summary.**`,
});

// Day A: a politics-heavy day. Before: politics fills the brief by section
// rules. After: cap by topic type (the Environment climate agreement counts
// as politics), major war story stays, a constructive story is guaranteed.
const dayA: BriefCandidate[] = [
  row('war', 'World News', 5, 28, 18, 'conflict', 'negative'),
  row('election', 'World News', 4, 28, 17, 'politics', 'neutral'),
  row('sanctions', 'Business', 4, 28, 16, 'politics', 'negative'),
  row('climate-deal', 'Environment', 4, 28, 15, 'politics', 'neutral'),
  row('markets', 'Business', 4, 28, 14, 'economy', 'negative'),
  row('fusion', 'Science', 4, 28, 13, 'science', 'constructive'),
  row('vaccines', 'Positive News', 3, 28, 12, 'science', 'constructive'),
  row('tech', 'Technology', 3, 28, 11, 'technology', 'neutral'),
];

// Day B: a quiet day with science and positive news. Before: Science and
// Positive News are excluded, so the brief is thin. After: they fill it.
const dayB: BriefCandidate[] = [
  row('breakthrough', 'Science', 4, 27, 18, 'science', 'constructive'),
  row('rescue', 'Positive News', 4, 27, 17, 'other', 'constructive'),
  row('local', 'World News', 3, 27, 16, 'politics', 'neutral'),
  row('weather', 'Environment', 3, 27, 15, 'environment', 'negative'),
  row('trip', 'Travel', 4, 27, 14, 'other', 'constructive'),
  row('stocks', 'Business', 3, 27, 13, 'economy', 'neutral'),
];

for (const [name, day] of [['Day A (politics-heavy)', dayA], ['Day B (quiet)', dayB]] as const) {
  console.log(name);
  console.log('  before:', oldPickBrief(day).map((a) => `${a.id}(${a.primaryArea}, imp ${a.importance})`).join('  ') || '(empty)');
  console.log('  after: ', pickBrief(day).map((a) => `${a.id}(${a.primaryArea}, imp ${a.importance}, ${a.topicType}/${a.tone})`).join('  ') || '(empty)');
  console.log();
}
