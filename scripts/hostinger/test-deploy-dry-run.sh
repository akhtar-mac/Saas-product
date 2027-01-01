#!/usr/bin/env bash
# Local proof for the etaxwala.in deploy scripts. No SSH and no real server.
set -euo pipefail
set +x

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$root"
HOSTINGER="$root/scripts/hostinger"
DEPLOY="$HOSTINGER/deploy.sh"
REMOTE="$HOSTINGER/remote-deploy.sh"
GATE="$HOSTINGER/check-db-env-gate.sh"
API_CHANGED="$HOSTINGER/api-changed.sh"
TAG="$HOSTINGER/tag-live-release.sh"

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}
ok() {
  printf 'ok: %s\n' "$*"
}

if grep -RInE 'prisma[[:space:]]+migrate|prisma[[:space:]]+db[[:space:]]+push|[[:space:]]db[[:space:]]+push|^[[:space:]]*mysql[[:space:]]|^[[:space:]]*psql[[:space:]]' \
  "$HOSTINGER"/*.sh "$HOSTINGER"/lib/*.sh; then
  fail "deploy scripts must not apply schema changes"
fi
ok "scripts do not apply schema changes"

tmp=$(mktemp -d)
health_file="$tmp/health.json"
web_file="$tmp/web.html"
port_file="$tmp/port"
server_pid=""
cleanup() {
  if [[ -n "$server_pid" ]]; then
    kill "$server_pid" 2>/dev/null || true
  fi
  rm -rf -- "$tmp"
}
trap cleanup EXIT

cat >"$tmp/mock-server.py" <<'PY'
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            body = open(os.environ["HEALTH_FILE"], "rb").read()
            ctype = "application/json"
        else:
            body = open(os.environ["WEB_FILE"], "rb").read()
            ctype = "text/html; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        return

server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
with open(os.environ["PORT_FILE"], "w", encoding="utf-8") as handle:
    handle.write(str(server.server_address[1]))
server.serve_forever()
PY

HEALTH_FILE=$health_file WEB_FILE=$web_file PORT_FILE=$port_file \
  python3 "$tmp/mock-server.py" &
server_pid=$!
for _ in $(seq 1 50); do
  [[ -s "$port_file" ]] && break
  sleep 0.05
done
[[ -s "$port_file" ]] || fail "mock server did not start"
port=$(cat "$port_file")
printf '%s\n' '{"status":"ok","database":"connected"}' >"$health_file"
printf '%s\n' '<html>old</html>' >"$web_file"

LOCK_SAME='{"name":"etaxwala-api","lockfileVersion":3,"requires":true}'
LOCK_CHANGED='{"name":"etaxwala-api","lockfileVersion":3,"changed":true}'
OLD_SHA=aaaaaaa
NEW_SHA=bbbbbbb
UTC_TS=20261209T105030Z

init_git() {
  local repo=$1
  git init -q -b main "$repo"
  git -C "$repo" config user.email test@example.com
  git -C "$repo" config user.name test
  git -C "$repo" config commit.gpgsign false
}

commit_file() {
  local repo=$1 rel=$2 body=$3 message=$4
  mkdir -p "$repo/$(dirname -- "$rel")"
  printf '%s\n' "$body" >"$repo/$rel"
  git -C "$repo" add -- "$rel"
  git -C "$repo" commit -q -m "$message"
}

expect_gate_fail() {
  local label=$1
  shift
  local status=0
  local err
  err=$( "$@" 2>&1 >/dev/null ) || status=$?
  [[ "$status" -ne 0 ]] || fail "$label exited 0"
  printf '%s\n' "$err" | grep -F -q 'DB/env change needs manual review' || fail "$label missing gate message: $err"
  ok "$label"
}

expect_gate_ok() {
  local label=$1
  shift
  local status=0
  local err
  err=$( "$@" 2>&1 >/dev/null ) || status=$?
  [[ "$status" -eq 0 ]] || fail "$label failed ($status): $err"
  ok "$label"
}

printf '%s\n' 'apps/web/src/App.tsx' | bash "$GATE" --files-from - >/dev/null
ok "gate allows a web file"

while IFS= read -r blocked; do
  [[ -n "$blocked" ]] || continue
  printf '%s\n' "$blocked" | expect_gate_fail "gate blocks $blocked" bash "$GATE" --files-from -
done <<'EOF'
apps/api/prisma/schema.prisma
somewhere/schema.prisma
MIGRATION-FOO.sql
deploy/postiz/.env.example
apps/web/.env.production.example
apps/api/prisma/migrations/20260101/migration.sql
apps/api/prisma/migrations_postgres_archive/README.md
EOF

override_err=$(printf '%s\n' 'apps/api/prisma/schema.prisma' | OVERRIDE_DB_ENV_GATE=1 bash "$GATE" --files-from - 2>&1 >/dev/null) || fail "override should pass"
printf '%s\n' "$override_err" | grep -F -q 'DB/env change needs manual review' || fail "override hid the review message"
printf '%s\n' "$override_err" | grep -F -q 'DB/env gate overridden' || fail "override did not say it was overridden"
ok "gate override still reports the files"

git_repo="$tmp/git-sql"
init_git "$git_repo"
commit_file "$git_repo" app.js 'console.log(1)' init
base=$(git -C "$git_repo" rev-parse HEAD)
commit_file "$git_repo" add.sql 'select 1;' sql
EVENT_NAME=push GITHUB_EVENT_BEFORE="$base" DEPLOY_GIT_ROOT="$git_repo" \
  expect_gate_fail "gate blocks a pushed sql file" bash "$GATE"

safe_repo="$tmp/git-safe"
init_git "$safe_repo"
commit_file "$safe_repo" app.js 'console.log(1)' init
base=$(git -C "$safe_repo" rev-parse HEAD)
commit_file "$safe_repo" app.js 'console.log(2)' app
EVENT_NAME=push GITHUB_EVENT_BEFORE="$base" DEPLOY_GIT_ROOT="$safe_repo" \
  expect_gate_ok "gate allows a pushed js change" bash "$GATE"

rename_repo="$tmp/git-rename"
init_git "$rename_repo"
commit_file "$rename_repo" notes.sql 'select 1;' sql
base=$(git -C "$rename_repo" rev-parse HEAD)
git -C "$rename_repo" mv notes.sql moved.sql
git -C "$rename_repo" commit -q -m rename
EVENT_NAME=push GITHUB_EVENT_BEFORE="$base" DEPLOY_GIT_ROOT="$rename_repo" \
  expect_gate_fail "gate blocks a renamed sql file" bash "$GATE"

unknown_repo="$tmp/git-unknown"
init_git "$unknown_repo"
commit_file "$unknown_repo" app.js 'console.log(1)' init
unknown_err=$(DEPLOY_GIT_ROOT="$unknown_repo" bash "$GATE" 2>&1 >/dev/null) && fail "unknown range should fail"
printf '%s\n' "$unknown_err" | grep -F -q 'cannot determine deploy range' || fail "unknown range message: $unknown_err"
ok "gate fails closed when the range is unknown"

api_status=0
api_out=$(printf '%s\n' 'apps/web/src/App.tsx' 'packages/ui/src/Button.tsx' | bash "$API_CHANGED" --files-from - 2>/dev/null) || api_status=$?
[[ "$api_status" -eq 1 && "$api_out" == *'api_deploy=0'* ]] || fail "web-only diff should skip API: $api_out ($api_status)"
ok "API skip on web-only files"

api_status=0
api_out=$(printf '%s\n' 'apps/api/src/index.ts' | bash "$API_CHANGED" --files-from - 2>/dev/null) || api_status=$?
[[ "$api_status" -eq 0 && "$api_out" == *'api_deploy=1'* ]] || fail "apps/api should deploy API"
ok "API deploy on apps/api"

api_status=0
api_out=$(printf '%s\n' 'packages/types/src/index.ts' | bash "$API_CHANGED" --files-from - 2>/dev/null) || api_status=$?
[[ "$api_status" -eq 0 ]] || fail "packages/types should deploy API"
ok "API deploy on packages/types"

api_status=0
api_out=$(printf '%s\n' 'docs/DEPLOY-PIPELINE.md' | bash "$API_CHANGED" --files-from - 2>/dev/null) || api_status=$?
[[ "$api_status" -eq 1 ]] || fail "docs should skip API"
ok "API skip on docs"

api_status=0
api_out=$(DEPLOY_GIT_ROOT="$unknown_repo" bash "$API_CHANGED" 2>/dev/null) || api_status=$?
[[ "$api_status" -eq 0 && "$api_out" == *'api_deploy=1'* ]] || fail "unknown range should still deploy API"
ok "unknown range deploys API"

key_file="$tmp/key"
known_file="$tmp/known"
printf '%s\n' 'dummy-key' >"$key_file"
printf '%s\n' 'example.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFake' >"$known_file"
ssh_args=$(KEY_FILE="$key_file" KNOWN_HOSTS_FILE="$known_file" HOSTINGER_PORT=65002 bash "$DEPLOY" --print-ssh-args)
printf '%s\n' "$ssh_args" | grep -F -q 'StrictHostKeyChecking=yes' || fail "ssh args missing strict checking"
printf '%s\n' "$ssh_args" | grep -F -q "UserKnownHostsFile=${known_file}" || fail "ssh args missing known_hosts"
printf '%s\n' "$ssh_args" | grep -F -q -- '-p' || fail "ssh args missing port flag"
printf '%s\n' "$ssh_args" | grep -F -q '65002' || fail "ssh args missing port"
if printf '%s\n' "$ssh_args" | grep -E -q 'StrictHostKeyChecking=(no|accept-new)'; then
  fail "ssh args disable strict checking"
fi
ok "ssh args use strict host key checking"

remote_line=$(bash "$DEPLOY" --print-remote-command prepare --sha7 "$NEW_SHA" --utc-ts "$UTC_TS" --skip-api 0)
# shellcheck disable=SC2016
printf '%s\n' "$remote_line" | grep -F -q 'DEPLOY_ROOT=$HOME' || fail "remote command expanded HOME locally: $remote_line"
printf '%s\n' "$remote_line" | grep -F -q "SHA7=${NEW_SHA}" || fail "remote command missing sha"
printf '%s\n' "$remote_line" | grep -F -q 'bash -s -- prepare' || fail "remote command missing prepare"
printf '%s\n' "$remote_line" | grep -F -q 'CANARY_SECRET_VALUE' && fail "remote command contained a secret"
ok "remote command keeps HOME for the server"

secret_key='-----BEGIN OPENSSH PRIVATE KEY-----\nCANARY_SECRET_VALUE\n-----END OPENSSH PRIVATE KEY-----'
secret_out=$(
  HOSTINGER_SSH_KEY="$secret_key" \
    HOSTINGER_KNOWN_HOSTS='example.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFake' \
    HOSTINGER_HOST=example.com \
    HOSTINGER_PORT=22 \
    HOSTINGER_USER=deploy \
    bash "$DEPLOY" --check-local-secrets 2>&1
)
printf '%s\n' "$secret_out" | grep -F -q 'secrets-ok' || fail "secret check failed: $secret_out"
printf '%s\n' "$secret_out" | grep -F -q 'CANARY_SECRET_VALUE' && fail "secret check printed the key"
ok "secret check does not print the key"

missing_status=0
missing_err=$(HOSTINGER_HOST=example.com bash "$DEPLOY" --check-local-secrets 2>&1 >/dev/null) || missing_status=$?
[[ "$missing_status" -ne 0 ]] || fail "missing secrets should fail"
printf '%s\n' "$missing_err" | grep -F -q 'HOSTINGER_SSH_KEY' || fail "missing secret name not reported"
printf '%s\n' "$missing_err" | grep -F -q 'HOSTINGER_KNOWN_HOSTS' || fail "known_hosts secret name not reported"
ok "missing secrets are named and not invented"

(
  # shellcheck source=lib/common.sh
  source "$HOSTINGER/lib/common.sh"
  # shellcheck disable=SC2030
  DEPLOY_ROOT="$tmp/allow"
  mkdir -p "$DEPLOY_ROOT/domains/etaxwala.in/public_html"
  assert_write_allowed "$DEPLOY_ROOT/domains/etaxwala.in/public_html/index.html"
) || fail "etaxwala.in public_html was refused"
if (
  # shellcheck source=lib/common.sh
  source "$HOSTINGER/lib/common.sh"
  # shellcheck disable=SC2030
  DEPLOY_ROOT="$tmp/allow"
  mkdir -p "$DEPLOY_ROOT/domains/etaxwala.com/public_html"
  assert_write_allowed "$DEPLOY_ROOT/domains/etaxwala.com/public_html/nope"
) 2>/dev/null; then
  fail "etaxwala.com path was allowed"
fi
ok "write allowlist keeps other domains out"

make_release() {
  local dest=$1 sha=$2 lock_body=$3
  mkdir -p "$dest/web/assets" "$dest/api-src/dist" "$dest/api-src/prisma"
  cat >"$dest/web/index.html" <<'HTML'
<!doctype html>
<html>
  <head>
    <link rel="stylesheet" href="/assets/app-NEWHASH.css" />
  </head>
  <body>
    new-page
    <script type="module" src="/assets/app-NEWHASH.js"></script>
  </body>
</html>
HTML
  printf '%s\n' 'new-js' >"$dest/web/assets/app-NEWHASH.js"
  printf '%s\n' 'new-css' >"$dest/web/assets/app-NEWHASH.css"
  printf '%s\n' 'BUILD_HTACCESS_DO_NOT_UPLOAD' >"$dest/web/.htaccess"
  printf '%s\n' 'extra' >"$dest/web/extra.txt"
  printf '%s\n' '{"name":"etaxwala-api","version":"2.0.0"}' >"$dest/api-src/package.json"
  printf '%s\n' "$lock_body" >"$dest/api-src/package-lock.json"
  printf '%s\n' 'new-api' >"$dest/api-src/dist/index.js"
  printf '%s\n' 'model User { id Int @id }' >"$dest/api-src/prisma/schema.prisma"
  tar -C "$dest/api-src" -czf "$dest/api-${sha}.tar.gz" package.json package-lock.json dist prisma
}

make_fixture() {
  local home=$1 old=$2 lock_body=$3
  local web="$home/domains/etaxwala.in/public_html"
  local hbuilds="$home/domains/api.etaxwala.in/hbuilds"
  local version="$hbuilds/versions/madhur-$old"
  mkdir -p "$web/assets" "$version/nodejs/dist" "$version/nodejs/prisma" "$version/nodejs/node_modules" "$version/nodejs/tmp"
  mkdir -p "$hbuilds/config"
  mkdir -p "$home/domains/etaxwala.com/public_html"
  mkdir -p "$home/domains/dnyanvedh.com/public_html"
  mkdir -p "$home/domains/api.dnyanvedh.com/public_html"
  printf '%s\n' 'old-page /assets/app-OLDHASH.js' >"$web/index.html"
  printf '%s\n' 'old-js' >"$web/assets/app-OLDHASH.js"
  printf '%s\n' 'SERVER_HTACCESS_KEEP' >"$web/.htaccess"
  printf '%s\n' 'keep' >"$web/keep-me.txt"
  printf '%s\n' 'legacy' >"$web/legacy.js"
  printf '%s\n' 'CANARY_SECRET_VALUE=do-not-log' >"$hbuilds/config/.env"
  chmod 640 "$hbuilds/config/.env"
  printf '%s\n' "$lock_body" >"$version/nodejs/package-lock.json"
  printf '%s\n' '{"name":"etaxwala-api","version":"2.0.0"}' >"$version/nodejs/package.json"
  printf '%s\n' 'old-api' >"$version/nodejs/dist/index.js"
  printf '%s\n' 'model User { id Int @id }' >"$version/nodejs/prisma/schema.prisma"
  printf '%s\n' 'modules' >"$version/nodejs/node_modules/keep"
  printf '%s\n' 'restart' >"$version/nodejs/tmp/restart.txt"
  ln -s ../../../config/.env "$version/nodejs/.env"
  ln -s /srv/persistent/etaxwala-in-uploads-MARKER "$version/uploads-persistent"
  ln -s "versions/madhur-$old" "$hbuilds/current"
  printf '%s\n' 'DO_NOT_TOUCH etaxwala.com' >"$home/domains/etaxwala.com/public_html/marker"
  printf '%s\n' 'DO_NOT_TOUCH dnyanvedh.com' >"$home/domains/dnyanvedh.com/public_html/marker"
  printf '%s\n' 'DO_NOT_TOUCH api.dnyanvedh.com' >"$home/domains/api.dnyanvedh.com/public_html/marker"
}

marker_sum() {
  sha256sum \
    "$1/domains/etaxwala.com/public_html/marker" \
    "$1/domains/dnyanvedh.com/public_html/marker" \
    "$1/domains/api.dnyanvedh.com/public_html/marker"
}

run_deploy() {
  deploy_status=0
  deploy_output=$(bash "$DEPLOY" "$@" 2>&1) || deploy_status=$?
}

assert_no_canary() {
  if printf '%s\n' "$deploy_output" | grep -F -q 'CANARY_SECRET_VALUE'; then
    fail "deploy output printed the env file"
  fi
}

assert_forbidden_unchanged() {
  local home=$1 before=$2
  local after
  after=$(marker_sum "$home")
  [[ "$before" == "$after" ]] || fail "another domain changed: $after"
}

# Assets land before index.html, and the server .htaccess is left alone.
order_home="$tmp/order-home"
order_release="$tmp/order-release"
make_fixture "$order_home" "$OLD_SHA" "$LOCK_SAME"
make_release "$order_release" "$NEW_SHA" "$LOCK_SAME"
order_stage="$order_home/etax-backup-20261118/deploy-artifacts/incoming/$NEW_SHA"
mkdir -p "$order_stage"
tar -C "$order_release" -cf - web | tar -C "$order_stage" -xf -
tar -C "$order_release" -cf - "api-${NEW_SHA}.tar.gz" | tar -C "$order_stage" -xf -
DEPLOY_ROOT="$order_home" STAGING="$order_stage" SHA7="$NEW_SHA" UTC_TS="$UTC_TS" SKIP_API=0 \
  bash "$REMOTE" prepare >/dev/null
DEPLOY_ROOT="$order_home" STAGING="$order_stage" SHA7="$NEW_SHA" UTC_TS="$UTC_TS" SKIP_API=0 \
  bash "$REMOTE" assets >/dev/null
grep -F -q 'OLDHASH' "$order_home/domains/etaxwala.in/public_html/index.html" || fail "index.html changed before the final copy"
[[ -f "$order_home/domains/etaxwala.in/public_html/assets/app-NEWHASH.js" ]] || fail "hashed asset was not uploaded first"
grep -F -q 'SERVER_HTACCESS_KEEP' "$order_home/domains/etaxwala.in/public_html/.htaccess" || fail ".htaccess was replaced"
if grep -F -q 'BUILD_HTACCESS_DO_NOT_UPLOAD' "$order_home/domains/etaxwala.in/public_html/.htaccess"; then
  fail "build .htaccess was uploaded"
fi
grep -F -q 'keep' "$order_home/domains/etaxwala.in/public_html/keep-me.txt" || fail "old file was deleted"
ok "assets upload leaves index.html and .htaccess in place"

success_home="$tmp/success-home"
success_release="$tmp/success-release"
make_fixture "$success_home" "$OLD_SHA" "$LOCK_SAME"
make_release "$success_release" "$NEW_SHA" "$LOCK_SAME"
cp "$success_release/web/index.html" "$web_file"
printf '%s\n' '{"status":"ok","database":"connected"}' >"$health_file"
config_env="$success_home/domains/api.etaxwala.in/hbuilds/config/.env"
config_inode=$(stat -c '%i' "$config_env")
markers_before=$(marker_sum "$success_home")
run_deploy \
  --dry-run \
  --fixture "$success_home" \
  --release-dir "$success_release" \
  --sha7 "$NEW_SHA" \
  --utc-ts "$UTC_TS" \
  --skip-api 0 \
  --transport tar \
  --api-url "http://127.0.0.1:${port}/health" \
  --web-url "http://127.0.0.1:${port}/" \
  --health-timeout 5 \
  --web-timeout 5 \
  --health-interval 0 \
  --health-confirmations 1
[[ "$deploy_status" -eq 0 ]] || fail "success deploy exited $deploy_status: $deploy_output"
printf '%s\n' "$deploy_output" | grep -F -q 'deploy-complete' || fail "success deploy missing completion"
assert_no_canary
printf '%s\n' "$deploy_output" | grep -F -q "previous_current=versions/madhur-${OLD_SHA}" || fail "previous target not recorded"
web_root="$success_home/domains/etaxwala.in/public_html"
grep -F -q '/assets/app-NEWHASH.js' "$web_root/index.html" || fail "new index was not published"
grep -F -q 'SERVER_HTACCESS_KEEP' "$web_root/.htaccess" || fail "success deploy replaced .htaccess"
[[ -f "$web_root/assets/app-OLDHASH.js" && -f "$web_root/legacy.js" && -f "$web_root/keep-me.txt" ]] || fail "old web files were deleted"
[[ -f "$web_root/assets/app-NEWHASH.css" && -f "$web_root/extra.txt" ]] || fail "new web files missing"
hbuilds="$success_home/domains/api.etaxwala.in/hbuilds"
[[ "$(readlink "$hbuilds/current")" == "versions/madhur-${NEW_SHA}" ]] || fail "current was not switched"
new_version="$hbuilds/versions/madhur-${NEW_SHA}"
[[ -f "$new_version/nodejs/tmp/restart.txt" ]] || fail "restart.txt missing"
grep -F -q 'new-api' "$new_version/nodejs/dist/index.js" || fail "new API bundle missing"
grep -F -q 'old-api' "$hbuilds/versions/madhur-${OLD_SHA}/nodejs/dist/index.js" || fail "old API version was modified"
grep -F -q 'modules' "$new_version/nodejs/node_modules/keep" || fail "node_modules were not copied"
[[ -L "$hbuilds/versions/madhur-${OLD_SHA}/nodejs/.env" ]] || fail "old .env symlink was replaced"
[[ ! -L "$new_version/nodejs/.env" && -f "$new_version/nodejs/.env" ]] || fail "new .env is not a regular file"
[[ "$(stat -c '%a' "$new_version/nodejs/.env")" == "600" ]] || fail "new .env is not mode 600"
[[ "$(stat -c '%i' "$config_env")" == "$config_inode" ]] || fail "config/.env was rewritten"
[[ "$(stat -c '%a' "$config_env")" == "640" ]] || fail "config/.env mode changed"
[[ "$(stat -c '%i' "$new_version/nodejs/.env")" != "$config_inode" ]] || fail "new .env is not its own file"
cmp -s "$config_env" "$new_version/nodejs/.env" || fail "new .env content differs"
[[ "$(readlink "$new_version/uploads-persistent")" == "/srv/persistent/etaxwala-in-uploads-MARKER" ]] || fail "uploads symlink target changed"
backup="$success_home/etax-backup-20261118/deploy-artifacts/etaxwala.in-web-pre-${NEW_SHA}-${UTC_TS}"
grep -F -q 'OLDHASH' "$backup/index.html" || fail "backup is missing the old index"
trace_file="$success_home/etax-backup-20261118/deploy-artifacts/incoming/${NEW_SHA}/trace.log"
[[ "$(cat "$trace_file")" == $'prepare\nassets\napi-switch\npublish-index' ]] || fail "success trace: $(cat "$trace_file")"
assert_forbidden_unchanged "$success_home" "$markers_before"
ok "tar deploy switches API, publishes index last, and keeps other domains"

if command -v rsync >/dev/null 2>&1; then
  rsync_home="$tmp/rsync-home"
  rsync_release="$tmp/rsync-release"
  make_fixture "$rsync_home" "$OLD_SHA" "$LOCK_SAME"
  make_release "$rsync_release" "$NEW_SHA" "$LOCK_SAME"
  cp "$rsync_release/web/index.html" "$web_file"
  markers_before=$(marker_sum "$rsync_home")
  run_deploy \
    --dry-run \
    --fixture "$rsync_home" \
    --release-dir "$rsync_release" \
    --sha7 "$NEW_SHA" \
    --utc-ts "$UTC_TS" \
    --skip-api 0 \
    --transport rsync \
    --api-url "http://127.0.0.1:${port}/health" \
    --web-url "http://127.0.0.1:${port}/" \
    --health-timeout 5 \
    --web-timeout 5 \
    --health-interval 0 \
    --health-confirmations 1
  [[ "$deploy_status" -eq 0 ]] || fail "rsync deploy exited $deploy_status: $deploy_output"
  [[ "$(readlink "$rsync_home/domains/api.etaxwala.in/hbuilds/current")" == "versions/madhur-${NEW_SHA}" ]] || fail "rsync deploy did not switch current"
  grep -F -q 'NEWHASH' "$rsync_home/domains/etaxwala.in/public_html/index.html" || fail "rsync deploy missed index.html"
  grep -F -q 'SERVER_HTACCESS_KEEP' "$rsync_home/domains/etaxwala.in/public_html/.htaccess" || fail "rsync deploy replaced .htaccess"
  assert_no_canary
  assert_forbidden_unchanged "$rsync_home" "$markers_before"
  ok "rsync transport deploys the same way"
else
  ok "rsync is not installed; tar transport covered the upload"
fi

api_fail_home="$tmp/api-fail-home"
api_fail_release="$tmp/api-fail-release"
make_fixture "$api_fail_home" "$OLD_SHA" "$LOCK_SAME"
make_release "$api_fail_release" "$NEW_SHA" "$LOCK_SAME"
printf '%s\n' '{"status":"degraded","database":"disconnected"}' >"$health_file"
old_restart="$api_fail_home/domains/api.etaxwala.in/hbuilds/versions/madhur-${OLD_SHA}/nodejs/tmp/restart.txt"
sleep 1
old_restart_stamp=$(stat -c '%y' "$old_restart")
markers_before=$(marker_sum "$api_fail_home")
run_deploy \
  --dry-run \
  --fixture "$api_fail_home" \
  --release-dir "$api_fail_release" \
  --sha7 "$NEW_SHA" \
  --utc-ts "$UTC_TS" \
  --skip-api 0 \
  --transport tar \
  --api-url "http://127.0.0.1:${port}/health" \
  --web-url "http://127.0.0.1:${port}/" \
  --health-timeout 3 \
  --web-timeout 3 \
  --health-interval 1 \
  --health-confirmations 1
[[ "$deploy_status" -eq 10 ]] || fail "API failure should exit 10, got $deploy_status: $deploy_output"
assert_no_canary
hbuilds="$api_fail_home/domains/api.etaxwala.in/hbuilds"
[[ "$(readlink "$hbuilds/current")" == "versions/madhur-${OLD_SHA}" ]] || fail "API rollback did not restore current"
grep -F -q 'OLDHASH' "$api_fail_home/domains/etaxwala.in/public_html/index.html" || fail "API rollback left the new index"
[[ "$(stat -c '%y' "$old_restart")" != "$old_restart_stamp" ]] || fail "rollback did not touch restart.txt"
new_env="$hbuilds/versions/madhur-${NEW_SHA}/nodejs/.env"
[[ ! -L "$new_env" && -f "$new_env" && "$(stat -c '%a' "$new_env")" == "600" ]] || fail "prepared .env was not a mode 600 file"
grep -F -q 'SERVER_HTACCESS_KEEP' "$api_fail_home/domains/etaxwala.in/public_html/.htaccess" || fail "API rollback changed .htaccess"
trace_file="$api_fail_home/etax-backup-20261118/deploy-artifacts/incoming/${NEW_SHA}/trace.log"
[[ "$(cat "$trace_file")" == $'prepare\nassets\napi-switch\nrollback' ]] || fail "API failure trace: $(cat "$trace_file")"
assert_forbidden_unchanged "$api_fail_home" "$markers_before"
ok "API health failure rolls current back and restores index.html"

web_fail_home="$tmp/web-fail-home"
web_fail_release="$tmp/web-fail-release"
make_fixture "$web_fail_home" "$OLD_SHA" "$LOCK_SAME"
make_release "$web_fail_release" "$NEW_SHA" "$LOCK_SAME"
printf '%s\n' '{"status":"ok","database":"connected"}' >"$health_file"
printf '%s\n' '<html>old</html>' >"$web_file"
run_deploy \
  --dry-run \
  --fixture "$web_fail_home" \
  --release-dir "$web_fail_release" \
  --sha7 "$NEW_SHA" \
  --utc-ts "$UTC_TS" \
  --skip-api 0 \
  --transport tar \
  --api-url "http://127.0.0.1:${port}/health" \
  --web-url "http://127.0.0.1:${port}/" \
  --health-timeout 5 \
  --web-timeout 3 \
  --health-interval 0 \
  --health-confirmations 1
[[ "$deploy_status" -eq 20 ]] || fail "web failure should exit 20, got $deploy_status: $deploy_output"
hbuilds="$web_fail_home/domains/api.etaxwala.in/hbuilds"
[[ "$(readlink "$hbuilds/current")" == "versions/madhur-${NEW_SHA}" ]] || fail "web failure rolled back a healthy API"
grep -F -q 'OLDHASH' "$web_fail_home/domains/etaxwala.in/public_html/index.html" || fail "web failure left the new index"
[[ -f "$web_fail_home/domains/etaxwala.in/public_html/assets/app-NEWHASH.js" ]] || fail "web failure deleted the new asset"
ok "web health failure restores index.html only"

skip_home="$tmp/skip-home"
skip_release="$tmp/skip-release"
make_fixture "$skip_home" "$OLD_SHA" "$LOCK_SAME"
make_release "$skip_release" "$NEW_SHA" "$LOCK_SAME"
cp "$skip_release/web/index.html" "$web_file"
restart_stamp=$(stat -c '%y' "$skip_home/domains/api.etaxwala.in/hbuilds/versions/madhur-${OLD_SHA}/nodejs/tmp/restart.txt")
run_deploy \
  --dry-run \
  --fixture "$skip_home" \
  --release-dir "$skip_release" \
  --sha7 "$NEW_SHA" \
  --utc-ts "$UTC_TS" \
  --skip-api 1 \
  --transport tar \
  --api-url "http://127.0.0.1:${port}/health" \
  --web-url "http://127.0.0.1:${port}/" \
  --health-timeout 5 \
  --web-timeout 5 \
  --health-interval 0 \
  --health-confirmations 1
[[ "$deploy_status" -eq 0 ]] || fail "skip-api deploy exited $deploy_status: $deploy_output"
[[ "$(readlink "$skip_home/domains/api.etaxwala.in/hbuilds/current")" == "versions/madhur-${OLD_SHA}" ]] || fail "skip-api switched current"
[[ ! -e "$skip_home/domains/api.etaxwala.in/hbuilds/versions/madhur-${NEW_SHA}" ]] || fail "skip-api created a version"
grep -F -q 'NEWHASH' "$skip_home/domains/etaxwala.in/public_html/index.html" || fail "skip-api did not publish web"
[[ "$(stat -c '%y' "$skip_home/domains/api.etaxwala.in/hbuilds/versions/madhur-${OLD_SHA}/nodejs/tmp/restart.txt")" == "$restart_stamp" ]] || fail "skip-api restarted Passenger"
ok "unchanged API is not restarted"

deps_home="$tmp/deps-home"
deps_release="$tmp/deps-release"
make_fixture "$deps_home" "$OLD_SHA" "$LOCK_SAME"
make_release "$deps_release" "$NEW_SHA" "$LOCK_CHANGED"
DEPLOY_SKIP_NPM=1 run_deploy \
  --dry-run \
  --fixture "$deps_home" \
  --release-dir "$deps_release" \
  --sha7 "$NEW_SHA" \
  --utc-ts "$UTC_TS" \
  --skip-api 0 \
  --transport tar \
  --api-url "http://127.0.0.1:${port}/health" \
  --web-url "http://127.0.0.1:${port}/" \
  --health-timeout 3 \
  --web-timeout 3 \
  --health-interval 0 \
  --health-confirmations 1
[[ "$deploy_status" -ne 0 ]] || fail "a changed lockfile must not switch current when install is disabled"
printf '%s\n' "$deploy_output" | grep -F -q 'API dependencies changed' || fail "missing dependency message: $deploy_output"
[[ "$(readlink "$deps_home/domains/api.etaxwala.in/hbuilds/current")" == "versions/madhur-${OLD_SHA}" ]] || fail "dependency failure switched current"
[[ ! -e "$deps_home/domains/api.etaxwala.in/hbuilds/versions/madhur-${NEW_SHA}" ]] || fail "failed version directory was left behind"
grep -F -q 'OLDHASH' "$deps_home/domains/etaxwala.in/public_html/index.html" || fail "dependency failure published index.html"
assert_no_canary
ok "changed API dependencies do not switch current when install is disabled"

tag_repo="$tmp/tag-repo"
init_git "$tag_repo"
commit_file "$tag_repo" app.js 'console.log(1)' init
tag_name=$(DEPLOY_GIT_ROOT="$tag_repo" bash "$TAG" --no-push --print)
[[ "$tag_name" =~ ^live-etaxwala-in-[0-9]{8}-[0-9]{4}-[0-9a-f]{7}$ ]] || fail "unexpected tag name: $tag_name"
head_sha=$(git -C "$tag_repo" rev-parse HEAD)
tagged=$(git -C "$tag_repo" rev-parse "refs/tags/${tag_name}^{}")
[[ "$tagged" == "$head_sha" ]] || fail "tag does not point at HEAD"
tag_again=$(DEPLOY_GIT_ROOT="$tag_repo" bash "$TAG" --no-push --print)
[[ "$tag_again" =~ ^live-etaxwala-in-[0-9]{8}-[0-9]{4}-[0-9a-f]{7}$ ]] || fail "second tag name: $tag_again"
tagged=$(git -C "$tag_repo" rev-parse "refs/tags/${tag_again}^{}")
[[ "$tagged" == "$head_sha" ]] || fail "second tag does not point at HEAD"
ok "live tag"

printf 'all deploy dry-run checks passed\n'
