#!/usr/bin/env bash
# Exit 0 when the API should be deployed, exit 1 when it can be skipped.
# An unknown range deploys the API (skipping would be the risky choice).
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

relevant=0
note=""

scan() {
  local file
  while IFS= read -r file || [[ -n "${file:-}" ]]; do
    [[ -n "$file" ]] || continue
    if api_relevant_path "$file"; then
      relevant=1
      printf 'API input changed: %s\n' "$file" >&2
    fi
  done
}

if [[ -n "$files_from" ]]; then
  if [[ "$files_from" == "-" ]]; then
    scan
  else
    scan <"$files_from"
  fi
else
  repo_root
  if ! resolve_deploy_range; then
    note="deploy range unknown; deploying API"
    relevant=1
  else
    printf 'API change range (%s): %s..%s\n' "$RANGE_SOURCE" "$RANGE_BASE" "$RANGE_HEAD" >&2
    tmp_files=$(mktemp)
    if ! list_changed_files >"$tmp_files"; then
      rm -f -- "$tmp_files"
      die "could not list changed files"
    fi
    scan <"$tmp_files"
    rm -f -- "$tmp_files"
  fi
fi

if [[ -n "$note" ]]; then
  printf '%s\n' "$note" >&2
fi

if [[ "$relevant" -eq 1 ]]; then
  printf 'api_deploy=1\n'
  exit 0
fi
printf 'api_deploy=0\n'
printf 'No API inputs changed; API deploy will be skipped\n' >&2
exit 1
