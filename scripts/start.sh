#!/bin/sh
# One image, two services. Railway applies railway.json to every service built
# from this repo, so a start command written for the web app also lands on the
# worker — which is how the worker spent a release serving Next.js and leaving
# every job QUEUED. The image decides its own role instead.
#
# RAILWAY_SERVICE_NAME is injected by the platform; SERVICE_ROLE is the manual
# override for anywhere else this image runs.
set -e
# /app in the image, the repo root when someone runs this by hand.
cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"

ROLE="${SERVICE_ROLE:-${RAILWAY_SERVICE_NAME:-web}}"

if [ "$ROLE" = "worker" ]; then
  echo "[start] role=worker"
  exec node dist/worker.mjs
fi

echo "[start] role=web"
node_modules/.bin/prisma migrate deploy
node dist/bootstrap-admin.mjs
# The pages live in the database, so the copy ships with the release. In the
# background: it must never delay the health check.
(node dist/content-sync.mjs || true) &
exec node server.js
