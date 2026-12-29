import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { fetchPublicImage, ImageFetchError } from '@/lib/images/2026-12-28-safe-image';

const ONE_WEEK = 60 * 60 * 24 * 7;
/** Rendered widths the site actually uses (CSS px ×2 for retina). */
const ALLOWED_WIDTHS = [84, 120, 200, 320, 480, 640, 800];

/** Round a requested width up to the smallest allowed size; default 800. */
function pickWidth(raw: string | null): number {
  const requested = raw ? Number(raw) : NaN;
  if (!Number.isFinite(requested) || requested <= 0) return 800;
  return ALLOWED_WIDTHS.find((width) => width >= requested) ?? 800;
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get('url');
  if (!url) return NextResponse.json({ error: 'Missing url' }, { status: 400 });

  let buffer: Buffer;
  try {
    buffer = await fetchPublicImage(url);
  } catch (error) {
    if (error instanceof ImageFetchError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Failed to fetch image' }, { status: 500 });
  }

  try {
    const webpBuffer = await sharp(buffer)
      .resize({ width: pickWidth(req.nextUrl.searchParams.get('w')), withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return new NextResponse(new Uint8Array(webpBuffer), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': `public, max-age=${ONE_WEEK}, s-maxage=${ONE_WEEK}, immutable`,
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to encode image' }, { status: 500 });
  }
}
