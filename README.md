# Retain

A personal flashcard app. See `.claude/docs/VISION.md` and `.claude/docs/ARCHITECTURE.md`.

To run it locally, with Node 22.22 or later:

```bash
npm ci
npm run setup
npm run dev
```

Then open http://localhost:5173 and sign in with `retain-local-test`. `npm run setup` replaces the local database with sample cards. That password only works locally.

## Deploy

On GitHub, open **Actions > Deploy > Run workflow**. It tests the latest `main`, applies migrations to the production database, publishes the app and checks that it works. The app's address is in the run's log.

## Backups

The **Backup** workflow saves the production database to the private `retain-backups` repo every Sunday. To make one now, open **Actions > Backup > Run workflow**.

To look inside a backup, restore it into your local database. This replaces the local database and never touches production.

1. Download a file from `backups/` in `retain-backups`. Keep it outside this repo, which is public.
2. Stop the app if it is running.
3. Run `npm ci`, then `npm run restore -- <path to the file>`. It prints how many cards it restored.
4. If the backup is older than the latest migration, run `npx wrangler d1 migrations apply retain --local`.
5. Run `npm run dev` and sign in with `retain-local-test`, or whatever `.dev.vars` holds. If that file is missing, create it with the line `APP_PASSWORD=retain-local-test`.

`npm run setup` brings the sample cards back.
