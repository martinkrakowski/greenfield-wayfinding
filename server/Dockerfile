FROM docker.io/library/node:22.23.3-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402

ENV NODE_ENV=production
WORKDIR /app

# Non-root runtime user.
RUN addgroup -S app && adduser -S -G app app

# Dependencies first so the layer caches across source edits.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force

COPY . .

USER app
EXPOSE 8081
CMD ["node", "index.js"]
