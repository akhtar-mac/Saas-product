#!/usr/bin/env bash
# Fail before any server contact when the deploy range touches the database
# schema, SQL, migrations, or env examples. This script never connects to a
# database and never runs prisma.
set -euo pipefail
set +x

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib/common.sh
source "$script_dir/lib/common.sh"
# shellcheck source=lib/gate.sh
source "$script_dir/lib/gate.sh"
# shellcheck source=lib/range.sh
source "$script_dir/lib/range.sh"

files_from=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --files-from)
      files_from=${2:-}
      [[ -n "$files_from" ]] || die "--files-from needs a path or -"
      shift 2
      ;;
    *)
      die "unknown argument: $1"
      ;;
  esac
done

override_on() {
  case "${OVERRIDE_DB_ENV_GATE:-0}" in
    1 | true | TRUE | yes | YES) return 0 ;;
    *) return 1 ;;
  esac
}

read_files_into() {
  local file
  while IFS= read -r file || [[ -n "${file:-}" ]]; do
    [[ -n "$file" ]] || continue
    if blocked_deploy_path "$file"; then
      blocked+=("$file")
    fi
  done
}

blocked=()
if [[ -n "$files_from" ]]; then
  if [[ "$files_from" == "-" ]]; then
    read_files_into
  else
    read_files_into <"$files_from"
  fi
else
  repo_root
  if ! resolve_deploy_range; then
    die "cannot determine deploy range; refusing to deploy"
  fi
  printf 'deploy range (%s): %s..%s\n' "$RANGE_SOURCE" "$RANGE_BASE" "$RANGE_HEAD" >&2
  tmp_files=$(mktemp)
  if ! list_changed_files >"$tmp_files"; then
    rm -f -- "$tmp_files"
    die "could not list changed files"
  fi
  read_files_into <"$tmp_files"
  rm -f -- "$tmp_files"
fi

if [[ ${#blocked[@]} -eq 0 ]]; then
  printf 'DB/env gate passed\n' >&2
  exit 0
fi

printf 'DB/env change needs manual review\n' >&2
printf '  %s\n' "${blocked[@]}" >&2
if override_on; then
  printf 'DB/env gate overridden; schema changes are not applied by this workflow\n' >&2
  exit 0
fi
exit 1
