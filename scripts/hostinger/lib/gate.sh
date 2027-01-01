# File patterns that must be reviewed by hand before a production deploy.
# shellcheck shell=bash

# Returns 0 when the path is a database, migration, or env-example change.
blocked_deploy_path() {
  local file=$1
  local base
  base=${file##*/}
  case "$base" in
    *.sql | schema.prisma | .env.example | env.example | .env.sample | env.sample | *.env.example | *.env.sample | .env*.example | .env*.sample)
      return 0
      ;;
  esac
  case "$file" in
    prisma/* | */prisma/*) return 0 ;;
    migrations/* | */migrations/*) return 0 ;;
    migrations_*/* | */migrations_*/*) return 0 ;;
  esac
  return 1
}

# Returns 0 when an API deploy is required for this path.
api_relevant_path() {
  case "$1" in
    apps/api | apps/api/*) return 0 ;;
    packages/types | packages/types/*) return 0 ;;
    pnpm-lock.yaml | package.json | pnpm-workspace.yaml | tsconfig.base.json) return 0 ;;
    scripts/hostinger/build-release.mjs) return 0 ;;
  esac
  return 1
}
