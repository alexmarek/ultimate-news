import { Suspense, cache } from 'react';
import AffectsYou from '@/components/AffectsYou';
import EditionNavigation from '@/components/EditionNavigation';
import KeyboardNavWrapper from '@/components/KeyboardNavWrapper';
import MarketPanel from '@/components/MarketPanel';
import MorningBrief from '@/components/MorningBrief';
import NewsCard from '@/components/NewsCard';
import { homeFeedFor, toStories } from '@/lib/2026-12-28-home-data';
import type { HomeStory } from '@/lib/2026-12-28-home-story';
import { distinctStories } from '@/lib/2026-11-13-distinct-stories';
import { selectEdition } from '@/lib/2026-11-13-editions';
import { pickEditionBrief } from '@/lib/2026-11-13-brief-candidates';
import { feedList, previousDay } from '@/lib/2026-12-29-feed-window';
import { dayLabelParts } from '@/lib/groupByDay';
import { readMarkets } from '@/lib/markets/snapshot';
import { visibleMarkets } from '@/lib/markets/2026-11-22-visibility';
import { canAccess } from '@/lib/fact-check/2026-11-09-auth';

/** Markets are loaded once per request, shared by the mobile and desktop slots. */
const readMarketsOnce = cache(() => readMarkets());

/**
 * The market panel, in its own async component so the brief and stories only
 * wait for the cached feed. The snapshot is read once per request via
 * `readMarketsOnce`; the per-user ETF access check stays uncached, so ETF
 * quotes are still only shown to signed-in fact-check users.
 */
async function MarketPanelSlot({ variant }: { variant: 'mobile' | 'desktop' }) {
  const markets = await readMarketsOnce();
  // ETF quotes (EODHD, personal licence) only for signed-in fact-check users; petrol stays public.
  const marketsShown = visibleMarkets(markets, Boolean(markets.etfs) && await canAccess('manage-fact-checks').catch(() => false));
  if (!marketsShown.etfs && !marketsShown.petrol) return null;
  return variant === 'mobile'
    ? <div className="-mx-4 -mt-5 mb-6 md:hidden"><MarketPanel etfs={marketsShown.etfs} petrol={marketsShown.petrol} /></div>
    : <div className="hidden md:block"><MarketPanel etfs={marketsShown.etfs} petrol={marketsShown.petrol} /></div>;
}

/** Reserves the full mobile panel height (44px quotes strip + 60px petrol) while it streams in. */
function MobileMarketFallback() {
  return <div aria-hidden="true" className="-mx-4 -mt-5 mb-6 h-[104px] bg-[var(--rule)] md:hidden" />;
}

/** Reserves the full desktop panel height (quotes table + petrol table) while it streams in. */
function DesktopMarketFallback() {
  return <div aria-hidden="true" className="hidden h-[334px] bg-[var(--rule)] md:block" />;
}

/**
 * The front page below the header. Reads only the cached feed payload
 * (per-visitor hide-read/category/day filtering happens in JS). The market
 * panel streams separately behind its own Suspense boundaries.
 */
export default async function HomeFeedBody({ category, day, hideRead, readIds, now }: {
  category: string; day?: string; hideRead: boolean; readIds: Set<string>; now: Date;
}) {
  let stories = toStories(await homeFeedFor(now));
  if (hideRead) stories = stories.filter((story) => !readIds.has(story.id));
  if (category && category !== 'all') stories = stories.filter((story) => story.primaryArea === category);
  // A category without a day lists all its stories (no window); the front page
  // uses the rolling 36/60-hour window with a newest-edition fallback. The brief
  // and edition expressions below keep the un-windowed list.
  const list = feedList(stories, day, category, now);
  const frontView = day === undefined && (!category || category === 'all');
  const categoryView = day === undefined && Boolean(category && category !== 'all');
  const edition = selectEdition(stories, day, now);
  const newest = selectEdition(stories, undefined, now).selected;
  const showBrief = (!category || category === 'all') && Boolean(edition.selected && newest && edition.selected.key === newest.key);
  const brief = showBrief && newest ? pickEditionBrief(stories, newest.key, now) : [];
  const remaining = distinctStories(list, brief);
  const offDuty = showBrief ? remaining.filter((story) => story.primaryArea === 'Travel' || story.primaryArea === 'Positive News') : [];
  const offDutyIds = new Set(offDuty.map((story) => story.id));
  const archive = remaining.filter((story) => !offDutyIds.has(story.id));
  const affectsStories = list.filter((story) => story.forYou).sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0) || b.publishedAt.getTime() - a.publishedAt.getTime());
  const displayLabel = edition.selected ? (() => { const { weekday, day, month } = dayLabelParts(edition.selected.date); return `${weekday} ${day} ${month}`; })() : '';
  const card = (story: HomeStory, variant: 'lead' | 'row' | 'off-duty' = 'row') => <NewsCard key={story.id} article={story} cluster={story.cluster} isRead={readIds.has(story.id)} dataKbId={story.id} variant={variant} />;
  const offDutyBlock = offDuty.length > 0 && <aside aria-label="Off duty" className="border-t-[3px] border-[var(--ink)] pt-3"><h2 className="text-label font-bold uppercase tracking-[1.2px]">Off duty</h2>{offDuty.map((story) => card(story, 'off-duty'))}</aside>;

  return <>
    {showBrief && !category && <Suspense fallback={<MobileMarketFallback />}><MarketPanelSlot variant="mobile" /></Suspense>}
    <AffectsYou total={affectsStories.length} hideRead={hideRead} stories={affectsStories.slice(0, 5).map((story) => ({ id: story.id, title: story.title, forYou: story.forYou, sourceName: story.source.name }))} />
    {edition.selected || categoryView ? <KeyboardNavWrapper articleIds={[...archive, ...offDuty].map((story) => story.id)}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <div>
          {showBrief && brief.length > 0 && <MorningBrief articles={brief} readIds={readIds} />}
          <section aria-labelledby="edition-heading" className={`${showBrief && brief.length ? 'mt-9' : ''} border-t-[3px] border-[var(--ink)] pt-3`}>
            <h2 id="edition-heading" className="font-serif text-headline font-semibold">{categoryView ? category : frontView && showBrief ? 'More stories' : `${showBrief ? 'Also from ' : ''}${displayLabel}`}</h2>
            <div className="mt-2">{archive.length ? archive.map((story, index) => card(story, index === 0 ? 'lead' : 'row')) : <p className="py-4 text-ui text-[var(--meta)]">{categoryView ? 'No stories in this category right now.' : 'No other stories in this edition.'}</p>}</div>
          </section>
        </div>
        <div className="space-y-8">{showBrief && !category && <Suspense fallback={<DesktopMarketFallback />}><MarketPanelSlot variant="desktop" /></Suspense>}{offDutyBlock}</div>
      </div>
      {!categoryView && <EditionNavigation newer={frontView ? null : edition.newer} older={frontView ? previousDay(now) : edition.older} category={category} hideRead={hideRead} />}
    </KeyboardNavWrapper> : <p className="py-8 text-[var(--meta)]">No stories in the last six days.</p>}
  </>;
}
