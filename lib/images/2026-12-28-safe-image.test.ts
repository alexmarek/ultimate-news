import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPublicImage, hasImageMagicBytes, isAcceptedImageType, ImageFetchError, type ImageHopResult } from './2026-12-28-safe-image';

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

test('accepts image/jpg and image/pjpeg on the header alone', async () => {
  for (const contentType of ['image/jpg', 'image/pjpeg', 'image/pjpeg; charset=binary']) {
    const hopResult: ImageHopResult = { status: 200, contentType, body: Buffer.from([0xff, 0xd8, 0xff]) };
    const body = await fetchPublicImage('https://cdn.example.com/a.jpg', { resolver: PUBLIC, hop: scriptedHop([hopResult]) });
    assert.deepEqual(body, hopResult.body);
  }
});

const MAGIC_BODIES: Array<[string, Buffer]> = [
  ['jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
  ['png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ['webp', Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')])],
  ['gif87a', Buffer.from('GIF87a')],
  ['gif89a', Buffer.from('GIF89a')],
  ['avif', Buffer.concat([Buffer.alloc(4), Buffer.from('ftypavif')])],
  ['avis', Buffer.concat([Buffer.alloc(4), Buffer.from('ftypavis')])],
];

test('accepts octet-stream only when the magic bytes are an image', async () => {
  for (const [name, body] of MAGIC_BODIES) {
    assert.equal(hasImageMagicBytes(body), true, name);
    for (const contentType of ['application/octet-stream', 'binary/octet-stream; charset=binary']) {
      const hopResult: ImageHopResult = { status: 200, contentType, body };
      const fetched = await fetchPublicImage('https://cdn.example.com/img', { resolver: PUBLIC, hop: scriptedHop([hopResult]) });
      assert.deepEqual(fetched, body, `${contentType} ${name}`);
    }
  }
  assert.equal(hasImageMagicBytes(Buffer.from('<html/>')), false);
  assert.equal(hasImageMagicBytes(Buffer.alloc(0)), false);
  assert.equal(isAcceptedImageType('application/octet-stream'), false);
  assert.equal(isAcceptedImageType('application/octet-stream', Buffer.from('<html/>')), false);
  await expectStatus(fetchPublicImage('https://cdn.example.com/img', {
    resolver: PUBLIC,
    hop: scriptedHop([{ status: 200, contentType: 'application/octet-stream', body: Buffer.from('<html/>') }]),
  }), 404);
  await expectStatus(fetchPublicImage('https://cdn.example.com/img', {
    resolver: PUBLIC,
    hop: scriptedHop([{ status: 200, contentType: 'binary/octet-stream', body: Buffer.alloc(0) }]),
  }), 404);
});

test('a slow upstream answers 504', async () => {
  const slowHop = async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    return okImage;
  };
  await expectStatus(fetchPublicImage('https://cdn.example.com/slow.jpg', { resolver: PUBLIC, timeoutMs: 10, hop: slowHop }), 504);
});
