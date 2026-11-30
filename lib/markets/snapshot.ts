// lib/markets/snapshot.ts
// Refreshes and reads the market data shown on the homepage. Fetched once per
// cron run and stored, so page views never wait on external services. A failed
// refresh keeps the previous snapshot.

import { prisma } from '@/lib/db';
import { PORTFOLIO_ETFS } from '@/lib/config/portfolio';
import { fetchEtf, type EtfQuote } from '@/lib/markets/etfs';
import { addReading, fetchPetrolPrices, showablePetrol, type PetrolSnapshot } from '@/lib/markets/petrol';
import { mapPool } from '@/lib/ingest/pool';

export interface EtfSnapshot {
  fetchedAt: string;
  quotes: EtfQuote[];
}

async function save(id: string, value: unknown) {
  const data = JSON.stringify(value);
  await prisma.marketSnapshot.upsert({ where: { id }, create: { id, data }, update: { data } });
}

async function load(id: string): Promise<unknown> {
  const row = await prisma.marketSnapshot.findUnique({ where: { id } });
  return row ? JSON.parse(row.data) : null;
}

export async function refreshMarkets(): Promise<Record<string, unknown>> {
  const [quotes, petrol] = await Promise.all([mapPool(PORTFOLIO_ETFS, 4, fetchEtf), fetchPetrolPrices()]);

  const etfOk = quotes.some((q) => !('error' in q));
  if (etfOk) await save('etfs', { fetchedAt: new Date().toISOString(), quotes } satisfies EtfSnapshot);
  // A rejected or failed fetch saves nothing, so the last good price stays.
  if (petrol.reading) await save('petrol', addReading(await load('petrol').catch(() => null), petrol.reading));

  return {
    etfs: { saved: etfOk, quotes },
    petrol: { saved: Boolean(petrol.reading), latest: petrol.reading ?? null, attempts: petrol.attempts },
  };
}

export async function readMarkets(): Promise<{ etfs: EtfSnapshot | null; petrol: PetrolSnapshot | null }> {
  try {
    const rows = await prisma.marketSnapshot.findMany({ where: { id: { in: ['etfs', 'petrol'] } } });
    const get = (id: string) => {
      const row = rows.find((r) => r.id === id);
      return row ? JSON.parse(row.data) : null;
    };
    return { etfs: get('etfs'), petrol: showablePetrol(get('petrol'), Date.now()) };
  } catch {
    // Table not created yet (first deploy) or bad data: the panel is simply hidden.
    return { etfs: null, petrol: null };
  }
}
