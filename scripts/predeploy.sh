#!/bin/sh
# Web service pre-deploy: schema, catalogue seed, launch-page sync.
#
# Absolute paths, because a pre-deploy step does not always start in WORKDIR,
# and one banner per step, because "Pre-deploy command failed" on its own tells
# you nothing about which of the three died.
set -e

cd /app

echo "[predeploy] 1/3 prisma migrate deploy"
/app/node_modules/.bin/prisma migrate deploy

echo "[predeploy] 2/3 seed"
node /app/dist/seed.mjs

echo "[predeploy] 3/3 content sync"
node /app/dist/content-sync.mjs

echo "[predeploy] done"
