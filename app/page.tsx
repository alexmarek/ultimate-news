import { Suspense } from 'react';
import { cookies } from 'next/headers';
import HomeFeedBody from '@/components/HomeFeedBody';
import HomeFeedFallback from '@/components/HomeFeedFallback';
import HomeHeader from '@/components/HomeHeader';
import NewsFooter from '@/components/NewsFooter';
import SearchFallback from '@/components/SearchFallback';
import SearchResultsView from '@/components/SearchResultsView';
import SiteHeader from '@/components/SiteHeader';
import { editionWindow } from '@/lib/2026-11-13-editions';

/** Categories for the header fallback (MobileHeader's sheet); the resolved header uses the live distinct list. */
const HEADER_CATEGORIES = ['World News', 'Business', 'Technology', 'Science', 'Environment', 'Positive News', 'Travel'];

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: {
  searchParams: Promise<{ q?: string; category?: string; page?: string; day?: string; hideRead?: string; forYou?: string }>;
}) {
  // The shell awaits only the URL params and the read cookie — no database
  // work — so the header and body stream in behind Suspense boundaries.
  const params = await searchParams;
  const query = params.q?.trim() || '';
  const category = params.category || '';
  const hideRead = params.hideRead === '1';
  const forYouView = params.forYou === '1';
  const searchView = Boolean(query) || forYouView;
  const page = Math.max(1, parseInt(params.page || '1', 10) || 1);
  const now = new Date();
  const cookieStore = await cookies();
  let readIds = new Set<string>();
  try {
    const raw = cookieStore.get('read_articles')?.value;
    if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) readIds = new Set(parsed.filter((id): id is string => typeof id === 'string')); }
  } catch {}
  const homeHref = hideRead ? '/?hideRead=1' : '/';
  // Keep a requested day only while it is inside the six-day edition window.
  const { first, last } = editionWindow(now);
  const selectedDay = params.day && params.day >= first && params.day <= last ? params.day : undefined;

  return <div className="min-h-screen bg-[var(--bg)]">
    <Suspense fallback={<SiteHeader homeHref={homeHref} showHideRead categories={HEADER_CATEGORIES} activeCategory={category} selectedDay={selectedDay} />}>
      <HomeHeader homeHref={homeHref} showHideRead activeCategory={category} selectedDay={selectedDay} now={now} />
    </Suspense>
    <main className="mx-auto max-w-[1248px] px-4 py-5 md:px-6 md:py-7">
      {searchView ? (
        <Suspense fallback={<SearchFallback />}>
          <SearchResultsView query={query} category={category} page={page} hideRead={hideRead} readIds={readIds} forYouView={forYouView} now={now} />
        </Suspense>
      ) : (
        <Suspense fallback={<HomeFeedFallback showBrief={!category || category === 'all'} />}>
          <HomeFeedBody category={category} day={params.day} hideRead={hideRead} readIds={readIds} now={now} />
        </Suspense>
      )}
      <NewsFooter />
    </main>
  </div>;
}
