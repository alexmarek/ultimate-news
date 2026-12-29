/** Streaming placeholder for SearchResultsView: headline + 12 row slots. */
export default function SearchFallback() {
  return <div aria-hidden="true" className="min-h-[1100px]">
    <div className="mb-4 border-t-[3px] border-[var(--ink)] pt-3"><div className="h-10 w-72 bg-[var(--rule)]" /></div>
    {Array.from({ length: 12 }, (_, i) => <div key={i} className="h-[76px] border-b border-[var(--rule)]" />)}
  </div>;
}
