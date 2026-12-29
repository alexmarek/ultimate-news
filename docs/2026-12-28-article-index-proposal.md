# Article index proposal — proposed, not run

Date: 2026-12-28. **Status: proposal only. Nothing here has been executed.**

## The query

The home feed (`lib/2026-12-28-home-data.ts`) runs, once per feed day
and then from `unstable_cache`:

```sql
SELECT ... FROM "Article"
WHERE "isInDailyFeed" = true
  AND "sourceId" IN (<configured source ids>)
  AND ("publishedAt" >= <now - 14 days>
       OR ("primaryArea" IN ('Travel') AND "publishedAt" >= <now - 183 days>))
  AND "publishedAt" >= <feed day - 7 days>
ORDER BY "publishedAt" DESC
```

Plus a `distinct primaryArea` query and a `latest fetchedAt` query on the
same filter. The search view adds `ILIKE` on title/summary/excerpt.

## Candidate indexes

1. Partial index for the feed's main access path (most rows in the table
   are not in the daily feed):

   ```sql
   CREATE INDEX CONCURRENTLY "Article_isInDailyFeed_publishedAt_idx"
     ON "Article" ("publishedAt" DESC)
     WHERE "isInDailyFeed" = true;
   ```

   `CONCURRENTLY` so a live table is not locked; run outside a
   transaction. The `sourceId IN (...)` and age `OR` terms may still
   need filtering on top — check the plan before deciding whether a
   composite `("sourceId", "publishedAt" DESC)` partial index is better.

2. Existence check only: PostgreSQL does not auto-index foreign keys.
   Confirm whether an index on `Article(sourceId)` already exists:

   ```sql
   SELECT indexname, indexdef FROM pg_indexes
   WHERE tablename = 'Article' AND indexdef ILIKE '%sourceid%';
   ```

   If none exists and ingest/debug queries filter by source, adding one
   is a separate decision.

## How to evaluate (confirmed non-production database only)

1. Point `DATABASE_URL` / `DATABASE_URL_UNPOOLED` at a confirmed
   non-production (Neon development) target — never the production URL
   in the local env files.
2. Run the query above as `EXPLAIN (ANALYZE, BUFFERS) <query>` and note
   whether it is a sequential scan and how many rows are filtered out.
3. Create the candidate index on the dev branch, re-run `EXPLAIN
   (ANALYZE, BUFFERS)`, and compare cost/rows/buffers. Drop it again
   with `DROP INDEX CONCURRENTLY` if it does not help.
4. Only with measured evidence, propose applying it to production as a
   separate, approved change.

## Notes

- No `prisma db push`, migration, seed or ingest was run for this
  proposal. The Prisma schema is unchanged by this PR.
- The 1-hour `unstable_cache` plus ingest revalidation means the query
  runs rarely in production; an index helps cold cache misses, not
  every page view.
