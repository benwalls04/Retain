# RET-6: Deploy and backups

## Goal

Ben can put the latest `main` into production with a button on GitHub, and the production database is copied to the private `retain-backups` repo every week.

## Behavior

1. The **Deploy** workflow checks out the latest `main`, whichever branch it is started from, then checks types, lint and tests, builds the app, applies migrations to the production D1 database, publishes the Worker and checks the live app, in that order.
2. Deploy stops at the first step that fails. A failing test, type check or build means no migration and no publish.
3. Deploy starts only by hand with **Run workflow**. Two Deploys never run at once.
4. Deploy sets `APP_PASSWORD` on the Worker from the Actions secret, in the same step that publishes the code. An empty secret stops Deploy before anything reaches production.
5. After publishing, Deploy checks at the `workers.dev` address that the app loads, `/api/cards` answers 401 without a cookie, the password signs in, and the resulting cookie is accepted. A failed check turns the run red, though the new version is already live. The address appears in the run's log.
6. The **Backup** workflow runs every Sunday at 09:17 UTC and can also be started by hand. Each successful run adds one file to `retain-backups`, `backups/retain-<UTC date and time>.sql`. Every file is kept.
7. Before saving a backup, the run restores it into a throwaway local database on the runner and checks that the cards, days and settings tables are there. An export or restore that fails turns the run red and saves nothing.
8. Backups keep running when the repo is quiet. GitHub turns off schedules in public repos after 60 days without activity, so each run re-enables its own workflow.
9. `npm run restore -- <file>` replaces the local database with a backup and prints how many cards, days and settings rows it holds. It never touches production. The README has the restore steps.
10. No secret or card data is in the repo or in a workflow log:
    - No step prints the password or a session cookie, including the live check.
    - Wrangler's export command prints a one-hour download link to the whole database, so the run discards that command's output. A failed export or restore still fails the run, with a fixed message that has no link, SQL or card data.
    - No backup is uploaded as a workflow artifact or cache.

## Approach

- `.github/workflows/deploy.yml`: `workflow_dispatch` only, `contents: read`, one concurrency group that never cancels a running Deploy. The password goes to Wrangler as a JSON file in the runner's temp folder through `wrangler deploy --secrets-file`, because Wrangler's `.env` format would change a password containing `$`.
- `.github/workflows/backup.yml`: `schedule` and `workflow_dispatch`, with `contents: read` and `actions: write`. The second is only for re-enabling itself.
- The backup is pushed over SSH with `BACKUP_DEPLOY_KEY`. GitHub's SSH host keys are read from its API over HTTPS, so the server's identity is checked. It works whether or not `retain-backups` has a first commit.
- Each secret is given only to the step that uses it, never to `npm ci`. Outside actions are limited to `actions/checkout` and `actions/setup-node`, pinned to commit hashes.
- `scripts/check-live.mjs <address>` does the live check, retrying for up to two minutes because a new address or version can take a moment, and expecting the page that was just built. `scripts/restore.mjs <file>` does the restore, both for `npm run restore` and in the Backup run. It loads the file with Node's SQLite, because Wrangler's own import alters card text containing `BEGIN TRANSACTION` and refuses very long cards.
- No schema change, no new library or service. No production data is deleted or rewritten: `0001_initial.sql` only creates tables and the single settings row.
- `.claude/docs/ARCHITECTURE.md`: the Deployment and Backups entries gain the live check, the restore test and the self re-enabling.

## Verification

Agents can't reach production or run these workflows, so each criterion is checked here as far as possible, then proven by Ben's first runs.

| Criterion | Checked before pushing | Proven by Ben's first runs |
| --- | --- | --- |
| 1, 2 | Read the order from the workflow file. Run its commands locally against the local database, with `wrangler deploy --dry-run` for publishing. Run them with a failing test and confirm nothing later runs. | The Deploy run's steps |
| 3 | The workflow file has no trigger but `workflow_dispatch` | Pushing this ticket starts no Deploy |
| 4 | Dry run with a password containing `$` and quotes. An empty one stops. | Signing in on the live app |
| 5 | `check-live.mjs` against the local production build: passes with the right password, fails with a wrong one and with no server | The run's live check, and Ben signing in |
| 6 | Run the save step against a local stand-in repo, both empty and with commits | A new file in `retain-backups` |
| 7, 9 | Export the local sample database, restore it, and compare every row. A truncated file and a file with no tables both fail. | The Backup run's restore step |
| 8 | Read from the workflow file | The step passes. That it resets the 60 days can't be tested. |
| 10 | Run the export and restore steps with a stand-in Wrangler that prints a link and card text, succeeding and failing, and search the output. Search the output of `check-live.mjs` for the password and cookie. | Ben's run logs, which are public, so the thread reads them if it can |

There are no new automated tests: this is workflow configuration and two short scripts, checked by running them. The existing suite runs in every Deploy.

The ticket moves to Done after both of Ben's runs pass. Steps for Ben, once this is on `main`:

1. In the Cloudflare dashboard, open **Workers & Pages** and confirm the account has a `workers.dev` subdomain. If not, create one. Without it, publishing fails after the migrations have run.
2. On GitHub, open **Actions > Deploy > Run workflow**. When it is green, open the address in its log and sign in.
3. Open **Actions > Backup > Run workflow**, then check that a file appeared in `retain-backups`.

## Out of scope

A custom domain, deploying on every push, restoring into production, and deleting old backups.
