import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addReading, parsePetrolResponse, showablePetrol, PETROL_PAGE } from '@/lib/markets/petrol';
import { computePerformance, parseEodhd, parseStooqCsv, parseYahooChart } from '@/lib/markets/etfs';

// Made-up prices in the shape of the source's JSON. `value` is the mean there; the median is what we use.
const NOW = Date.parse('2026-10-12T08:00:00Z');
const PRICES = [
  { fuel: 'Super E10', fuel_code: 'E10', median: 1.739, mean: 1.744, value: 1.744, currency: 'EUR', unit: 'L', n: 14000 },
  { fuel: 'Super E5', fuel_code: 'E5', median: 1.799, mean: 1.801, value: 1.801, currency: 'EUR', unit: 'L', n: 14500 },
  { fuel: 'Diesel (B7)', fuel_code: 'B7', median: 1.689, mean: 1.692, value: 1.692, currency: 'EUR', unit: 'L', n: 14900 },
];
const response = (fp: Record<string, unknown> = {}) => ({
  fp: { country: { code: 'DE' }, stale: false, updated: '2026-10-12T09:30:00+02:00', prices: PRICES, ...fp },
});
const withPrice = (code: string, patch: Record<string, unknown>) => response({ prices: PRICES.map((p) => (p.fuel_code === code ? { ...p, ...patch } : p)) });
const reading = (asOf: string, e10 = 1.739, diesel = 1.689) => ({ asOf, e10, diesel });

test('petrol: the E10 and diesel medians are read with the source timestamp', () => {
  assert.deepEqual(parsePetrolResponse(response(), NOW), { reading: reading('2026-10-12T09:30:00+02:00') });
});

test('petrol: doubtful responses are rejected, so the last good price is kept', () => {
  const bad: [string, unknown][] = [
    ['not an object', 'oops'],
    ['other country', response({ country: { code: 'AT' } })],
    ['marked stale', response({ stale: true })],
    ['no stale flag', response({ stale: undefined })],
    ['no timestamp', response({ updated: undefined })],
    ['older than a day', response({ updated: '2026-10-11T09:00:00+02:00' })],
    ['from the future', response({ updated: '2026-10-12T18:00:00+02:00' })],
    ['no diesel', response({ prices: PRICES.filter((p) => p.fuel_code !== 'B7') })],
    ['implausibly high', withPrice('E10', { median: 17.39 })],
    ['implausibly low', withPrice('B7', { median: 0.169 })],
    ['price as text', withPrice('E10', { median: '1.739' })],
    ['too few stations', withPrice('E10', { n: 40 })],
    ['other currency', withPrice('E10', { currency: 'CHF' })],
  ];
  for (const [label, body] of bad) assert.ok('error' in parsePetrolResponse(body, NOW), label);
});

test('petrol: one reading per German day (the latest wins), newest first', () => {
  let snapshot = addReading(null, reading('2026-10-10T09:00:00+02:00', 1.75));
  snapshot = addReading(snapshot, reading('2026-10-11T09:00:00+02:00', 1.74));
  snapshot = addReading(snapshot, reading('2026-10-11T15:00:00+02:00', 1.76));
  // 23:30 UTC is already the next day in Germany.
  snapshot = addReading(snapshot, reading('2026-10-11T23:30:00Z', 1.73));
  assert.deepEqual(snapshot.readings.map((r) => r.e10), [1.73, 1.76, 1.75]);
  assert.equal(snapshot.sourceUrl, PETROL_PAGE);
});

test('petrol: only the last 8 days are kept', () => {
  let snapshot = addReading(null, reading('2026-10-01T09:00:00+02:00'));
  for (let day = 2; day <= 12; day++) snapshot = addReading(snapshot, reading(`2026-10-${String(day).padStart(2, '0')}T09:00:00+02:00`));
  assert.equal(snapshot.readings.length, 8);
  assert.equal(snapshot.readings[0].asOf, '2026-10-12T09:00:00+02:00');
});

test('petrol: a row stored by the old weekly source is ignored', () => {
  const old = { source: 'EU Weekly Oil Bulletin', sourceUrl: 'x', weeks: [{ date: '2026-10-05', super95: 1.78, diesel: 1.7 }] };
  assert.deepEqual(addReading(old, reading('2026-10-12T09:00:00+02:00')).readings.length, 1);
  assert.equal(showablePetrol(old, NOW), null);
});

test('petrol: prices older than 3 days are not shown as current', () => {
  const at = (asOf: string) => showablePetrol(addReading(null, reading(asOf)), NOW);
  assert.ok(at('2026-10-09T12:00:00+02:00'));
  assert.equal(at('2026-10-09T09:00:00+02:00'), null);
  assert.equal(showablePetrol(null, NOW), null);
});

test('Stooq CSV and Yahoo chart JSON parse into daily closes', () => {
  assert.deepEqual(parseStooqCsv('Date,Open,High,Low,Close,Volume\n2026-10-09,1,1,1,120.5,10\n2026-10-10,1,1,1,121,10\n'), [
    { date: '2026-10-09', close: 120.5 },
    { date: '2026-10-10', close: 121 },
  ]);
  assert.deepEqual(parseStooqCsv('No data'), []);
  const yahoo = { chart: { result: [{ timestamp: [1791612000, 1791698400, 1791702000], indicators: { quote: [{ close: [100, null, 101] }] } }] } };
  assert.deepEqual(parseYahooChart(yahoo), [
    { date: '2026-10-10', close: 100 },
    { date: '2026-10-11', close: 101 },
  ]);
});

test('performance: day vs previous close, 1 month, year to date (in %)', () => {
  const perf = computePerformance([
    { date: '2025-12-30', close: 100 },
    { date: '2025-12-31', close: 100 },
    { date: '2026-09-10', close: 110 },
    { date: '2026-10-09', close: 120 },
    { date: '2026-10-12', close: 123 },
  ]);
  assert.deepEqual(perf, { lastDate: '2026-10-12', day: 2.5, month: 11.82, ytd: 23 });
  assert.equal(computePerformance([{ date: '2026-10-12', close: 1 }]), null);
});

test('EODHD end-of-day JSON parses into daily closes', () => {
  assert.deepEqual(parseEodhd([{ date: '2026-10-12', close: 140.1, adjusted_close: 140.1 }, { date: 'x', close: 1 }]), [{ date: '2026-10-12', close: 140.1 }]);
  assert.deepEqual(parseEodhd({ error: 'Unauthenticated' }), []);
});
