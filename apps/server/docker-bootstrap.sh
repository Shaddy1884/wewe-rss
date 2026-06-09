#!/bin/sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[bootstrap] DATABASE_URL is required. Set it to your MySQL connection string, or use the sqlite image target."
  exit 1
fi

if [ "${DATABASE_TYPE:-}" = "sqlite" ]; then
  db_path="${DATABASE_URL#file:}"
  case "$db_path" in
    /*) mkdir -p "$(dirname "$db_path")" ;;
  esac
fi

echo "[bootstrap] running prisma migrations..."
DATABASE_URL="${DATABASE_URL}" pnpm exec prisma migrate deploy

echo "[bootstrap] starting qzweread-rss..."
exec env DATABASE_URL="${DATABASE_URL}" node dist/main
