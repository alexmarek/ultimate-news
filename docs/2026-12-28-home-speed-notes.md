# Home-page speed — PR 1 notes

Date: 2026-12-28. Branch: `agent/2026-12-28-home-speed`.

## Baseline (measured before changes)

Read-only GETs against the live site (`https://ultimate-news.vercel.app/`),
five samples, 2026-12-28:

| Sample | TTFB | Total | HTML size |
| --- | --- | --- | --- |
| 1 (cold) | 2.286s | 2.435s | 79,069 B |
| 2 | 0.528s | 0.576s | 79,069 B |
| 3 | 0.491s | 0.544s | 79,069 B |
| 4 | 0.471s | 0.523s | 79,069 B |
| 5 | 0.327s | 0.370s | 79,069 B |

Warm TTFB was already around the 0.5s goal, but the first byte waited on
three database queries and the full 7-day feed fetch. Query-level timing
and `EXPLAIN` were **not** measured: no non-production `DATABASE_URL` was
confirmed in this session, and the local env files point at production.

## What changed

- **Streaming.** `app/page.tsx` is now a shell that awaits only
  `searchParams` and the read cookie. The header (`HomeHeader`) and the
  feed body (`HomeFeedBody`) stream behind separate Suspense boundaries
  with reserved-height fallbacks (`HomeFeedFallback`, `SearchFallback`),
  so the header renders before any database work and nothing below it
  moves when the body resolves. Search/forYou keep uncached queries
  (`SearchResultsView`).
- **Narrowed, cached feed.** One `findMany` selects only the columns the
  UI renders (`HomeStory`): no `content`, `embedding`, `areas`, `topics`,
  `entities`, `author`, `canonicalUrl` etc. The payload is wrapped in
  `unstable_cache` per feed day (`lib/2026-12-28-home-data.ts`), returned
  as a JSON-safe DTO with ISO dates revived on read. Hide-read, category
  and day filtering happen in JS. Successful ingest revalidates the
  `home-feed` tag (`app/api/cron`, `app/api/ingest`). Markets and the
  per-user ETF access check stay uncached.
- **Images.** `/api/img` re-resolves every hop through the fact checker's
  `resolvePublicUrl`, pins the connection to the resolved address,
  follows redirects manually, caps the body at 8 MB / 10s, and only
  accepts JPEG/PNG/WebP/GIF/AVIF. A `w` parameter picks the smallest
  allowed resize (84–800): rows 200, lead card 480, brief/article leads
  800. `sharp` is now a direct dependency. `next/image` is globally
  `unoptimized`, so this parameter is what controls image bytes.
- **Fonts.** The three variable TTFs (~1.1 MB) are subset to latin +
  latin-ext as woff2 with variable axes preserved: 192 KB + 215 KB +
  40 KB. `scripts/2026-12-28-verify-fonts.mjs` gates glyph coverage.
  The TTFs stay in the repo as the regeneration source.

## Verification

- `scripts/check.sh` and `scripts/check.sh --build` pass with dummy
  database URLs (265 tests).
- `node scripts/2026-12-28-verify-fonts.mjs` passes; the build emits
  exactly the three subsetted woff2 files.
- **Unverified until a Vercel preview exists:** CLS 0.00 on the default
  home view (Lighthouse), post-change TTFB cold/warm, and that the
  reserved fallback heights cover real content on dense days.
- **Deferred:** query timing and the index proposal in
  `docs/2026-12-28-article-index-proposal.md` — needs a confirmed
  non-production database. Vercel function region vs. Neon region was
  not checked (a region change is a production config change).
