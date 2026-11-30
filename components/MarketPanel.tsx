import type { EtfSnapshot } from '@/lib/markets/snapshot';
import type { PetrolSnapshot } from '@/lib/markets/petrol';

function Change({ value, suffix = '%' }: { value: number | null; suffix?: string }) {
  if (value === null) return <span>–</span>;
  return <span className="tabular-nums">{value > 0 ? '+' : value < 0 ? '−' : ''}{Math.abs(value).toFixed(2)}{suffix}</span>;
}
const dateLabel = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
// Petrol readings carry a time of day (prices move during the day), shown in German local time.
const dayLabel = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/Berlin' }).format(new Date(iso));
const clockLabel = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Berlin' }).format(new Date(iso));

const link = 'underline underline-offset-2';
/** The CC BY 4.0 credit for the price data. */
function PetrolCredit({ sourceUrl }: { sourceUrl: string }) {
  return <>
    <a className={link} href={sourceUrl} target="_blank" rel="noopener noreferrer">fuel-prices.eu</a>,{' '}
    <a className={link} href="https://www.tankerkoenig.de/" target="_blank" rel="noopener noreferrer">MTS-K via Tankerkönig</a>{' '}
    (<a className={link} href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>)
  </>;
}

export default function MarketPanel({ etfs, petrol }: { etfs: EtfSnapshot | null; petrol: PetrolSnapshot | null }) {
  const quotes = etfs?.quotes.filter((q): q is Extract<typeof q, { day: number | null }> => !('error' in q)) ?? [];
  const latest = petrol?.readings[0]; const previous = petrol?.readings[1];
  const cents = (now: number, before: number | undefined) => before === undefined ? null : Math.round((now - before) * 1000) / 10;
  const fuels = latest ? ([['Super E10', latest.e10, previous?.e10], ['Diesel', latest.diesel, previous?.diesel]] as const) : [];
  if (!quotes.length && !latest) return null;
  return <aside className="text-ui text-[var(--ink)]">
    {quotes.length > 0 && <div className="flex gap-5 overflow-x-auto whitespace-nowrap border-b border-[var(--rule)] bg-[var(--wash)] px-4 py-3 md:hidden" aria-label="Your markets">
      {quotes.map((q) => <span key={q.isin}>{q.name} <strong><Change value={q.day} /></strong></span>)}
    </div>}
    {petrol && latest && <section className="border-b border-[var(--rule)] bg-[var(--wash)] px-4 py-2.5 md:hidden" aria-label="Petrol prices in Germany">
      <p className="flex flex-wrap items-baseline gap-x-6 tabular-nums">
        {fuels.map(([label, now]) => <span key={label} className="whitespace-nowrap">{label} <strong>{now.toFixed(3)} €</strong></span>)}
      </p>
      <p className="mt-1 text-meta text-[var(--meta)]">German median, {dayLabel(latest.asOf)} at {clockLabel(latest.asOf)} · <PetrolCredit sourceUrl={petrol.sourceUrl} /></p>
    </section>}
    <div className="hidden border-t-[3px] border-[var(--ink)] pt-3 md:block">
      <h2 className="mb-3 text-label font-bold uppercase tracking-[1.2px]">Your markets</h2>
      {quotes.length > 0 && <><table className="w-full whitespace-nowrap text-left text-meta tabular-nums"><thead><tr className="border-b border-[var(--ink)] text-[var(--meta)]"><th className="pb-2 font-normal">Fund</th><th className="pb-2 text-right font-normal">Day</th><th className="pb-2 text-right font-normal">1 month</th><th className="pb-2 text-right font-normal">This year</th></tr></thead><tbody>
        {quotes.map((q) => <tr key={q.isin} className="border-b border-[var(--rule)]"><td className="py-2 pr-2">{q.name}</td><td className="py-2 text-right"><Change value={q.day} /></td><td className="py-2 text-right"><Change value={q.month} /></td><td className="py-2 text-right"><Change value={q.ytd} /></td></tr>)}
      </tbody></table><p className="mt-2 text-meta text-[var(--meta)]">Xetra, EUR, close of {dateLabel(quotes[0].lastDate)}; market performance, not your returns.</p></>}
      {latest && <table className="mt-5 w-full whitespace-nowrap text-left text-meta tabular-nums"><thead><tr className="border-b border-[var(--ink)] text-[var(--meta)]"><th className="pb-2 font-normal">Petrol in Germany</th><th className="pb-2 text-right font-normal">Per litre</th><th className="pb-2 text-right font-normal">Change</th></tr></thead><tbody>
        {fuels.map(([label, now, before]) => <tr key={label} className="border-b border-[var(--rule)]"><td className="py-2">{label}</td><td className="py-2 text-right font-semibold">{now.toFixed(3)} €</td><td className="py-2 text-right"><Change value={cents(now, before)} suffix=" ct" /></td></tr>)}
      </tbody></table>}
      {petrol && latest && <p className="mt-2 text-meta text-[var(--meta)]">Median of German stations, {dayLabel(latest.asOf)} at {clockLabel(latest.asOf)}.{previous ? ` Change since ${dayLabel(previous.asOf)}.` : ''} Source: <PetrolCredit sourceUrl={petrol.sourceUrl} />.</p>}
    </div>
  </aside>;
}
