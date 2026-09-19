# syntax=docker/dockerfile:1

# ── deps ──────────────────────────────────────────────────────────────────
FROM node:22-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY prisma ./prisma
COPY prisma.config.ts ./
# The postinstall runs `prisma generate`, so the schema must already be here.
# That config reads DATABASE_URL through Prisma's env(), which throws when it is
# unset - and .dockerignore keeps .env out of the image, correctly. Codegen never
# connects to anything, so a placeholder is enough; the real URL arrives at run time.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN pnpm install --frozen-lockfile

# ── build ─────────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11 --activate

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next only needs these at build time to satisfy module-scope reads; the real
# values come from the environment at run time.
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_OUTPUT=standalone
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
ENV AUTH_SECRET="build-time-placeholder-not-used-at-runtime"
ENV ENCRYPTION_KEY="YnVpbGQtdGltZS1wbGFjZWhvbGRlci0zMmJ5dGVzIQ=="

RUN pnpm exec prisma generate && pnpm build

# ── runtime ───────────────────────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache libc6-compat

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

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

# The worker and migrations run from the same image.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/src ./src
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json ./tsconfig.json

USER nextjs
EXPOSE 3000

# The image migrates and then serves, so the web service needs no start command
# at all. The worker overrides this with `node_modules/.bin/tsx src/worker.ts`.
# exec keeps node as the signal-receiving process so Railway can stop it cleanly.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node server.js"]
