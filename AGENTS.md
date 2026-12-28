# ultimate-news — agent instructions
<!-- Generated from dev-kit template version 2026-12-26. -->

## Working agreement

The standing working agreement comes from claude-kit and applies here in full: once Alex has decided what to
build, carry it out on a working branch up to a pull request without asking at each step. He approves every
code merge. This file only adds what is specific to this project, and its rules are stricter where they differ.

If the claude-kit agreement is not in your instructions, say so before you start, and ask before `git push`,
installing dependencies, deleting files, or working outside this folder.

## Safety: data and commands

- **The local `.env` and `.env.local` point at the PRODUCTION database** (confirmed by Alex, 2026-11-08). Alex created a separate Neon `development` branch. Run the app and database tests against a confirmed non-production target. Run database-independent checks with dummy values:
  `DATABASE_URL="postgresql://none:none@127.0.0.1:1/none" DATABASE_URL_UNPOOLED="postgresql://none:none@127.0.0.1:1/none" bash scripts/check.sh`
- **Never run any of these without Alex's explicit approval AND a confirmed non-production `DATABASE_URL`:**
  `prisma db push`, `prisma migrate dev|deploy|reset`, `prisma db execute`, seed scripts, any script that calls `deleteMany`, `TRUNCATE` or `DROP`, and the wipe/reset scripts listed under "Project facts".
- Ask which database a command would touch before running it. Do not guess from the variable name.
- Schema changes and destructive test operations may run on a confirmed disposable or development database when needed for the task. Review their effects first and preserve existing development data unless Alex authorizes its removal.
- Do not read, print, copy or commit `.env*` files (the exception is `.env.example`). If a value is needed, ask Alex.
- Keep real user data and personal or health data out of prompts, logs, commit messages, handoff files and screenshots. Use synthetic data for tests and examples.
- Do not start the app (`npm run dev`, `npm start`) unless `DATABASE_URL` is confirmed to be a non-production database.
- Do not add third-party network calls, analytics or new data processors without approval.

## Quality gate

- Run `scripts/check.sh` before every commit and report the result. Fix failures or explain them.
- Label anything you could not verify as unverified. Do not describe untested behaviour as working.
- Add or update a test for any bug you fix, where the project has a test setup.

## Git and reporting

- Work on a branch and open a pull request. Never push to `main`.
- Commit subject: concise, imperative. Body: the problem, the resulting behaviour, and how it was validated.
- Use `YYYY-MM-DD-descriptive-name` for new reports and supporting documents. Keep conventional names (`AGENTS.md`, `README.md`, config files) as they are.
- At the end of a stage, list files created or modified with their locations, and say what was verified and what was not.
- At the end of a session, update `docs/HANDOFF.md`.

## Project facts

<!-- Observed 2026-11-08; re-verified 2026-12-28 (test count, CI, build script, prisma/dev.db). Items marked TO CONFIRM were not verified. -->

- **What:** Alex's impartial news aggregator web app (ultimate-news.vercel.app). The GitHub repo is **public**: never commit secrets, personal data or private notes.
- **Stack:** Next.js with TypeScript, Prisma. `prisma/schema.prisma` uses the `postgresql` provider via `DATABASE_URL`; a comment mentions SQLite for local development. Deployed on Vercel (`vercel.json`).
- **Commands:** `npm run dev`, `npm run lint`, `npm test` (tsx test runner over `lib/**/*.test.ts`), `npm run build`.
- **Dangerous commands (approval and a confirmed non-production DB required):**
  - `npm run build` runs `prisma generate && next build` and no longer changes the database (verified in `package.json` 2026-12-28; it previously ran `prisma db push`).
  - `npm run db:push`, `npm run db:migrate`, `npm run seed` (`prisma/seed.ts` calls `deleteMany` on clusters and articles).
  - `scripts/wipe-articles.ts` deletes reads, saves, clusters and articles.
  - `scripts/reclassify-articles.ts`, `reembed-articles.ts`, `embed-missing-articles.ts`, `sync-sources.ts`, `manual-ingest.ts`, `cluster-articles.ts`: effects NOT reviewed. TO CONFIRM before running.
  - `npm run ingest:local` calls the ingest API with `INGEST_CRON_SECRET`.
- **Database:** `.env` and `.env.local` point at the **production** database (Neon, per the README; confirmed by Alex 2026-11-08). Alex created a separate Neon `development` branch, and `.env.development.local` is configured for local development (see `docs/HANDOFF.md`, 2026-11-14). The README describes a local Docker Postgres for development; use that or another confirmed non-production database once set up. Prisma also reads `DATABASE_URL_UNPOOLED` (`directUrl`), so override both variables.
- **Local database file:** No `prisma/dev.db` is currently present (checked 2026-12-28); `*.db` stays gitignored.
- **Env:** `.env`, `.env.local` are gitignored; only `.env.example` is tracked. Do not read the others.
- **Tests / CI:** 60 tracked `*.test.ts` files under `lib/` (tsx test runner); CI: `.github/workflows/check.yml` runs `scripts/check.sh` on branch pushes and pull requests with dummy `DATABASE_URL`/`DATABASE_URL_UNPOOLED`, read-only permissions, Node 24, `npm ci`, actions pinned to commit SHAs; it never deploys.
