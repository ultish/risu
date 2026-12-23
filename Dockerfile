# Long-term runnable image: pinned Node, lockfile install, SQLite volume.
# One container: API + built web static (SERVE_WEB=1).
FROM node:22-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@9.5.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS build
COPY . .
RUN pnpm --filter @risu/core build \
 && pnpm --filter @risu/api build \
 && pnpm --filter @risu/web build

FROM base AS runtime
ENV NODE_ENV=production
ENV YIELDS_DB_PATH=/data/risu.db
ENV PORT=8787
# API serves apps/web/dist when present (see apps/api/src/index.ts)
ENV SERVE_WEB=1
# Yahoo prices are fetched through headless Chromium (apps/api/src/yahooBrowserFetch.ts).
# Installed from the deps stage so code changes reuse this layer.
RUN --mount=type=bind,from=deps,source=/app,target=/deps \
  cd /deps/apps/api && ./node_modules/.bin/playwright install --with-deps --only-shell chromium \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build /app /app
# Launching the browser fails the build if it is missing or does not match the playwright package.
RUN mkdir -p /data \
 && test -f /app/apps/web/dist/index.html \
 && cd /app/apps/api \
 && node -e "import('playwright').then((p) => p.chromium.launch()).then((b) => b.close())"
VOLUME ["/data"]
EXPOSE 8787
WORKDIR /app/apps/api
# Relative web dist from WORKDIR: ../web/dist
CMD ["node", "--import", "tsx", "src/index.ts"]
