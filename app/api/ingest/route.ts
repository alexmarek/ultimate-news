import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { prisma } from '@/lib/db';
import { runIngest, seedSources } from '@/lib/ingest/pipeline';

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-cron-secret');
  if (!secret || secret !== process.env.INGEST_CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Always sync seed sources (upserts new, deactivates removed)
  await seedSources();
  const sources = await prisma.source.findMany({ where: { isActive: true } });

  const { status, body } = await runIngest(sources);
  if (status === 200) revalidateTag('home-feed');
  return NextResponse.json(body, { status });
}
