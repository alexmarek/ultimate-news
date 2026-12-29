# Brief and source balance — PR 2 notes

Date: 2026-12-28. Branch: `agent/2026-12-28-brief-balance`.

## What changed

- **Classification.** Enrichment now also returns `topicType`
  (politics, conflict, economy, technology, science, environment,
  culture, sport, other — independent of the site section) and `tone`
  (negative, neutral, constructive). Importance is rated by real impact,
  good or bad alike: the old "Science, curiosity … at most 3" cap is
  gone. Both are stored as nullable `String?` on `Article`
  (`prisma/migrations/20261228_add_topic_type_tone`), parsed through
  whitelists in `lib/topicTone.ts`. Rows ingested before this — and
  fallback summaries — have null and are treated as unknown by the
  brief (never counted toward the cap, never counted as constructive).
- **Brief.** `lib/brief.ts`: Science and Positive News are eligible;
  only Travel stays out. At most two of five are politics/conflict by
  topic type regardless of section, but importance-5 major events
  bypass the cap and are never displaced. A full brief without a
  constructive story swaps in the best one, displacing the weakest
  non-major pick. Ranking: importance, then newest, then `id`.
- **Sources.** New: The Conversation (Europe and Africa, limit 2 each),
  Christian Science Monitor (2), Reasons to be Cheerful (2, Positive
  News). Reduced: FAZ 3→2, EUobserver 2→1, Politico Europe 2→1. No
  BBC. Daily-feed quotas: World News 14→17, Positive News 4→6.
- **The Conversation's missing fixed category.** `SourceDef` gained an
  optional `categories` list. For those sources the prompt hands the
  model the allowed sections and `primaryAreaFor` files the article
  under the highest-confidence enriched area among them, falling back
  to `category` (World News); quotas still key off `category`. The
  dry-run report now shows `topicType`/`tone`.

## Verification

- `scripts/check.sh` passes with dummy database URLs (273 tests),
  including new brief, topic/tone, and source tests.
- `npx tsx scripts/2026-12-28-brief-diff.ts` (offline, synthetic
  fixtures) shows: politics-heavy day drops from 4 politics/conflict
  of 5 to 2 non-major + the major event, with a constructive story
  guaranteed; quiet day fills from 3 to 5 stories.
- New source feeds were verified live before this branch (read-only
  GETs, 2026-12-28): The Conversation Europe/Africa Atom feeds,
  `https://rss.csmonitor.com/feeds/all`, and
  `https://reasonstobecheerful.world/feed/` all return 200 with the
  expected content type.

## Owner steps — [Unverified] until done

1. Apply the migration to a confirmed non-production database first
   (`prisma migrate dev` on the Neon development branch), then deploy
   it to production only as a separate approved step. Ingest writing
   `topicType`/`tone` requires the columns to exist.
2. Dry-run the new sources against the development deployment:
   `GET /api/cron?dryRun&source=conversation-europe,conversation-africa,csmonitor,reasonstobecheerful&enrich`
   with the `CRON_SECRET` header. Check `kept`, `publishable`, and the
   `topicType`/`tone` values; expect occasional `null` only from the
   fallback engine.
3. After the first production ingest with the new classification,
   compare the brief for the same days before/after (the offline
   script's synthetic result is not a substitute for real data).
4. PR 1 note: when PR 1's `lib/2026-12-28-home-story.ts` / home-data
   select lands, add `topicType` and `tone` to its select so the
   cached home feed carries them (optional fields keep the brief
   dormant-safe until then).
