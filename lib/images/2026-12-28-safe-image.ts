// lib/images/2026-12-28-safe-image.ts
// Fetching an image from an arbitrary URL for /api/img must not become an
// SSRF oracle: every hop is re-resolved through resolvePublicUrl (which
// blocks private/reserved addresses), the connection is pinned to the
// resolved address, redirects are followed manually, and the body is
// capped. Modelled on lib/fact-check/2026-11-09-safe-fetch.ts, but for
// image bytes instead of HTML — fetchPublicHtml rejects non-HTML types.

import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { LookupFunction } from 'node:net';
import { resolvePublicUrl } from '@/lib/fact-check/2026-11-09-safe-url';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_REDIRECTS = 4;
export const IMAGE_TIMEOUT_MS = 10_000;

export class ImageFetchError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ImageFetchError';
  }
}

type Address = { address: string; family: number };
type Resolver = (hostname: string) => Promise<Address[]>;

export interface ImageHopResult {
  status: number;
  location?: string;
  contentType: string;
  body: Buffer;
}

export interface FetchPublicImageOptions {
  resolver?: Resolver;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Test seam: replace the pinned socket request. */
  hop?: (url: URL, address: Address, maxBytes: number, signal: AbortSignal) => Promise<ImageHopResult>;
}

const ALLOWED_IMAGE_TYPES = /^image\/(?:jpeg|png|webp|gif|avif)(?:;|$)/i;

async function defaultHop(url: URL, address: Address, maxBytes: number, signal: AbortSignal): Promise<ImageHopResult> {
  const lookup: LookupFunction = (_hostname, _options, callback) => callback(null, address.address, address.family as 4 | 6);
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise<ImageHopResult>((resolve, reject) => {
    const req = request(url, {
      method: 'GET',
      lookup,
      family: address.family,
      signal,
      headers: { Accept: 'image/*', 'Accept-Encoding': 'identity', 'User-Agent': 'UltimateNews/1.0' },
    }, (res) => {
      const status = res.statusCode ?? 0;
      const location = res.headers.location;
      const contentType = res.headers['content-type'] ?? '';
      if (status >= 300 && status < 400) { res.resume(); resolve({ status, location, contentType, body: Buffer.alloc(0) }); return; }
      if (status < 200 || status >= 300 || !ALLOWED_IMAGE_TYPES.test(contentType)) {
        res.destroy();
        reject(new ImageFetchError(404, 'Image not found'));
        return;
      }
      if (Number(res.headers['content-length'] ?? 0) > maxBytes) { res.destroy(); reject(new ImageFetchError(404, 'Image too large')); return; }
      const parts: Buffer[] = [];
      let length = 0;
      res.on('data', (chunk: Buffer) => {
        length += chunk.length;
        if (length > maxBytes) { res.destroy(); reject(new ImageFetchError(404, 'Image too large')); return; }
        parts.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () => resolve({ status, location, contentType, body: Buffer.concat(parts) }));
    });
    req.on('error', reject);
    req.end();
  });
}

/**
 * Fetch an image from a public URL only. Throws ImageFetchError with the
 * HTTP status the route should answer: 400 for unsafe/unresolvable URLs,
 * 404 for upstream errors, unsupported types, oversize or empty bodies,
 * and 504 on timeout.
 */
export async function fetchPublicImage(input: string, opts: FetchPublicImageOptions = {}): Promise<Buffer> {
  const timeoutMs = opts.timeoutMs ?? IMAGE_TIMEOUT_MS;
  const maxBytes = opts.maxBytes ?? MAX_IMAGE_BYTES;
  const maxRedirects = opts.maxRedirects ?? MAX_IMAGE_REDIRECTS;
  const hop = opts.hop ?? defaultHop;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let next = input;
    for (let redirects = 0; redirects <= maxRedirects; redirects++) {
      if (controller.signal.aborted) throw new ImageFetchError(504, 'Image fetch timed out');
      let resolved;
      try {
        resolved = await Promise.race([
          resolvePublicUrl(next, opts.resolver),
          new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(new ImageFetchError(504, 'Image fetch timed out')), { once: true })),
        ]);
      } catch (error) {
        if (error instanceof ImageFetchError) throw error;
        throw new ImageFetchError(400, 'Unsafe or unresolvable image URL');
      }
      let result: ImageHopResult;
      try {
        result = await Promise.race([
          hop(resolved.url, resolved.addresses[0], maxBytes, controller.signal),
          new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(new ImageFetchError(504, 'Image fetch timed out')), { once: true })),
        ]);
      } catch (error) {
        if (controller.signal.aborted) throw new ImageFetchError(504, 'Image fetch timed out');
        if (error instanceof ImageFetchError) throw error;
        throw new ImageFetchError(404, 'Image not found');
      }
      if (result.status >= 300 && result.status < 400) {
        if (!result.location || redirects === maxRedirects) throw new ImageFetchError(404, 'Too many or invalid redirects');
        next = new URL(result.location, resolved.url).href;
        continue;
      }
      if (result.status < 200 || result.status >= 300) throw new ImageFetchError(404, 'Image not found');
      if (!ALLOWED_IMAGE_TYPES.test(result.contentType)) throw new ImageFetchError(404, 'Unsupported image type');
      if (result.body.byteLength === 0) throw new ImageFetchError(404, 'Empty image');
      if (result.body.byteLength > maxBytes) throw new ImageFetchError(404, 'Image too large');
      return result.body;
    }
    throw new ImageFetchError(404, 'Too many redirects');
  } finally {
    clearTimeout(timer);
  }
}
