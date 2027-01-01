#!/usr/bin/env bash
# Build-artifact deploy for etaxwala.in / api.etaxwala.in.
# Dry-run mode stays on this machine and never opens SSH.
# Real mode uses strict host-key checking and does not print secret values.
set -euo pipefail
set +x

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib/common.sh
source "$script_dir/lib/common.sh"

REMOTE_SCRIPT="$script_dir/remote-deploy.sh"
HEALTH_SCRIPT="$script_dir/health-check.sh"

mode="deploy"
dry_run=0
RELEASE=""
FIXTURE=""
SHA7=""
UTC_TS=""
SKIP_API="${SKIP_API:-0}"
transport="auto"
api_url="https://api.etaxwala.in/health"
web_url="https://etaxwala.in/"
api_timeout=90
web_timeout=30
interval=3
confirmations=2
print_remote_command=""
KEY_FILE="${KEY_FILE:-}"
KNOWN_HOSTS_FILE="${KNOWN_HOSTS_FILE:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      dry_run=1
      shift
      ;;
    --check-local-secrets)
      mode="check-secrets"
      shift
      ;;
    --print-ssh-args)
      mode="print-ssh-args"
      shift
      ;;
    --print-remote-command)
      mode="print-remote-command"
      print_remote_command=${2:-}
      [[ -n "$print_remote_command" ]] || die "--print-remote-command needs a subcommand"
      shift 2
      ;;
    --release-dir)
      RELEASE=$2
      shift 2
      ;;
    --fixture)
      FIXTURE=$2
      shift 2
      ;;
    --sha7)
      SHA7=$2
      shift 2
      ;;
    --utc-ts)
      UTC_TS=$2
      shift 2
      ;;
    --skip-api)
      SKIP_API=$2
      shift 2
      ;;
    --transport)
      transport=$2
      shift 2
      ;;
    --api-url)
      api_url=$2
      shift 2
      ;;
    --web-url)
      web_url=$2
      shift 2
      ;;
    --health-timeout)
      api_timeout=$2
      shift 2
      ;;
    --web-timeout)
      web_timeout=$2
      shift 2
      ;;
    --health-interval)
      interval=$2
      shift 2
      ;;
    --health-confirmations)
      confirmations=$2
      shift 2
      ;;
    *)
      die "unknown argument: $1"
      ;;
  esac
done

log() {
  printf '%s\n' "$*" >&2
}

require_identifiers() {
  if [[ -z "$SHA7" ]]; then
    local root full
    root=$(cd "$script_dir/../.." && pwd)
    full=$(git -C "$root" rev-parse HEAD)
    SHA7=${full:0:7}
  fi
  if [[ -z "$UTC_TS" ]]; then
    UTC_TS=$(date -u +%Y%m%dT%H%M%SZ)
  fi
  validate_sha7 "$SHA7"
  validate_utc_ts "$UTC_TS"
  validate_skip_flag "$SKIP_API"
  case "$transport" in
    auto | rsync | tar) ;;
    *) die "--transport must be auto, rsync, or tar" ;;
  esac
}

require_release() {
  [[ -n "$RELEASE" && -d "$RELEASE" ]] || die "--release-dir is required"
  [[ -f "$RELEASE/web/index.html" ]] || die "release is missing web/index.html"
  shopt -s nullglob
  local -a found=("$RELEASE"/api-*.tar.gz)
  shopt -u nullglob
  [[ ${#found[@]} -eq 1 ]] || die "expected exactly one api-*.tar.gz in the release directory"
  tarball=${found[0]}
  index_html="$RELEASE/web/index.html"
}

missing_secrets() {
  local -a missing=()
  [[ -n "${HOSTINGER_SSH_KEY:-}" ]] || missing+=(HOSTINGER_SSH_KEY)
  [[ -n "${HOSTINGER_HOST:-}" ]] || missing+=(HOSTINGER_HOST)
  [[ -n "${HOSTINGER_PORT:-}" ]] || missing+=(HOSTINGER_PORT)
  [[ -n "${HOSTINGER_USER:-}" ]] || missing+=(HOSTINGER_USER)
  [[ -n "${HOSTINGER_KNOWN_HOSTS:-}" ]] || missing+=(HOSTINGER_KNOWN_HOSTS)
  if [[ ${#missing[@]} -gt 0 ]]; then
    printf 'Missing required secrets: %s\n' "${missing[*]}" >&2
    exit 1
  fi
  [[ "$HOSTINGER_HOST" =~ ^[A-Za-z0-9._-]+$ ]] || die "HOSTINGER_HOST is not a hostname"
  [[ "$HOSTINGER_USER" =~ ^[A-Za-z0-9._-]+$ ]] || die "HOSTINGER_USER is not a user name"
  [[ "$HOSTINGER_PORT" =~ ^[0-9]+$ ]] || die "HOSTINGER_PORT is not a port"
}

write_secret_files() {
  local dest=$1
  umask 077
  # Accept a real multiline key or a single line with literal \n sequences.
  printf '%s\n' "$HOSTINGER_SSH_KEY" | sed 's/\\n/\n/g' >"$dest/id"
  printf '%s\n' "$HOSTINGER_KNOWN_HOSTS" | sed 's/\\n/\n/g' >"$dest/known_hosts"
  chmod 600 "$dest/id"
  chmod 644 "$dest/known_hosts"
  if ! grep -q 'PRIVATE KEY' "$dest/id"; then
    die "HOSTINGER_SSH_KEY does not look like a private key"
  fi
  [[ -s "$dest/known_hosts" ]] || die "HOSTINGER_KNOWN_HOSTS is empty"
  local mode
  mode=$(stat -c '%a' "$dest/id")
  [[ "$mode" == "600" ]] || die "ssh key file mode is not 600"
  KEY_FILE="$dest/id"
  KNOWN_HOSTS_FILE="$dest/known_hosts"
}

configure_ssh_args() {
  [[ -n "$KEY_FILE" && -n "$KNOWN_HOSTS_FILE" && -n "${HOSTINGER_PORT:-}" ]] || die "SSH settings are incomplete"
  SSH_ARGS=(
    -i "$KEY_FILE"
    -p "$HOSTINGER_PORT"
    -o StrictHostKeyChecking=yes
    -o "UserKnownHostsFile=${KNOWN_HOSTS_FILE}"
    -o IdentitiesOnly=yes
    -o BatchMode=yes
    -o ConnectTimeout=20
  )
}

format_remote_command() {
  local remote_cmd=$1
  case "$remote_cmd" in
    prepare | assets | api-switch | publish-index | rollback | restore-index) ;;
    *) die "unexpected remote command" ;;
  esac
  validate_sha7 "$SHA7"
  validate_utc_ts "$UTC_TS"
  validate_skip_flag "$SKIP_API"
  # $HOME stays literal so the remote shell expands it.
  # shellcheck disable=SC2016
  printf 'DEPLOY_ROOT=$HOME STAGING=$HOME/etax-backup-20261118/deploy-artifacts/incoming/%s SHA7=%s UTC_TS=%s SKIP_API=%s bash -s -- %s\n' \
    "$SHA7" "$SHA7" "$UTC_TS" "$SKIP_API" "$remote_cmd"
}

ssh_exec() {
  ssh "${SSH_ARGS[@]}" -- "${HOSTINGER_USER}@${HOSTINGER_HOST}" "$@"
}

write_ssh_wrapper() {
  ssh_wrapper="$secret_dir/ssh"
  {
    printf '#!/bin/bash\n'
    printf 'exec ssh'
    local arg
    for arg in "${SSH_ARGS[@]}"; do
      printf ' %q' "$arg"
    done
    printf ' "$@"\n'
  } >"$ssh_wrapper"
  chmod 700 "$ssh_wrapper"
}

run_remote_local() {
  local remote_cmd=$1
  case "$remote_cmd" in
    prepare | assets | api-switch | publish-index | rollback | restore-index) ;;
    *) die "unexpected remote command" ;;
  esac
  DEPLOY_ROOT="$FIXTURE" \
    STAGING="$STAGING" \
    SHA7="$SHA7" \
    UTC_TS="$UTC_TS" \
    SKIP_API="$SKIP_API" \
    DEPLOY_SKIP_NPM="${DEPLOY_SKIP_NPM:-0}" \
    bash "$REMOTE_SCRIPT" "$remote_cmd"
}

run_remote_ssh() {
  local remote_cmd=$1
  local remote
  remote=$(format_remote_command "$remote_cmd")
  {
    cat "${script_dir}/lib/common.sh"
    printf '\n'
    cat "$REMOTE_SCRIPT"
  } | ssh_exec "$remote"
}

run_health() {
  local phase=$1
  local phase_timeout=$api_timeout
  if [[ "$phase" == "web" ]]; then
    phase_timeout=$web_timeout
  fi
  local status=0
  bash "$HEALTH_SCRIPT" \
    --phase "$phase" \
    --api-url "$api_url" \
    --web-url "$web_url" \
    --index-html "$index_html" \
    --sha7 "$SHA7" \
    --timeout "$phase_timeout" \
    --interval "$interval" \
    --confirmations "$confirmations" || status=$?
  return "$status"
}

stage_local() {
  STAGING="$FIXTURE/etax-backup-20261118/deploy-artifacts/incoming/$SHA7"
  mkdir -p -- "$STAGING"
  if [[ "$transport" == "rsync" ]]; then
    mkdir -p -- "$STAGING/web"
    rsync -a "$RELEASE/web/" "$STAGING/web/"
    rsync -a "$tarball" "$STAGING/"
  else
    tar -C "$RELEASE" -cf - web | tar -C "$STAGING" -xf -
    tar -C "$RELEASE" -cf - "$(basename -- "$tarball")" | tar -C "$STAGING" -xf -
  fi
}

choose_local_transport() {
  if [[ "$transport" != "auto" ]]; then
    return 0
  fi
  if command -v rsync >/dev/null 2>&1; then
    transport=rsync
  else
    transport=tar
  fi
}

upload_release() {
  local remote_staging="etax-backup-20261118/deploy-artifacts/incoming/${SHA7}"
  ssh_exec "mkdir -p ${remote_staging}/web" </dev/null
  if [[ "$transport" == "auto" ]]; then
    if command -v rsync >/dev/null 2>&1 && ssh_exec "command -v rsync >/dev/null 2>&1" </dev/null; then
      transport=rsync
    else
      transport=tar
      log "rsync is not available; using tar over ssh"
    fi
  fi
  if [[ "$transport" == "rsync" ]]; then
    write_ssh_wrapper
    rsync -a -e "$ssh_wrapper" "$RELEASE/web/" "${HOSTINGER_USER}@${HOSTINGER_HOST}:${remote_staging}/web/"
    rsync -a -e "$ssh_wrapper" "$tarball" "${HOSTINGER_USER}@${HOSTINGER_HOST}:${remote_staging}/"
  else
    tar -C "$RELEASE" -czf - web | ssh_exec "tar -xzf - -C ${remote_staging}"
    tar -C "$RELEASE" -czf - "$(basename -- "$tarball")" | ssh_exec "tar -xzf - -C ${remote_staging}"
  fi
}

finish_deploy() {
  local runner=$1
  if ! run_health api; then
    log "API health check failed; switching current back and restoring index.html"
    "$runner" rollback || log "rollback command failed"
    exit 10
  fi
  "$runner" publish-index
  if ! run_health web; then
    log "Web health check failed; restoring index.html"
    "$runner" restore-index || log "index restore failed"
    exit 20
  fi
  printf 'deploy-complete\n'
}

deploy_dry_run() {
  [[ -n "$FIXTURE" && -d "$FIXTURE" ]] || die "--dry-run needs an existing --fixture directory"
  require_identifiers
  require_release
  choose_local_transport
  stage_local
  run_remote_local prepare
  run_remote_local assets
  run_remote_local api-switch
  finish_deploy run_remote_local
}

deploy_real() {
  require_identifiers
  require_release
  missing_secrets
  secret_dir=$(mktemp -d)
  write_secret_files "$secret_dir"
  configure_ssh_args
  upload_release
  run_remote_ssh prepare
  run_remote_ssh assets
  run_remote_ssh api-switch
  finish_deploy run_remote_ssh
}

secret_dir=""
tarball=""
index_html=""
STAGING=""
ssh_wrapper=""
SSH_ARGS=()

cleanup_secrets() {
  if [[ -n "$secret_dir" && -d "$secret_dir" ]]; then
    rm -rf -- "$secret_dir"
  fi
}
trap cleanup_secrets EXIT

case "$mode" in
  check-secrets)
    missing_secrets
    secret_dir=$(mktemp -d)
    write_secret_files "$secret_dir"
    printf 'secrets-ok\n'
    ;;
  print-ssh-args)
    [[ -n "${HOSTINGER_PORT:-}" ]] || die "HOSTINGER_PORT is required"
    configure_ssh_args
    printf '%s\n' "${SSH_ARGS[@]}"
    ;;
  print-remote-command)
    require_identifiers
    format_remote_command "$print_remote_command"
    ;;
  deploy)
    if [[ "$dry_run" -eq 1 ]]; then
      deploy_dry_run
    else
      deploy_real
    fi
    ;;
esac
