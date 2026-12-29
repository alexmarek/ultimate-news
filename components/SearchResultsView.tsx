import { Suspense } from 'react';
import KeyboardNavWrapper from '@/components/KeyboardNavWrapper';
import NewsCard from '@/components/NewsCard';
import Pagination from '@/components/Pagination';
import { archiveExclusions } from '@/lib/2026-11-13-archive-exclusions';
import { visibleArticleFilter } from '@/lib/config/dailyFeed';
import { prisma } from '@/lib/db';

const PER_PAGE = 12;

function buildSearchWhere(query: string) {
  return { OR: [
    { title: { contains: query, mode: 'insensitive' } },
    { summary: { contains: query, mode: 'insensitive' } },
    { excerpt: { contains: query, mode: 'insensitive' } },
  ] };
}

/**
 * Search and "stories that affect you" views. Deliberately uncached: the
 * query is arbitrary user input and the results are paginated. Uses the
 * same narrow select as the home feed.
 */
export default async function SearchResultsView({ query, category, page, hideRead, readIds, forYouView, now }: {
  query: string; category: string; page: number; hideRead: boolean; readIds: Set<string>; forYouView: boolean; now: Date;
}) {
  const excludedIds = archiveExclusions([], readIds, hideRead);
  const baseWhere: any = { ...visibleArticleFilter(now.getTime()) };
  if (excludedIds.length) baseWhere.id = { notIn: excludedIds };
  if (category && category !== 'all') baseWhere.primaryArea = category;
  if (query) Object.assign(baseWhere, buildSearchWhere(query));
  if (forYouView) baseWhere.forYou = { not: null };
  const [stories, total] = await Promise.all([
    prisma.article.findMany({
      where: baseWhere,
      orderBy: forYouView ? [{ importance: 'desc' }, { publishedAt: 'desc' }] : { publishedAt: 'desc' },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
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
    prisma.article.count({ where: baseWhere }),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);
  const card = (story: (typeof stories)[number]) => <NewsCard key={story.id} article={story} cluster={story.cluster} isRead={readIds.has(story.id)} dataKbId={story.id} />;
  return <>
    <h1 className="mb-4 border-t-[3px] border-[var(--ink)] pt-3 font-serif text-headline font-semibold">{forYouView ? 'Stories that affect you' : `Search results for “${query}”`}</h1>
    {stories.length ? <KeyboardNavWrapper articleIds={stories.map((story) => story.id)}>{stories.map((story) => card(story))}</KeyboardNavWrapper> : <p className="py-8 text-[var(--meta)]">No stories found.</p>}
    {totalPages > 1 && <div className="mt-8"><Suspense><Pagination currentPage={page} totalPages={totalPages} query={query} category={category} /></Suspense></div>}
  </>;
}
