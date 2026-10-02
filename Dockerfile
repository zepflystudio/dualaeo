# syntax=docker/dockerfile:1

# ── deps ──────────────────────────────────────────────────────────────────
FROM node:22-alpine AS deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
# The postinstall runs `prisma generate`, so the schema must already be here.
# prisma.config.ts tolerates a missing DATABASE_URL: codegen never connects.
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN pnpm install --frozen-lockfile

# ── build ─────────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11 --activate

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# No DATABASE_URL, AUTH_SECRET or ENCRYPTION_KEY here: nothing reads them at
# build time (the Prisma client is lazy, env reads happen at the point of use).
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_OUTPUT=standalone

# Without a ceiling V8 sizes its heap from the host's memory, which on a shared
# builder is far more than the container may actually use — it grows until the
# kernel kills it and the platform reports "failed to build an image" with
# nothing in the log. 4 GB is well above what this build needs.
ENV NODE_OPTIONS=--max-old-space-size=4096

# Web app, compiled worker (dist/worker.mjs) and the WordPress plugin zip.
# Four steps, four layers: a failure names itself instead of hiding inside one
# long command, and each starts with the previous one's memory released.
RUN pnpm exec prisma generate
RUN pnpm build
RUN pnpm build:worker
RUN pnpm plugin:build

# ── runtime ───────────────────────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Docker sets HOSTNAME to the container id; Next would bind to that interface
# only and Railway's proxy could not reach it. Listen on every interface.
ENV HOSTNAME=0.0.0.0
# Railway injects PORT at run time; server.js reads process.env.PORT. 8080 is
# only the fallback for `docker run` without -e PORT.
ENV PORT=8080

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# No package manager in this stage, deliberately. pnpm 11 re-verifies deps
# before running any script and shells out to `pnpm install`, which cannot write
# into a root-owned /app and dies with EACCES. The start commands below call the
# binaries directly, so the container needs nothing but node.

# Standalone output carries only the files the server actually needs.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# The worker (plain JS, no tsx) and migrations run from the same image. npm
# packages stay external to the worker bundle, so it resolves them from here.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/wordpress-plugin/dist ./wordpress-plugin/dist
# Launch copy + the linter content:sync uses to store each page's lint result.
COPY --from=builder --chown=nextjs:nodejs /app/content ./content
COPY --from=builder --chown=nextjs:nodejs /app/scripts/content-lint.mjs ./scripts/content-lint.mjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/predeploy.sh ./scripts/predeploy.sh
COPY --from=builder --chown=nextjs:nodejs /app/scripts/start.sh ./scripts/start.sh
COPY --from=builder --chown=nextjs:nodejs /app/docs/content/banned-phrases.txt ./docs/content/banned-phrases.txt
# Writing rules and playbooks: the seed loads them into editable settings.
COPY --from=builder --chown=nextjs:nodejs /app/docs/content/WRITING_RULES.md ./docs/content/WRITING_RULES.md
COPY --from=builder --chown=nextjs:nodejs /app/docs/playbooks ./docs/playbooks

USER nextjs
EXPOSE 8080

# One image, two services:
#   web     start: node server.js
#   worker  start: node dist/worker.mjs
# One entrypoint for both services: scripts/start.sh reads RAILWAY_SERVICE_NAME
# (or SERVICE_ROLE) and either boots the worker or migrates, syncs the content
# and starts Next. `exec` inside it keeps node as PID 1's child, so it receives
# SIGTERM.
CMD ["sh", "/app/scripts/start.sh"]
