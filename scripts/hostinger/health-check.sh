#!/usr/bin/env bash
# Poll the public site after a deploy.
# Exit 0 on success, 10 when the API does not report database=connected, 20 when
# the web document does not serve the new index asset.
set -euo pipefail
set +x

die() {
  printf '%s\n' "$*" >&2
  exit 1
}

phase="all"
api_url=""
web_url=""
index_html=""
sha7=""
timeout=90
interval=3
confirmations=2

while [[ $# -gt 0 ]]; do
  case "$1" in
    --phase)
      phase=$2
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
    --index-html)
      index_html=$2
      shift 2
      ;;
    --sha7)
      sha7=$2
      shift 2
      ;;
    --timeout)
      timeout=$2
      shift 2
      ;;
    --interval)
      interval=$2
      shift 2
      ;;
    --confirmations)
      confirmations=$2
      shift 2
      ;;
    *)
      die "unknown argument: $1"
      ;;
  esac
done

case "$phase" in
  api | web | all) ;;
  *) die "--phase must be api, web, or all" ;;
esac
[[ "$timeout" =~ ^[0-9]+$ && "$interval" =~ ^[0-9]+$ && "$confirmations" =~ ^[0-9]+$ ]] || die "health timings must be integers"
[[ "$confirmations" -ge 1 ]] || die "confirmations must be at least 1"

api_connected() {
  local body_file http
  body_file=$(mktemp)
  http=$(
    curl --silent --show-error --location --max-time 15 \
      --output "$body_file" --write-out '%{http_code}' \
      "$api_url" || printf '000'
  )
  if [[ "$http" != "200" ]]; then
    rm -f -- "$body_file"
    return 1
  fi
  # Do not print the body. Only the database field matters.
  if ! python3 -c '
import json, sys
try:
    data = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception:
    sys.exit(1)
sys.exit(0 if data.get("database") == "connected" else 2)
' "$body_file"; then
    rm -f -- "$body_file"
    return 1
  fi
  rm -f -- "$body_file"
  return 0
}

check_api() {
  [[ -n "$api_url" ]] || die "--api-url is required"
  local successes=0
  local deadline=$((SECONDS + timeout))
  # One request asks Passenger to notice restart.txt. Its result is ignored.
  curl --silent --show-error --location --max-time 15 --output /dev/null "$api_url" || true
  while ((SECONDS < deadline)); do
    if api_connected; then
      successes=$((successes + 1))
      if ((successes >= confirmations)); then
        printf 'API health passed (database connected)\n' >&2
        return 0
      fi
    else
      successes=0
    fi
    if ((interval > 0)); then
      sleep "$interval"
    else
      sleep 1
    fi
  done
  printf 'API health check failed\n' >&2
  return 10
}

check_web() {
  [[ -n "$web_url" && -n "$index_html" ]] || die "--web-url and --index-html are required"
  [[ -f "$index_html" ]] || die "built index.html is missing"
  local -a assets=()
  local asset
  while IFS= read -r asset; do
    [[ -n "$asset" ]] && assets+=("$asset")
  done < <(
    grep -oE '(src|href)="[^"]+"' "$index_html" |
      sed -E 's/^(src|href)="//; s/"$//' |
      grep -E 'assets/' |
      sort -u
  )
  [[ ${#assets[@]} -gt 0 ]] || {
    printf 'built index.html has no asset references\n' >&2
    return 20
  }

  local fetch_url=$web_url
  if [[ -n "$sha7" ]]; then
    case "$fetch_url" in
      *\?*) fetch_url="${fetch_url}&deploy=${sha7}" ;;
      *) fetch_url="${fetch_url}?deploy=${sha7}" ;;
    esac
  fi

  local body_file http deadline
  body_file=$(mktemp)
  deadline=$((SECONDS + timeout))
  while ((SECONDS < deadline)); do
    http=$(
      curl --silent --show-error --location --max-time 20 \
        --output "$body_file" --write-out '%{http_code}' \
        "$fetch_url" || printf '000'
    )
    if [[ "$http" == "200" ]]; then
      local missing=0
      for asset in "${assets[@]}"; do
        if ! grep -F -q -- "$asset" "$body_file"; then
          missing=1
          break
        fi
      done
      if [[ "$missing" -eq 0 ]]; then
        rm -f -- "$body_file"
        printf 'Web health passed (%s assets)\n' "${#assets[@]}" >&2
        return 0
      fi
    fi
    if ((interval > 0)); then
      sleep "$interval"
    else
      break
    fi
  done
  rm -f -- "$body_file"
  printf 'Web health check failed\n' >&2
  return 20
}

status=0
case "$phase" in
  api)
    check_api || status=$?
    ;;
  web)
    check_web || status=$?
    ;;
  all)
    check_api || status=$?
    if [[ "$status" -eq 0 ]]; then
      check_web || status=$?
    fi
    ;;
esac
exit "$status"
