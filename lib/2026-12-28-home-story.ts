// lib/2026-12-28-home-story.ts
// The narrow shape of an article the home page actually renders. The feed
// query selects exactly these columns (no `content`, no `embedding`, no
// `areas`/`topics`/`entities`), so a page load never hauls the biggest
// columns out of the database.

export interface HomeStory {
  id: string;
  title: string;
  summary: string | null;
  /** Fallback deck text when the summary has no first sentence (MorningBrief). */
  excerpt: string;
  imageUrl: string | null;
  importance: number | null;
  forYou: string | null;
  primaryArea: string;
  /** Story type for brief balancing (lib/topicTone.ts); null before classification and for fallback summaries. */
  topicType: string | null;
  /** negative | neutral | constructive (lib/topicTone.ts); null before classification and for fallback summaries. */
  tone: string | null;
  publishedAt: Date;
  clusterId: string | null;
  sourceId: string;
  source: { id: string; name: string };
  cluster: { id: string; sourcesAttributed: string } | null;
}
