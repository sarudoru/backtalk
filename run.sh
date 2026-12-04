#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ -f .env ]; then
  echo "Loading keys from .env..."
  NODE_ENV=production ./node_modules/.bin/tsx server/index.ts
elif [ -n "${INFISICAL_PROJECT_ID:-}" ]; then
  echo "Loading keys from Infisical..."
  infisical run \
    --projectId "$INFISICAL_PROJECT_ID" \
    --env prod \
    --path / \
    --recursive \
    --silent -- \
    env NODE_ENV=production ./node_modules/.bin/tsx server/index.ts
else
  echo "Starting Backtalk with current environment variables..."
  NODE_ENV=production ./node_modules/.bin/tsx server/index.ts
fi
