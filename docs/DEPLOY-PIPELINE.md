# Deploy pipeline for etaxwala.in

`.github/workflows/deploy-etaxwala-in.yml` builds the CRM and deploys it to Hostinger
shared hosting on every push to `hostinger`. The same workflow can be started by hand from the
Actions tab.

The web SPA is published to `etaxwala.in`. The Node API is published to `api.etaxwala.in`.
The account also hosts other domains. This pipeline only writes under
`~/domains/etaxwala.in/public_html`, `~/domains/api.etaxwala.in/hbuilds`, and
`~/etax-backup-20261118/deploy-artifacts`.

## Secrets

Create these repository secrets before the first deploy. The workflow never prints their
values.

| Secret                  | What to store                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `HOSTINGER_SSH_KEY`     | Private key for the shared Hostinger SSH user. A normal multiline key, or one line with literal `\n`.    |
| `HOSTINGER_HOST`        | SSH host name.                                                                                           |
| `HOSTINGER_PORT`        | SSH port.                                                                                                |
| `HOSTINGER_USER`        | SSH user.                                                                                                |
| `HOSTINGER_KNOWN_HOSTS` | `known_hosts` lines for that host and port. The job uses `StrictHostKeyChecking=yes` and this file only. |

The live tag is pushed with the workflow's built-in `contents: write` permission on the tag
job. There is no separate token secret.

## What a run does

1. `shellcheck` on `scripts/hostinger`, then `bash scripts/hostinger/test-deploy-dry-run.sh`.
   The dry-run uses a fake home directory and does not open SSH.
2. Database and env gate (below). A failure stops the job before install and before SSH.
3. Install with pnpm `11.22.0` (the `packageManager` field) and Node 22, then
   `pnpm --filter @etaxwala/web test` and `pnpm --filter @etaxwala/api test`.
4. `node scripts/hostinger/build-release.mjs --api-url https://api.etaxwala.in --site-url https://etaxwala.in`.
   The checkout is the full history so the script's `git rev-parse` labels this commit.
   Output is `release/web/`, `release/api/`, and `api-<sha>.tar.gz`.
5. Upload the release and deploy, then poll health.
6. On success, push tag `live-etaxwala-in-<YYYYMMDD-HHMM>-<sha7>` (UTC, first 7 hex digits of
   the commit).

`concurrency` group `deploy-etaxwala-in` waits instead of cancelling, so two deploys never
overlap. A run does not start on pull requests.

## Gates

**Database and env.** The push range is `github.event.before`..`github.sha`. A manual run
diffs the latest `live-etaxwala-in-*` tag to the selected commit. If that diff touches
anything under `prisma/`, any `schema.prisma`, any `*.sql`, any migrations folder, or an env
example file, the job prints `DB/env change needs manual review` and stops. It does not
connect to Hostinger. If the range cannot be resolved, the job also stops. This workflow
never runs Prisma migrate, a database push, or SQL.

The manual input `override_db_env_gate` skips that file check after a person has reviewed the
diff. Tests still run. The override does not apply schema changes.

**Tests.** Web or API test failures fail the job before SSH.

**API skip.** The API is left on the current version when the range does not change
`apps/api/`, `packages/types/` (the workspace package the release bundle is built to include),
`pnpm-lock.yaml`, `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, or
`scripts/hostinger/build-release.mjs`. The web build is still published. If the range is
unknown, the API is deployed.

## How the servers are updated

**Web.** `cp -a` copies `~/domains/etaxwala.in/public_html` to
`~/etax-backup-20261118/deploy-artifacts/etaxwala.in-web-pre-<sha7>-<YYYYMMDDTHHMMSSZ>`.
Hashed files are copied next. `index.html` is copied last. `.htaccess` on the server is not
replaced or removed. Existing files are not deleted. The `.htaccess` produced by the release
build stays in the artifact and is not uploaded.

**API.** `~/domains/api.etaxwala.in/hbuilds/current` must already point at
`versions/madhur-<sha>`. The job copies that directory to `versions/madhur-<newsha7>`,
overlays the API tarball onto `nodejs/`, and runs `npm ci --omit=dev` only when
`package-lock.json` changed. `nodejs/.env` is a real mode `600` copy of `hbuilds/config/.env`.
It must not be a symlink: dotenvx loads no variables from a symlink and the API then returns 503. `uploads-persistent` is recreated with the target `readlink` shows on the live version;
the path is not hardcoded. `current` is switched with `ln -sfn` onto a temporary name and
`mv -Tf`. Then the job runs `touch current/nodejs/tmp/restart.txt`. The previous symlink
target is printed as `previous_current=`.

## Checks and automatic rollback

`https://api.etaxwala.in/health` is polled for about 90 seconds. Success is HTTP 200 and JSON
`"database": "connected"` twice in a row, so Passenger has time to restart. If that does not
happen, the job points `current` back at `previous_current`, touches `restart.txt`, restores
`index.html` from the backup, and fails.

`https://etaxwala.in/` must return HTTP 200 and include the asset paths from the built
`index.html`. If it does not, `index.html` is restored from the backup and the job fails. A
new API that already passed its health check stays current; use the manual API rollback below
if that combination is wrong.

## Roll back by hand

Web, using the backup directory from the job log:

```bash
cp -a ~/etax-backup-20261118/deploy-artifacts/etaxwala.in-web-pre-<sha7>-<UTCts>/. \
  ~/domains/etaxwala.in/public_html/
```

API, using the `previous_current` value from the job log:

```bash
cd ~/domains/api.etaxwala.in/hbuilds
ln -sfn versions/madhur-<previous> current.next
mv -Tf current.next current
mkdir -p current/nodejs/tmp
touch current/nodejs/tmp/restart.txt
```

Backups are not deleted by the workflow.

## Run it by hand

GitHub → Actions → **Deploy etaxwala.in** → **Run workflow**.

- **ref** — branch, tag, or full SHA to deploy. Leave it empty to deploy the branch selected
  in the Actions form.
- **override_db_env_gate** — leave this off unless someone has reviewed a schema, SQL,
  migration, or env-example diff and the files are already applied on the server. Tests still
  run. The workflow still does not run SQL.

## Check the scripts locally

```bash
shellcheck scripts/hostinger/*.sh scripts/hostinger/lib/*.sh
bash scripts/hostinger/test-deploy-dry-run.sh
```
