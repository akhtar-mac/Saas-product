# Resolve the commit range a deploy must inspect, and list files in that range.
# shellcheck shell=bash

repo_root() {
  if [[ -n "${DEPLOY_GIT_ROOT:-}" ]]; then
    cd "$DEPLOY_GIT_ROOT"
    return 0
  fi
  local here
  here=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
  cd "$here"
}

# Sets RANGE_BASE, RANGE_HEAD, RANGE_SOURCE.
# Returns 1 when no safe base can be resolved.
resolve_deploy_range() {
  local head before tag tags
  # Callers in the gate scripts read these after the function returns.
  export RANGE_BASE RANGE_HEAD RANGE_SOURCE
  head=$(git rev-parse HEAD)
  RANGE_HEAD=$head
  RANGE_BASE=""
  RANGE_SOURCE=none

  if [[ "${EVENT_NAME:-}" == "push" ]]; then
    before=${GITHUB_EVENT_BEFORE:-}
    if [[ -n "$before" && "$before" != "0000000000000000000000000000000000000000" ]]; then
      if git cat-file -e "${before}^{commit}" 2>/dev/null; then
        RANGE_BASE=$before
        RANGE_SOURCE=push
        return 0
      fi
      printf 'push base %s is not in this checkout\n' "$before" >&2
      return 1
    fi
  fi

  # Tag names produced by tag-live-release.sh carry the UTC deploy time
  # (live-etaxwala-in-YYYYMMDD-HHMM-sha7), so reverse refname order is the
  # latest deploy. Exclude legacy named tags (e.g. quotation-print) and fall
  # back to newest creatordate only when bootstrapping before the first deploy tag.
  tags=$(git tag -l 'live-etaxwala-in-[0-9]*' --sort=-refname)
  tag=${tags%%$'\n'*}
  if [[ -z "$tag" ]]; then
    tags=$(git tag -l 'live-etaxwala-in-*' --sort=-creatordate)
    tag=${tags%%$'\n'*}
  fi
  if [[ -n "$tag" ]] && git cat-file -e "${tag}^{commit}" 2>/dev/null; then
    RANGE_BASE=$tag
    RANGE_SOURCE=tag
    return 0
  fi

  RANGE_SOURCE=none
  return 1
}

# Prints every path touched between RANGE_BASE and RANGE_HEAD, one per line.
# Rename and copy records contribute both sides. Returns 1 if git diff fails.
list_changed_files() {
  local status path_old path_new tmp status_code
  [[ -n "$RANGE_BASE" && -n "$RANGE_HEAD" ]] || {
    printf 'deploy range is not resolved\n' >&2
    return 1
  }
  tmp=$(mktemp)
  set +e
  git diff -z --name-status --find-renames "$RANGE_BASE" "$RANGE_HEAD" >"$tmp"
  status_code=$?
  set -e
  if [[ "$status_code" -ne 0 ]]; then
    rm -f -- "$tmp"
    printf 'git diff failed\n' >&2
    return 1
  fi
  local bad=0
  while IFS= read -r -d '' status; do
    case "$status" in
      R* | C*)
        IFS= read -r -d '' path_old || bad=1
        if [[ "$bad" -eq 0 ]]; then
          IFS= read -r -d '' path_new || bad=1
        fi
        if [[ "$bad" -ne 0 ]]; then
          break
        fi
        printf '%s\n' "$path_old"
        printf '%s\n' "$path_new"
        ;;
      *)
        IFS= read -r -d '' path_new || bad=1
        if [[ "$bad" -ne 0 ]]; then
          break
        fi
        printf '%s\n' "$path_new"
        ;;
    esac
  done <"$tmp"
  rm -f -- "$tmp"
  if [[ "$bad" -ne 0 ]]; then
    printf 'truncated diff record\n' >&2
    return 1
  fi
}
