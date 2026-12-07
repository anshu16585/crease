#!/usr/bin/env bash
# One light read against the database, so Supabase doesn't pause the free
# project. Exits non-zero, failing the job, if the read doesn't succeed.
set -euo pipefail
: "${KEEP_ALIVE_URL:?Set KEEP_ALIVE_URL to the Supabase project URL}"
: "${KEEP_ALIVE_KEY:?Set KEEP_ALIVE_KEY to the project publishable key}"

body=$(curl --silent --show-error --fail-with-body --max-time 30 \
  -X POST "${KEEP_ALIVE_URL%/}/rest/v1/rpc/keep_alive" \
  -H "apikey: ${KEEP_ALIVE_KEY}" \
  -H "Content-Type: application/json" \
  -d '{}')

if [ "$body" != "1" ]; then
  echo "Keep-alive read returned an unexpected answer" >&2
  exit 1
fi
echo "Keep-alive read succeeded"
