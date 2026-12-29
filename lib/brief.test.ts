import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBrief } from '@/lib/brief';

const a = (id: string, primaryArea: string, importance: number | null, day: number, topicType?: string | null, tone?: string | null) => ({
  id, primaryArea, importance, publishedAt: new Date(Date.UTC(2026, 9, day)), topicType, tone,
});

test('the brief takes the most important stories, newest first on ties, skips minor and Travel ones; Science is eligible', () => {
  const picked = pickBrief([
    a('w1', 'World News', 5, 10), a('w2', 'World News', 5, 12), a('w3', 'World News', 5, 11),
    a('b1', 'Business', 4, 12), a('s1', 'Science', 4, 9), a('p1', 'Positive News', 3, 11),
    a('t1', 'Travel', 5, 12), a('e1', 'Environment', 3, 12), a('x1', 'Business', null, 12), a('e2', 'Environment', 3, 8),
  ]);
  // Unclassified majors are dormant-safe: not counted toward the politics cap.
  assert.deepEqual(picked.map((p) => p.id), ['w2', 'w3', 'w1', 'b1', 's1']);
});

test('Positive News can fill the brief when it is important enough', () => {
  const picked = pickBrief([
    a('p1', 'Positive News', 4, 12, 'science', 'constructive'),
    a('b1', 'Business', 4, 11), a('s1', 'Science', 3, 12), a('e1', 'Environment', 3, 10),
  ]);
  assert.deepEqual(picked.map((p) => p.id), ['p1', 'b1', 's1', 'e1']);
});

test('at most two politics/conflict stories, by topic type regardless of section', () => {
  const picked = pickBrief([
    a('biz-pol-1', 'Business', 4, 12, 'politics'),
    a('wn-pol-1', 'World News', 4, 11, 'politics'),
    a('wn-pol-2', 'World News', 4, 10, 'conflict'),
    a('env-pol', 'Environment', 4, 9, 'politics'),
    a('wn-sci', 'World News', 4, 8, 'science'),
    a('b1', 'Business', 3, 12, 'economy'),
  ]);
  // The Environment politics story does not count as "not politics" — it is
  // the third politics story and is skipped; the World News science story
  // is not politics despite its section.
  assert.deepEqual(picked.map((p) => p.id), ['biz-pol-1', 'wn-pol-1', 'wn-sci', 'b1']);
  assert.equal(picked.filter((p) => ['politics', 'conflict'].includes(p.topicType ?? '')).length, 2);
});

test('a major politics event bypasses the cap: never hide major events', () => {
  const picked = pickBrief([
    a('pm', 'World News', 5, 12, 'conflict'),
    a('p1', 'World News', 4, 12, 'politics'),
    a('p2', 'World News', 4, 11, 'politics'),
    a('p3', 'World News', 4, 10, 'politics'),
    a('biz', 'Business', 4, 9, 'economy'),
    a('sci', 'Science', 3, 12, 'science'),
  ]);
  assert.deepEqual(picked.map((p) => p.id), ['pm', 'p1', 'p2', 'biz', 'sci']);
  assert.equal(picked.filter((p) => ['politics', 'conflict'].includes(p.topicType ?? '')).length, 3);
});

test('a full brief without a constructive story displaces the weakest non-major for one', () => {
  const picked = pickBrief([
    a('m1', 'World News', 5, 12, 'conflict', 'negative'),
    a('n1', 'Business', 4, 12, 'economy', 'neutral'),
    a('n2', 'Technology', 4, 11, 'technology', 'negative'),
    a('n3', 'Environment', 4, 10, 'environment', 'neutral'),
    a('n4', 'World News', 4, 9, 'politics', 'negative'),
    a('good', 'Science', 3, 12, 'science', 'constructive'),
  ]);
  assert.deepEqual(picked.map((p) => p.id), ['m1', 'n1', 'n2', 'n3', 'good']);
});

test('an all-major brief is never displaced for a constructive story', () => {
  const picked = pickBrief([
    a('m1', 'World News', 5, 12, 'conflict', 'negative'),
    a('m2', 'Business', 5, 11, 'economy', 'negative'),
    a('m3', 'Technology', 5, 10, 'technology', 'neutral'),
    a('m4', 'Environment', 5, 9, 'environment', 'negative'),
    a('m5', 'Science', 5, 8, 'science', 'neutral'),
    a('good', 'Positive News', 3, 12, 'science', 'constructive'),
  ]);
  assert.deepEqual(picked.map((p) => p.id), ['m1', 'm2', 'm3', 'm4', 'm5']);
});

test('no swap when a constructive story already made the brief', () => {
  const picked = pickBrief([
    a('good', 'Positive News', 4, 12, 'science', 'constructive'),
    a('n1', 'Business', 4, 11), a('n2', 'Technology', 4, 10), a('n3', 'Environment', 4, 9), a('n4', 'World News', 4, 8),
  ]);
  assert.deepEqual(picked.map((p) => p.id), ['good', 'n1', 'n2', 'n3', 'n4']);
});

test('a cap-blocked constructive story is not forced into a short brief', () => {
  const picked = pickBrief([
    a('p1', 'World News', 4, 12, 'politics', 'negative'),
    a('p2', 'World News', 4, 11, 'politics', 'negative'),
    a('n1', 'Business', 4, 10, 'economy', 'negative'),
    a('good', 'World News', 3, 12, 'politics', 'constructive'),
  ]);
  // Forcing `good` in would break the two-politics cap; the cap wins.
  assert.deepEqual(picked.map((p) => p.id), ['p1', 'p2', 'n1']);
});

test('ties on importance and time break by id, so the brief is deterministic', () => {
  const picked = pickBrief([
    a('zeta', 'Business', 4, 12), a('alpha', 'Business', 4, 12), a('mid', 'Business', 4, 12),
  ]);
  assert.deepEqual(picked.map((p) => p.id), ['alpha', 'mid', 'zeta']);
});

test('the same event from two sources appears once (live case: tagesschau and FAZ on the Pope)', () => {
  const pope1 = {
    id: 'ts', primaryArea: 'World News', importance: 5, publishedAt: new Date(Date.UTC(2026, 9, 13, 18)),
    title: 'Pope Leo XIV has lung cancer',
    summary: '**Pope Leo XIV, 71, has undergone surgery to remove a lung tumour after doctors discovered an adenocarcinoma, a common form of lung cancer, during a routine examination.**',
  };
  const pope2 = {
    id: 'faz', primaryArea: 'World News', importance: 5, publishedAt: new Date(Date.UTC(2026, 9, 13, 17)),
    title: 'Vatican: Pope Leo XIV has cancer',
    summary: "**A malignant nodule was discovered in Pope Leo XIV's lung during a routine examination and has been successfully removed; the Vatican has now confirmed it was cancerous.**",
  };
  const hybrid = {
    id: 'eu', primaryArea: 'Business', importance: 4, publishedAt: new Date(Date.UTC(2026, 9, 13, 16)),
    title: 'EU brakes hybrid imports: Can German carmakers profit?',
    summary: '**The EU has imposed a four-year import cap on Chinese hybrid vehicles to protect European automakers.**',
  };
  const dax = {
    id: 'dax', primaryArea: 'Business', importance: 4, publishedAt: new Date(Date.UTC(2026, 9, 13, 15)),
    title: 'Market report: DAX drifts into negative territory',
    summary: '**The DAX ended the trading day slightly negative as semiconductor stocks sold off and earnings season disappointed.**',
  };
  assert.deepEqual(pickBrief([pope1, pope2, hybrid, dax]).map((p) => p.id), ['ts', 'eu', 'dax']);
});

test('articles in the same story cluster count as one story', () => {
  const x = { ...a('x', 'World News', 5, 12), clusterId: 'c1', title: 'Talks resume', summary: '**Talks resumed.**' };
  const y = { ...a('y', 'Business', 5, 11), clusterId: 'c1', title: 'Markets react', summary: '**Markets reacted.**' };
  assert.deepEqual(pickBrief([x, y]).map((p) => p.id), ['x']);
});
