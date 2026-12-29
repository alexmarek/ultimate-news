// lib/2026-12-28-home-data.ts
// The home page's feed payload, cached per feed day. One narrowed query
// (plus the distinct-area and latest-fetch queries the header needs) serves
// every visitor; per-request filtering (hide-read, category, day) happens
// in plain JS on the revived array, and the search/forYou views keep their
// own uncached queries. Successful ingest revalidates the `home-feed` tag.

import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import { visibleArticleFilter } from '@/lib/config/dailyFeed';
import { dayKey } from '@/lib/groupByDay';
import type { HomeStory } from '@/lib/2026-12-28-home-story';

/** JSON-safe form of HomeStory: dates travel as ISO strings, revived on read. */
export interface HomeStoryDto extends Omit<HomeStory, 'publishedAt'> {
  publishedAt: string;
}

export interface HomeFeedDto {
  stories: HomeStoryDto[];
  categories: string[];
  latestFetchedAt: string | null;
}

async function loadHomeFeed(day: string): Promise<HomeFeedDto> {
  // Noon UTC of the feed day: a deterministic reference instant, so the
  // cached payload for a day is identical no matter when it is first built.
  // No extra publishedAt limit here: visibleArticleFilter already caps the
  // age per category (14 days for news, longer for curated categories), and
  // the front page, day pages and brief apply their own windows in JS.
  const ref = new Date(`${day}T12:00:00Z`);
  const feedFilter = visibleArticleFilter(ref.getTime());
  const [rows, categoryRows, latest] = await Promise.all([
    prisma.article.findMany({
      where: feedFilter,
      orderBy: { publishedAt: 'desc' },
      select: {
        id: true,
        title: true,
        summary: true,
        excerpt: true,
        imageUrl: true,
        importance: true,
        forYou: true,
        primaryArea: true,
        topicType: true,
        tone: true,
        publishedAt: true,
        clusterId: true,
        sourceId: true,
        source: { select: { id: true, name: true } },
        cluster: { select: { id: true, sourcesAttributed: true } },
      },
    }),
    prisma.article.findMany({
      where: feedFilter,
      select: { primaryArea: true },
      distinct: ['primaryArea'],
      take: 20,
    }),
    prisma.article.findFirst({
      where: feedFilter,
      orderBy: { fetchedAt: 'desc' },
      select: { fetchedAt: true },
    }),
  ]);
  return {
    stories: rows.map((row) => ({ ...row, publishedAt: row.publishedAt.toISOString() })),
    categories: categoryRows.map((row) => row.primaryArea),
    latestFetchedAt: latest ? latest.fetchedAt.toISOString() : null,
  };
}

export const getHomeFeed = unstable_cache(loadHomeFeed, ['home-feed'], {
  tags: ['home-feed'],
  revalidate: 3600,
});

export function homeFeedFor(now: Date): Promise<HomeFeedDto> {
  return getHomeFeed(dayKey(now));
}

/** Revive a cached DTO into HomeStory[] with real Date objects. */
export function toStories(dto: HomeFeedDto): HomeStory[] {
  return dto.stories.map((story) => ({ ...story, publishedAt: new Date(story.publishedAt) }));
}
