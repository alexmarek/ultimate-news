// lib/markets/petrol.ts
// Daily German pump prices for Super E10 and diesel: the median of all reporting stations, taxes
// included. Read from fuel-prices.eu's national summary of the official station data
// (Bundeskartellamt MTS-K, distributed by Tankerkönig, CC BY 4.0). Free, no key.

import { dayKey } from '@/lib/groupByDay';

export const PETROL_PAGE = 'https://www.fuel-prices.eu/live/germany/';
export const PETROL_DATA_URL = `${PETROL_PAGE}?format=json`;

const TIME_ZONE = 'Europe/Berlin';
const HOUR = 60 * 60 * 1000;
/** The source refreshes about hourly, so anything older than a day means it has stopped updating. */
const MAX_SOURCE_AGE_MS = 24 * HOUR;
/** Older than this is no longer a current price: the section is hidden. */
const MAX_DISPLAY_AGE_MS = 72 * HOUR;
/** A national median comes from about 14,000 stations; far fewer means partial data. */
const MIN_STATIONS = 5000;
const MAX_READINGS = 8;

export interface PetrolReading {
  /** When the source computed the prices (ISO 8601). */
  asOf: string;
  /** EUR per litre. */
  e10: number;
  diesel: number;
}

export interface PetrolSnapshot {
  sourceUrl: string;
  /** Newest first, at most one per German calendar day. */
  readings: PetrolReading[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** A plausible pump price in EUR per litre. */
const isPrice = (v: unknown): v is number => typeof v === 'number' && v >= 1 && v <= 4;

export type PetrolParse = { reading: PetrolReading } | { error: string };

/** Validates the source's JSON. Anything doubtful is rejected, so the last good price is kept. */
export function parsePetrolResponse(body: unknown, now: number): PetrolParse {
  const fp = isRecord(body) ? body.fp : undefined;
  if (!isRecord(fp)) return { error: 'unexpected response shape' };
  if (!isRecord(fp.country) || fp.country.code !== 'DE') return { error: 'not the German summary' };
  if (fp.stale !== false) return { error: 'the source does not mark its data as fresh' };
  const asOf = typeof fp.updated === 'string' ? fp.updated : '';
  const time = Date.parse(asOf);
  if (!Number.isFinite(time)) return { error: 'no timestamp' };
  if (now - time > MAX_SOURCE_AGE_MS) return { error: `data older than 24 hours (${asOf})` };
  if (time - now > HOUR) return { error: `timestamp in the future (${asOf})` };

  const prices = Array.isArray(fp.prices) ? fp.prices.filter(isRecord) : [];
  // The median, not the `value` field: that one holds the mean.
  const median = (fuelCode: string): number | null => {
    const row = prices.find((p) => p.fuel_code === fuelCode);
    if (!row || row.currency !== 'EUR' || row.unit !== 'L') return null;
    if (typeof row.n !== 'number' || row.n < MIN_STATIONS) return null;
    return isPrice(row.median) ? row.median : null;
  };
  const e10 = median('E10');
  const diesel = median('B7');
  if (e10 === null || diesel === null) return { error: 'E10 or diesel median missing or implausible' };
  return { reading: { asOf, e10, diesel } };
}

function isReading(v: unknown): v is PetrolReading {
  return isRecord(v) && typeof v.asOf === 'string' && Number.isFinite(Date.parse(v.asOf)) && isPrice(v.e10) && isPrice(v.diesel);
}

/** The readings in a stored snapshot. Rows saved by the old weekly source have none. */
function storedReadings(value: unknown): PetrolReading[] {
  return isRecord(value) && Array.isArray(value.readings) ? value.readings.filter(isReading) : [];
}

/** Adds a reading to the stored snapshot: one per German day (the latest wins), newest first. */
export function addReading(previous: unknown, reading: PetrolReading): PetrolSnapshot {
  const newestFirst = [reading, ...storedReadings(previous)].sort((a, b) => Date.parse(b.asOf) - Date.parse(a.asOf));
  const days = new Set<string>();
  const readings = newestFirst.filter((r) => {
    const day = dayKey(new Date(r.asOf), TIME_ZONE);
    if (days.has(day)) return false;
    days.add(day);
    return true;
  });
  return { sourceUrl: PETROL_PAGE, readings: readings.slice(0, MAX_READINGS) };
}

/** The stored snapshot if it is recent enough to show as current, otherwise null. */
export function showablePetrol(value: unknown, now: number): PetrolSnapshot | null {
  const readings = storedReadings(value);
  if (readings.length === 0 || now - Date.parse(readings[0].asOf) > MAX_DISPLAY_AGE_MS) return null;
  return { sourceUrl: PETROL_PAGE, readings };
}

export interface PetrolResult {
  reading?: PetrolReading;
  /** What happened (for the diagnostics report). */
  attempts: Array<Record<string, unknown>>;
}

export async function fetchPetrolPrices(timeoutMs = 25_000): Promise<PetrolResult> {
  const url = PETROL_DATA_URL;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0 (ultimate-news)', Accept: 'application/json' },
    });
    if (!res.ok) return { attempts: [{ url, status: res.status }] };
    const parsed = parsePetrolResponse(await res.json(), Date.now());
    if ('error' in parsed) return { attempts: [{ url, status: res.status, error: parsed.error }] };
    return { reading: parsed.reading, attempts: [{ url, status: res.status, asOf: parsed.reading.asOf }] };
  } catch (e) {
    return { attempts: [{ url, error: e instanceof Error ? e.message : String(e) }] };
  }
}
