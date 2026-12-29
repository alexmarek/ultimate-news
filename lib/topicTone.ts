// lib/topicTone.ts
// Story type and tone, classified at ingest alongside the site section
// (`primaryArea`). The section says where the story is filed; the topic
// type says what kind of story it is — a climate agreement filed under
// Environment is still politics, a solar breakthrough filed under Science
// is still science. Tone says whether the story is bad, mixed/factual, or
// constructive (progress, solutions, things working). The brief uses both
// (lib/brief.ts): at most two politics/conflict stories, at least one
// constructive one, majors (importance 5) exempt from the cap.
//
// Stored as nullable String? on Article (no Prisma enum), so rows from
// before this classification — and fallback summaries, which do not
// classify — simply have null and the brief treats them as unknown:
// never counted toward the politics cap, never counted as constructive.

export const TOPIC_TYPES = [
  'politics',
  'conflict',
  'economy',
  'technology',
  'science',
  'environment',
  'culture',
  'sport',
  'other',
] as const;

export type TopicType = (typeof TOPIC_TYPES)[number];

/** Topic types the brief caps at two of five (major events exempt). */
export const POLITICS_CONFLICT_TYPES: ReadonlySet<TopicType> = new Set(['politics', 'conflict']);

export const TONES = ['negative', 'neutral', 'constructive'] as const;

export type Tone = (typeof TONES)[number];

/** Whitelist parse for values coming from the model or the database. */
export function parseTopicType(value: unknown): TopicType | null {
  return typeof value === 'string' && (TOPIC_TYPES as readonly string[]).includes(value) ? (value as TopicType) : null;
}

/** Whitelist parse for values coming from the model or the database. */
export function parseTone(value: unknown): Tone | null {
  return typeof value === 'string' && (TONES as readonly string[]).includes(value) ? (value as Tone) : null;
}

export function isPoliticsOrConflict(value: unknown): boolean {
  const parsed = parseTopicType(value);
  return parsed !== null && POLITICS_CONFLICT_TYPES.has(parsed);
}
