/**
 * Streaming placeholder for HomeFeedBody. Mirrors the real blocks with the
 * same fixed-height containers (AffectsYou row, aspect-[3/2] brief image,
 * headline/deck minimums, archive rows, edition nav) so nothing below the
 * header moves when the body resolves. Pass `showBrief` off for category
 * views, which never render the brief.
 */
export default function HomeFeedFallback({ showBrief = true }: { showBrief?: boolean }) {
  return <div aria-hidden="true" className="min-h-[1200px] md:min-h-[1400px]">
    <div className="mb-7 border-t-[3px] border-[var(--ink)]">
      <div className="flex min-h-11 items-center gap-3 py-2"><span className="h-4 w-24 bg-[var(--rule)]" /><span className="h-4 w-16 bg-[var(--rule)]" /></div>
    </div>
    {showBrief && <div>
      <div className="mb-3 h-4 w-28 bg-[var(--rule)]" />
      <div className="relative -mx-4 mb-4 block aspect-[3/2] w-[calc(100%+2rem)] overflow-hidden bg-[var(--rule)] md:mx-0 md:w-full" />
      <div className="min-h-[74px] md:min-h-[118px]"><div className="h-8 w-full bg-[var(--rule)]" /><div className="mt-2 h-8 w-2/3 bg-[var(--rule)]" /></div>
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_240px]"><div className="min-h-[54px] md:min-h-[81px]"><div className="h-5 w-full bg-[var(--rule)]" /><div className="mt-2 h-5 w-3/4 bg-[var(--rule)]" /></div><div className="h-12 w-40 bg-[var(--rule)]" /></div>
    </div>}
    <div className={`${showBrief ? 'mt-9' : ''} border-t-[3px] border-[var(--ink)] pt-3`}>
      <div className="h-10 w-64 bg-[var(--rule)]" />
      <div className="mt-2">
        <div className="h-[160px] border-b border-[var(--rule)]" />
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-[76px] border-b border-[var(--rule)]" />)}
      </div>
    </div>
    <div className="mt-8 flex min-h-11 items-center justify-between border-t border-[var(--ink)] py-2"><div className="h-4 w-32 bg-[var(--rule)]" /><div className="h-4 w-32 bg-[var(--rule)]" /></div>
  </div>;
}
