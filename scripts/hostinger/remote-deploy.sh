#!/usr/bin/env bash
# Runs on the Hostinger account (or against a fake home in dry-run).
# Subcommands: prepare | assets | api-switch | publish-index | rollback | restore-index
#
# Web: backup public_html, copy hashed files, publish index.html last.
# Never deletes existing files and never replaces .htaccess.
# API: copy the live version, overlay the release tarball, install a real
# mode-600 .env (not a symlink), recreate uploads-persistent from readlink,
# then atomically move the current symlink and touch restart.txt.
# This script does not apply schema changes or run SQL.
set -euo pipefail
set +x

if ! declare -F assert_write_allowed >/dev/null 2>&1; then
  script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
  # shellcheck source=lib/common.sh
  source "$script_dir/lib/common.sh"
fi

cmd=${1:-}
case "$cmd" in
  prepare | assets | api-switch | publish-index | rollback | restore-index) ;;
  *)
    die "usage: remote-deploy.sh prepare|assets|api-switch|publish-index|rollback|restore-index"
    ;;
esac

[[ -n "${DEPLOY_ROOT:-}" ]] || die "DEPLOY_ROOT is required"
DEPLOY_ROOT=${DEPLOY_ROOT%/}
[[ -n "${STAGING:-}" ]] || die "STAGING is required"
STAGING=${STAGING%/}
validate_sha7 "${SHA7:-}"
validate_utc_ts "${UTC_TS:-}"
validate_skip_flag "${SKIP_API:-}"
skip_api_arg=$SKIP_API

WEB_ROOT="$DEPLOY_ROOT/domains/etaxwala.in/public_html"
HBUILDS="$DEPLOY_ROOT/domains/api.etaxwala.in/hbuilds"
BACKUP_ROOT="$DEPLOY_ROOT/etax-backup-20261118/deploy-artifacts"
STATE_FILE="$STAGING/deploy-state.env"
new_dir=""
api_switched=0

case "$STAGING" in
  "$DEPLOY_ROOT"/etax-backup-20261118/deploy-artifacts/incoming/"$SHA7") ;;
  *) die "unexpected staging path" ;;
esac

log() {
  printf '%s\n' "$*" >&2
}

trace() {
  printf '%s\n' "$1" >>"$STAGING/trace.log"
}

on_exit() {
  local status=$1 now
  [[ "$status" -eq 0 ]] && return 0
  [[ "${api_switched:-0}" == "1" ]] && return 0
  [[ -n "${new_dir:-}" ]] || return 0
  case "$new_dir" in
    "$HBUILDS"/versions/madhur-"$SHA7") ;;
    *) return 0 ;;
  esac
  if [[ -L "$HBUILDS/current" ]]; then
    now=$(readlink -- "$HBUILDS/current" || true)
    if [[ "$now" == "versions/madhur-$SHA7" || "$now" == "$new_dir" ]]; then
      return 0
    fi
  fi
  rm -rf -- "$new_dir"
}

if [[ "$cmd" == "prepare" ]]; then
  trap 'on_exit $?' EXIT
fi

previous_current=""
backup_dir=""
api_prepared=0
index_published=0
skip_api=0
htaccess_mark=""

write_state() {
  local tmp="$STATE_FILE.tmp.$$"
  {
    printf 'previous_current=%s\n' "$previous_current"
    printf 'backup_dir=%s\n' "$backup_dir"
    printf 'api_prepared=%s\n' "$api_prepared"
    printf 'api_switched=%s\n' "$api_switched"
    printf 'index_published=%s\n' "$index_published"
    printf 'skip_api=%s\n' "$skip_api"
    printf 'htaccess_mark=%s\n' "$htaccess_mark"
  } >"$tmp"
  mv -f -- "$tmp" "$STATE_FILE"
}

emit_state() {
  printf 'STATE previous_current=%s\n' "$previous_current"
  printf 'STATE backup_dir=%s\n' "$backup_dir"
  printf 'STATE api_prepared=%s\n' "$api_prepared"
  printf 'STATE api_switched=%s\n' "$api_switched"
  printf 'STATE index_published=%s\n' "$index_published"
  printf 'STATE skip_api=%s\n' "$skip_api"
}

load_state() {
  [[ -f "$STATE_FILE" ]] || die "missing deploy state"
  previous_current=""
  backup_dir=""
  api_prepared=0
  api_switched=0
  index_published=0
  skip_api=0
  htaccess_mark=""
  local line key val
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ -z "$line" || "$line" == \#* ]] && continue
    key=${line%%=*}
    val=${line#*=}
    case "$key" in
      previous_current) previous_current=$val ;;
      backup_dir) backup_dir=$val ;;
      api_prepared) api_prepared=$val ;;
      api_switched) api_switched=$val ;;
      index_published) index_published=$val ;;
      skip_api) skip_api=$val ;;
      htaccess_mark) htaccess_mark=$val ;;
      *) die "unknown state field" ;;
    esac
  done <"$STATE_FILE"
  validate_skip_flag "$api_prepared"
  validate_skip_flag "$api_switched"
  validate_skip_flag "$index_published"
  validate_skip_flag "$skip_api"
  [[ "$backup_dir" == "$BACKUP_ROOT"/etaxwala.in-web-pre-"$SHA7"-* ]] || die "unexpected backup path"
  assert_write_allowed "$backup_dir"
}

htaccess_fingerprint() {
  if [[ -L "$WEB_ROOT/.htaccess" ]]; then
    printf 'symlink:%s\n' "$(readlink -- "$WEB_ROOT/.htaccess")"
  elif [[ -f "$WEB_ROOT/.htaccess" ]]; then
    sha256sum -- "$WEB_ROOT/.htaccess" | awk '{print $1}'
  else
    printf 'MISSING\n'
  fi
}

assert_htaccess() {
  local now
  now=$(htaccess_fingerprint)
  [[ "$now" == "$htaccess_mark" ]] || {
    if [[ -e "$backup_dir/.htaccess" || -L "$backup_dir/.htaccess" ]]; then
      rm -f -- "$WEB_ROOT/.htaccess"
      cp -a -- "$backup_dir/.htaccess" "$WEB_ROOT/.htaccess"
    fi
    die ".htaccess changed; restored and aborting"
  }
}

assert_tree_kept() {
  local rel missing=0
  while IFS= read -r rel; do
    [[ -n "$rel" ]] || continue
    if [[ ! -e "$WEB_ROOT/$rel" && ! -L "$WEB_ROOT/$rel" ]]; then
      printf 'file disappeared from public_html: %s\n' "$rel" >&2
      missing=1
      mkdir -p -- "$WEB_ROOT/$(dirname -- "$rel")"
      cp -a -- "$backup_dir/$rel" "$WEB_ROOT/$rel"
    fi
  done < <(cd "$backup_dir" && find . -mindepth 1 -printf '%P\n')
  [[ "$missing" -eq 0 ]] || die "restored files that disappeared and aborted"
}

ensure_npm() {
  local candidate dir
  if command -v npm >/dev/null 2>&1; then
    return 0
  fi
  local -a candidates=()
  shopt -s nullglob
  candidates=(
    /opt/alt/alt-nodejs22/root/usr/bin/npm
    /opt/alt/alt-nodejs20/root/usr/bin/npm
    /opt/alt/alt-nodejs18/root/usr/bin/npm
    "$HOME"/.nvm/versions/node/*/bin/npm
  )
  shopt -u nullglob
  for candidate in "${candidates[@]}"; do
    if [[ -x "$candidate" ]]; then
      dir=$(dirname -- "$candidate")
      PATH="$dir:$PATH"
      export PATH
      return 0
    fi
  done
  die "npm was not found; the API lockfile changed so current was not switched"
}

install_real_env() {
  local env_src="$HBUILDS/config/.env"
  local env_dest="$new_dir/nodejs/.env"
  local mode
  [[ -f "$env_src" && ! -L "$env_src" ]] || die "config/.env must be a regular file"
  # rm first so install cannot follow a symlink and overwrite config/.env.
  rm -f -- "$env_dest"
  install -m 600 -- "$env_src" "$env_dest"
  [[ ! -L "$env_dest" && -f "$env_dest" ]] || die ".env must be a regular file"
  mode=$(stat -c '%a' "$env_dest")
  [[ "$mode" == "600" ]] || die "nodejs/.env mode is not 600"
  cmp -s -- "$env_src" "$env_dest" || die ".env copy does not match config/.env"
}

recreate_upload_links() {
  local prev_dir=$1
  local link rel target dest count=0
  # Stay shallow so a copied node_modules tree is not walked, and do not
  # canonicalize the link: its target is often outside the version directory.
  while IFS= read -r -d '' link; do
    count=$((count + 1))
    rel=${link#"$prev_dir"/}
    case "$rel" in
      *..* | /*) die "uploads-persistent path escapes the version" ;;
    esac
    target=$(readlink -- "$link")
    [[ -n "$target" && "$target" != *$'\n'* ]] || die "uploads-persistent target is empty"
    dest="$new_dir/$rel"
    case "$dest" in
      "$new_dir"/*) ;;
      *) die "uploads-persistent path escapes the version" ;;
    esac
    refuse_forbidden "$dest"
    if [[ -L "$dest" ]]; then
      rm -f -- "$dest"
    elif [[ -e "$dest" ]]; then
      die "uploads-persistent exists and is not a symlink"
    fi
    ln -s -- "$target" "$dest"
  done < <(find "$prev_dir" -maxdepth 2 -name uploads-persistent -type l -print0)
  [[ "$count" -ge 1 ]] || die "uploads-persistent symlink not found on the current version"
}

prepare_api() {
  local prev_dir tarball old_lock have_old=0
  [[ -L "$HBUILDS/current" ]] || die "hbuilds/current is not a symlink"
  previous_current=$(readlink -- "$HBUILDS/current")
  previous_current=${previous_current%/}
  validate_version_ref "$previous_current" || die "current target is not a madhur version"
  if [[ "$previous_current" == /* ]]; then
    prev_dir=$previous_current
  else
    prev_dir="$HBUILDS/$previous_current"
  fi
  [[ -d "$prev_dir/nodejs" ]] || die "current version has no nodejs directory"
  new_dir="$HBUILDS/versions/madhur-$SHA7"
  [[ ! -e "$new_dir" ]] || die "version directory already exists"
  assert_write_allowed "$new_dir"
  log "Copying the live API version to versions/madhur-$SHA7"
  cp -a -- "$prev_dir" "$new_dir"
  install_real_env

  shopt -s nullglob
  local -a tarballs=("$STAGING"/api-*.tar.gz)
  shopt -u nullglob
  [[ ${#tarballs[@]} -eq 1 ]] || die "expected exactly one api tarball in staging"
  tarball=${tarballs[0]}
  local listing
  listing=$(mktemp)
  tar -tzf "$tarball" >"$listing"
  if grep -qE '(^|/)node_modules/|(^|/)\.env$|(^|/)uploads-persistent$|^\.\./|^/' "$listing"; then
    rm -f -- "$listing"
    die "api tarball contains a forbidden path"
  fi
  rm -f -- "$listing"

  old_lock=$(mktemp)
  if [[ -f "$prev_dir/nodejs/package-lock.json" ]]; then
    cp -- "$prev_dir/nodejs/package-lock.json" "$old_lock"
    have_old=1
  fi
  tar -xzf "$tarball" -C "$new_dir/nodejs"
  [[ -f "$new_dir/nodejs/dist/index.js" ]] || die "release is missing dist/index.js"
  [[ -f "$new_dir/nodejs/package.json" ]] || die "release is missing package.json"

  if [[ "$have_old" -eq 1 ]] && cmp -s -- "$old_lock" "$new_dir/nodejs/package-lock.json"; then
    log "API dependencies unchanged; keeping the copied node_modules"
  else
    if [[ "${DEPLOY_SKIP_NPM:-0}" == "1" ]]; then
      rm -f -- "$old_lock"
      die "API dependencies changed and dependency install is disabled for this run"
    fi
    log "API dependencies changed; installing into the new version before switch"
    ensure_npm
    (
      cd "$new_dir/nodejs" || exit 1
      npm ci --omit=dev
    )
  fi
  rm -f -- "$old_lock"
  install_real_env
  recreate_upload_links "$prev_dir"
  mkdir -p -- "$new_dir/nodejs/tmp"
  api_prepared=1
}

cmd_prepare() {
  [[ ! -e "$STATE_FILE" ]] || die "deploy state already exists"
  [[ -d "$WEB_ROOT" && ! -L "$WEB_ROOT" ]] || die "public_html must be a real directory"
  assert_write_allowed "$WEB_ROOT"
  assert_write_allowed "$BACKUP_ROOT"
  mkdir -p -- "$BACKUP_ROOT"
  backup_dir="$BACKUP_ROOT/etaxwala.in-web-pre-${SHA7}-${UTC_TS}"
  [[ ! -e "$backup_dir" ]] || die "backup already exists"
  assert_write_allowed "$backup_dir"
  log "Backing up public_html to ${backup_dir#"$DEPLOY_ROOT"/}"
  cp -a -- "$WEB_ROOT" "$backup_dir"
  htaccess_mark=$(htaccess_fingerprint)
  skip_api=$skip_api_arg
  if [[ "$skip_api" == "0" ]]; then
    assert_write_allowed "$HBUILDS"
    HBUILDS_REAL=$(readlink -f "$HBUILDS")
    export HBUILDS_REAL
    prepare_api
  elif [[ -L "$HBUILDS/current" ]]; then
    previous_current=$(readlink -- "$HBUILDS/current" || true)
    previous_current=${previous_current%/}
  fi
  write_state
  trace prepare
  log "previous_current=${previous_current:-none}"
  emit_state
}

sync_assets() {
  [[ -d "$STAGING/web" ]] || die "staged web directory is missing"
  tar -C "$STAGING/web" --exclude='index.html' --exclude='.htaccess' -cf - . |
    tar -C "$WEB_ROOT" -xf -
}

cmd_assets() {
  load_state
  assert_write_allowed "$WEB_ROOT"
  sync_assets
  assert_htaccess
  assert_tree_kept
  trace assets
  emit_state
}

switch_current_to() {
  local target=$1
  local tmp="$HBUILDS/current.tmp.$$"
  ln -sfn -- "$target" "$tmp"
  mv -Tf -- "$tmp" "$HBUILDS/current"
}

cmd_api_switch() {
  load_state
  if [[ "$skip_api" == "1" ]]; then
    trace api-switch-skipped
    emit_state
    return 0
  fi
  [[ "$api_prepared" == "1" ]] || die "API version was not prepared"
  HBUILDS_REAL=$(readlink -f "$HBUILDS")
  export HBUILDS_REAL
  validate_version_ref "versions/madhur-$SHA7" || die "new version directory is missing"
  log "Switching current to versions/madhur-$SHA7"
  switch_current_to "versions/madhur-$SHA7"
  local now
  now=$(readlink -- "$HBUILDS/current")
  [[ "$now" == "versions/madhur-$SHA7" ]] || die "current symlink did not switch"
  api_switched=1
  write_state
  mkdir -p -- "$HBUILDS/current/nodejs/tmp"
  if ! touch "$HBUILDS/current/nodejs/tmp/restart.txt"; then
    log "restart.txt could not be written; switching current back"
    cmd_rollback
    die "Passenger restart file was not written"
  fi
  trace api-switch
  emit_state
}

publish_index_file() {
  [[ -f "$STAGING/web/index.html" ]] || die "staged index.html is missing"
  if [[ -L "$WEB_ROOT/index.html" ]]; then
    rm -f -- "$WEB_ROOT/index.html"
  fi
  cp -- "$STAGING/web/index.html" "$WEB_ROOT/index.html"
  index_published=1
  write_state
}

cmd_publish_index() {
  load_state
  publish_index_file
  assert_htaccess
  assert_tree_kept
  trace publish-index
  emit_state
}

restore_index_file() {
  [[ -f "$backup_dir/index.html" || -L "$backup_dir/index.html" ]] || die "backup index.html is missing"
  if [[ -L "$WEB_ROOT/index.html" ]]; then
    rm -f -- "$WEB_ROOT/index.html"
  fi
  cp -a -- "$backup_dir/index.html" "$WEB_ROOT/index.html"
  index_published=0
  write_state
}

cmd_restore_index() {
  load_state
  log "Restoring index.html from the pre-deploy backup"
  restore_index_file
  trace restore-index
  emit_state
}

cmd_rollback() {
  load_state
  if [[ "$api_switched" == "1" ]]; then
    HBUILDS_REAL=$(readlink -f "$HBUILDS")
    export HBUILDS_REAL
    validate_version_ref "$previous_current" || die "refusing to roll back to an unexpected target"
    log "Switching current back to ${previous_current}"
    switch_current_to "$previous_current"
    local now
    now=$(readlink -- "$HBUILDS/current")
    [[ "$now" == "$previous_current" ]] || die "rollback did not restore current"
    api_switched=0
    write_state
    mkdir -p -- "$HBUILDS/current/nodejs/tmp"
    touch "$HBUILDS/current/nodejs/tmp/restart.txt"
  else
    log "API current was not switched; leaving it in place"
  fi
  restore_index_file
  trace rollback
  emit_state
}

case "$cmd" in
  prepare) cmd_prepare ;;
  assets) cmd_assets ;;
  api-switch) cmd_api_switch ;;
  publish-index) cmd_publish_index ;;
  rollback) cmd_rollback ;;
  restore-index) cmd_restore_index ;;
esac
