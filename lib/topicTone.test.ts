import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPoliticsOrConflict, parseTone, parseTopicType } from '@/lib/topicTone';

test('parseTopicType accepts only the whitelist', () => {
  assert.equal(parseTopicType('politics'), 'politics');
  assert.equal(parseTopicType('conflict'), 'conflict');
  assert.equal(parseTopicType('Politics'), null);
  assert.equal(parseTopicType('World News'), null);
  assert.equal(parseTopicType(null), null);
  assert.equal(parseTopicType(undefined), null);
  assert.equal(parseTopicType(3), null);
});

test('parseTone accepts only negative, neutral, constructive', () => {
  assert.equal(parseTone('negative'), 'negative');
  assert.equal(parseTone('neutral'), 'neutral');
  assert.equal(parseTone('constructive'), 'constructive');
  assert.equal(parseTone('positive'), null);
  assert.equal(parseTone(null), null);
});

test('isPoliticsOrConflict is true only for politics and conflict', () => {
  assert.equal(isPoliticsOrConflict('politics'), true);
  assert.equal(isPoliticsOrConflict('conflict'), true);
  assert.equal(isPoliticsOrConflict('economy'), false);
  assert.equal(isPoliticsOrConflict(null), false);
  assert.equal(isPoliticsOrConflict('garbage'), false);
});
