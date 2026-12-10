# syntax=docker/dockerfile:1.7
# Greenfield trip planner API (POST /api/plan) on 8081. Production dependencies only; npm and corepack
# are removed from the runtime image (nothing runs them, and npm's own bundled packages are the image's
# only scanner findings).
FROM docker.io/library/node:22.23.3-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM docker.io/library/node:22.23.3-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402
ENV NODE_ENV=production
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && addgroup -S app && adduser -S -G app app
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json index.js catalogue.json ./
COPY lib ./lib
COPY routes ./routes
COPY data ./data
USER app
EXPOSE 8081
CMD ["node", "index.js"]
