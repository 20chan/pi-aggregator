# Build context: repo root (needs the pnpm workspace).
FROM node:26-slim AS build
RUN npm install -g pnpm@12.25.1
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml biome.json ./
COPY packages/design/package.json packages/design/
COPY packages/protocol/package.json packages/protocol/
COPY packages/frontend/package.json packages/frontend/
RUN pnpm install --frozen-lockfile --filter @pi-aggregator/frontend...
COPY packages/design packages/design
COPY packages/protocol packages/protocol
COPY packages/frontend packages/frontend
RUN pnpm --filter @pi-aggregator/frontend build --outDir /dist

FROM caddy:2-alpine
COPY packages/frontend/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /dist /srv
EXPOSE 8080
