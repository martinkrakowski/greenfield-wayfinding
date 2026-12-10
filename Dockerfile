# syntax=docker/dockerfile:1.7
# Greenfield wayfinding: the Vite build served by unprivileged nginx on 8080 (platform's static-site
# pattern, as hexagen-site and krakowski-cloud).
#
# The build stage runs on the builder's own architecture: dist/ is the same bytes for every platform,
# so nothing is compiled under QEMU.
FROM --platform=$BUILDPLATFORM docker.io/library/node:22.23.3-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS build
WORKDIR /app
COPY package.json package-lock.json ./
# The SDK is vendored as packed tarballs (package.json depends on them with file: specs).
COPY vendor ./vendor
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
# Mappedin credentials are compiled into the browser bundle, so they are public by design; the
# committed .env.example holds Mappedin's published demo keys. Production with a real venue should
# exchange credentials server-side for an access token instead (docs/QA-CHECKLIST.md, gap 3).
RUN cp .env.example .env.production && npm run build

FROM docker.io/library/nginx:1.30.8-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
# CVE-2026-111497 (brotli-libs < 1.2.1-r0, critical): patched as in platform's other nginx images
# until the pinned base digest is bumped.
USER root
RUN apk upgrade --no-cache brotli-libs
COPY deploy/nginx-main.conf /etc/nginx/nginx.conf
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
RUN nginx -t && rm -rf /tmp/nginx.pid /tmp/*_temp
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
