FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Non-root runtime user.
RUN addgroup -S app && adduser -S -G app app

# Dependencies first so the layer caches across source edits.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

USER app
EXPOSE 8081
CMD ["node", "index.js"]
