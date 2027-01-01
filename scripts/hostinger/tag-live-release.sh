#!/usr/bin/env bash
# Create the lightweight tag live-etaxwala-in-<YYYYMMDD-HHMM>-<sha7> on HEAD.
# Push only that tag ref. Pass --no-push to stop after creating it locally.
set -euo pipefail
set +x

do_push=1
print_only=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-push) do_push=0 ;;
    --print) print_only=1 ;;
    *)
      printf 'unknown argument: %s\n' "$1" >&2
      exit 1
      ;;
  esac
  shift
done

if [[ -n "${DEPLOY_GIT_ROOT:-}" ]]; then
  cd "$DEPLOY_GIT_ROOT"
else
  cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fi

full=$(git rev-parse HEAD)
sha7=${full:0:7}
[[ "$sha7" =~ ^[0-9a-f]{7}$ ]] || {
  printf 'HEAD is not a hex commit\n' >&2
  exit 1
}
stamp=$(date -u +%Y%m%d-%H%M)
tag="live-etaxwala-in-${stamp}-${sha7}"

if [[ "$do_push" -eq 1 ]]; then
  git fetch --quiet origin "refs/tags/${tag}:refs/tags/${tag}" || true
fi

if git rev-parse -q --verify "refs/tags/${tag}" >/dev/null; then
  existing=$(git rev-parse "refs/tags/${tag}^{}")
  head=$(git rev-parse HEAD)
  if [[ "$existing" != "$head" ]]; then
    printf 'tag %s already points at a different commit\n' "$tag" >&2
    exit 1
  fi
  printf 'tag %s already points at HEAD\n' "$tag" >&2
else
  git tag "$tag" HEAD
  printf 'created %s\n' "$tag" >&2
fi

if [[ "$print_only" -eq 1 || "$do_push" -eq 0 ]]; then
  printf '%s\n' "$tag"
fi

if [[ "$do_push" -eq 1 ]]; then
  git push origin "refs/tags/${tag}"
  printf 'pushed %s\n' "$tag" >&2
fi
