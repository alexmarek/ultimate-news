import { formatDistanceToNow } from 'date-fns';
import SiteHeader from '@/components/SiteHeader';
import { homeFeedFor } from '@/lib/2026-12-28-home-data';

/** Header shell: streams as soon as the cached feed payload resolves. */
export default async function HomeHeader({ homeHref, showHideRead, activeCategory, selectedDay, now }: {
  homeHref: string; showHideRead?: boolean; activeCategory?: string; selectedDay?: string; now: Date;
}) {
  const feed = await homeFeedFor(now);
  const latest = feed.latestFetchedAt ? new Date(feed.latestFetchedAt) : null;
  const updated = latest ? formatDistanceToNow(latest, { addSuffix: true }) : null;
  const stale = latest ? now.getTime() - latest.getTime() > 24 * 60 * 60 * 1000 : false;
  return <SiteHeader homeHref={homeHref} showHideRead={showHideRead} categories={feed.categories} activeCategory={activeCategory} selectedDay={selectedDay} updated={updated} stale={stale} />;
}
