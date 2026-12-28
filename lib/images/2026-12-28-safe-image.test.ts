import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPublicImage, ImageFetchError, type ImageHopResult } from './2026-12-28-safe-image';

const PUBLIC = async () => [{ address: '93.184.216.34', family: 4 }];

const okImage: ImageHopResult = { status: 200, contentType: 'image/jpeg', body: Buffer.from([0xff, 0xd8, 0xff]) };

/** A hop that replays scripted responses and records visited URLs. */
function scriptedHop(script: Array<ImageHopResult | Error>, calls: string[] = []) {
  return async (url: URL) => {
    calls.push(url.href);
    const next = script.shift();
    if (!next) throw new Error('unexpected hop');
    if (next instanceof Error) throw next;
    return next;
  };
}

const expectStatus = async (promise: Promise<unknown>, status: number) => {
  await assert.rejects(promise, (error: unknown) => error instanceof ImageFetchError && error.status === status);
};

test('rejects unsafe destinations before connecting', async () => {
  await expectStatus(fetchPublicImage('http://127.0.0.1/secret'), 400);
  await expectStatus(fetchPublicImage('https://example.com/x', { resolver: async () => [{ address: '10.0.0.5', family: 4 }] }), 400);
  await expectStatus(fetchPublicImage('file:///etc/passwd'), 400);
});

test('returns the image bytes on a 200 image response', async () => {
  const body = await fetchPublicImage('https://cdn.example.com/a.jpg', { resolver: PUBLIC, hop: scriptedHop([okImage]) });
  assert.deepEqual(body, okImage.body);
});

test('a redirect to a private address is rejected at the next hop', async () => {
  const calls: string[] = [];
  await expectStatus(fetchPublicImage('https://cdn.example.com/a.jpg', {
    resolver: PUBLIC,
    hop: scriptedHop([{ status: 302, location: 'http://169.254.169.254/latest', contentType: '', body: Buffer.alloc(0) }], calls),
  }), 400);
  assert.equal(calls.length, 1);
});

test('upstream errors and non-image types answer 404', async () => {
  await expectStatus(fetchPublicImage('https://cdn.example.com/a.jpg', { resolver: PUBLIC, hop: scriptedHop([{ status: 500, contentType: 'image/jpeg', body: Buffer.alloc(0) }]) }), 404);
  await expectStatus(fetchPublicImage('https://cdn.example.com/a.jpg', { resolver: PUBLIC, hop: scriptedHop([{ status: 200, contentType: 'text/html', body: Buffer.from('<html/>') }]) }), 404);
  await expectStatus(fetchPublicImage('https://cdn.example.com/a.jpg', { resolver: PUBLIC, hop: scriptedHop([{ status: 200, contentType: 'image/jpeg', body: Buffer.alloc(0) }]) }), 404);
});

test('redirects beyond the cap answer 404', async () => {
  const loop: ImageHopResult = { status: 302, location: 'https://cdn.example.com/again', contentType: '', body: Buffer.alloc(0) };
  await expectStatus(fetchPublicImage('https://cdn.example.com/a.jpg', { resolver: PUBLIC, maxRedirects: 2, hop: scriptedHop([loop, loop, loop, loop]) }), 404);
});

test('an oversize body answers 404', async () => {
  await expectStatus(fetchPublicImage('https://cdn.example.com/big.jpg', {
    resolver: PUBLIC,
    maxBytes: 4,
    hop: scriptedHop([{ status: 200, contentType: 'image/png', body: Buffer.alloc(10) }]),
  }), 404);
});

test('a slow upstream answers 504', async () => {
  const slowHop = async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    return okImage;
  };
  await expectStatus(fetchPublicImage('https://cdn.example.com/slow.jpg', { resolver: PUBLIC, timeoutMs: 10, hop: slowHop }), 504);
});
