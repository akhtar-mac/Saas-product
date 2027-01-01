# Shared path guards for the etaxwala.in Hostinger deploy.
# shellcheck shell=bash

die() {
  printf '%s\n' "$*" >&2
  exit 1
}

refuse_forbidden() {
  local path=$1
  case "$path" in
    *etaxwala.com* | *dnyanvedh.com*)
      die "refusing to touch forbidden domain"
      ;;
  esac
}

validate_sha7() {
  local sha=$1
  [[ "$sha" =~ ^[0-9a-f]{7}$ ]] || die "SHA must be 7 hex characters"
}

validate_utc_ts() {
  local ts=$1
  [[ "$ts" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || die "timestamp must be YYYYMMDDTHHMMSSZ"
}

validate_skip_flag() {
  local flag=$1
  [[ "$flag" == "0" || "$flag" == "1" ]] || die "skip flag must be 0 or 1"
}

path_is_allowed() {
  local root=$1
  local path=$2
  case "$path" in
    "$root"/domains/etaxwala.in/public_html | "$root"/domains/etaxwala.in/public_html/*) return 0 ;;
    "$root"/domains/api.etaxwala.in/hbuilds | "$root"/domains/api.etaxwala.in/hbuilds/*) return 0 ;;
    "$root"/etax-backup-20261118/deploy-artifacts | "$root"/etax-backup-20261118/deploy-artifacts/*) return 0 ;;
  esac
  return 1
}

# Writes may only land in the etaxwala.in web root, the api.etaxwala.in
# version tree, or the backup folder. Other domains on the account are refused.
# The path is checked before any directory is created.
assert_write_allowed() {
  local path=$1
  local root real parent
  [[ -n "${DEPLOY_ROOT:-}" && "$DEPLOY_ROOT" != "/" ]] || die "DEPLOY_ROOT is not set"
  refuse_forbidden "$path"
  root=$(readlink -f "$DEPLOY_ROOT")
  parent=$(dirname -- "$path")
  refuse_forbidden "$parent"
  path_is_allowed "$DEPLOY_ROOT" "$path" || die "write path is outside the etaxwala.in allowlist"
  mkdir -p -- "$parent"
  real=$(readlink -f -- "$path")
  [[ -n "$real" ]] || die "could not resolve path"
  refuse_forbidden "$real"
  path_is_allowed "$root" "$real" || die "write path is outside the etaxwala.in allowlist"
}

validate_version_ref() {
  local ref=$1
  local base real
  ref=${ref%/}
  [[ -n "$ref" && "$ref" != *$'\n'* && "$ref" != *'..'* ]] || return 1
  if [[ "$ref" == /* ]]; then
    real=$(readlink -f "$ref") || return 1
    base=${real##*/}
    [[ "$base" =~ ^madhur-[0-9a-f]{7,40}$ ]] || return 1
    [[ "$real" == "$HBUILDS_REAL/versions/$base" ]] || return 1
    [[ -d "$real" ]] || return 1
    return 0
  fi
  base=${ref##*/}
  [[ "$ref" == "versions/$base" ]] || return 1
  [[ "$base" =~ ^madhur-[0-9a-f]{7,40}$ ]] || return 1
  [[ -d "$HBUILDS/$ref" ]] || return 1
  return 0
}
