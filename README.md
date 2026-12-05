# Greenfield Mall · Find your way

An indoor wayfinding web app for Greenfield Mall Group, built on [Mappedin's Web SDK v6](https://developer.mappedin.com/). It gets a first-time visitor from the parking entrance to a store, with instructions they can actually follow.

**Try it live: [wayfinding.martinkrakowski.com](https://wayfinding.martinkrakowski.com)** (designed for a phone; works on desktop too)

> Venue data is Mappedin's public **"Mall Demo – Consumer"** map, standing in for a Greenfield property. "Greenfield Mall" is the fictional customer from the brief.

## What it does

- **You are here.** The app opens with a pulsing marker at your parking entrance. Choose South, North or East parking from the header.
- **Find a store.** An A–Z directory built from the map's own tenant data, with instant search (by name or category: "coffee", "fashion") and Shopping / Food / Services filters.
- **Get routed.** Tap a store, in the list or on the map, and the route draws from your entrance. You see the walk time and distance up front.
- **Follow the steps.** "Walk 9 m, then turn right at Mall Reception." Raw SDK instructions are merged into fewer, clearer steps that name nearby stores. In step mode the map turns to face the way you're walking, so *left* on the screen is your left.
- **Step-free route** toggle, and **Also nearby** suggestions on arrival, which point people at smaller tenants beyond the anchors.
- Works on phones (bottom sheet) and desktop (side panel). Keyboard and screen-reader friendly.

## Run it

```bash
npm install
cp .env.example .env.local   # Mappedin's published demo keys
npm run dev                  # http://localhost:5173
```

`npm run build` creates a static production build in `dist/`.

## Deploy

The app ships as a container and is deployed by GitOps. No step deploys from CI directly.

1. **CI (this repo, GitHub-hosted runners).**
   - `ci.yml` lints and builds every pull request.
   - `build-image.yml` builds the image for amd64 and arm64 and scans it with Trivy.
   - On `main`, it also pushes the image to `ghcr.io/martinkrakowski/greenfield-wayfinding` by digest, writes an SBOM and signs it keyless with cosign.
2. **Promotion (platform repo).** A pull request to `martinkrakowski/platform` pins the new digest in `apps/staging/greenfield-wayfinding`, and later in `apps/production/greenfield-wayfinding`.
3. **Flux** applies `platform`'s `main` to two k3s clusters:
   - staging on solstice, which mirrors production
   - production on Oracle Cloud (OCI)

   Kyverno admits only images signed by this repo's `build-image.yml` on `main`.

The container is unprivileged nginx on port 8080 with a read-only filesystem (`Dockerfile`, `deploy/`). To try it locally:

```bash
docker build -t greenfield-wayfinding .
docker run --rm --read-only --tmpfs /tmp -p 8080:8080 greenfield-wayfinding
```

## How it's built

| Path | What it holds |
|---|---|
| `src/config/venue.ts` | Settings for each property: map ID, parking entrances, walking speed. One per Greenfield property. |
| `src/lib/stores.ts` | Builds the directory from the map's location profiles, plus search |
| `src/lib/steps.ts` | Turns SDK directions into human steps: merges bends, names landmarks |
| `src/components/` | `MapLayer` (everything drawn on the map), `Directory`, `RoutePanel`, `EntrancePicker` |
| `src/ui/` | A small UI kit ported from my Campaign Foundry design system and re-themed for Greenfield (tokens in `src/index.css`) |
| `scripts/probe-*.mjs` | Development scripts that check the map data and route every entrance to every store |
| `Dockerfile`, `deploy/` | The container: the Vite build served by unprivileged nginx |
| `.github/workflows/` | CI (`ci.yml`) and the signed image build (`build-image.yml`) |

Stack: Vite, React 19, TypeScript, Tailwind 4, `@mappedin/react-sdk` 6.33.

## Scope

**Shipped:** everything in the brief's scope: the main level, routing from parking to any store, a directory with search, step-by-step instructions, and a QA checklist. It also adds a choice of entrance, the heads-up step view, step-free routing and "Also nearby".

**Left out on purpose:**
- Multiple floors (the brief says main level)
- Live positioning or blue dot (needs hardware or a positioning service)
- Store hours, deals and photos (no data on the demo map)
- Analytics
- Kiosk mode
- Voice search

See [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md) for what was tested and the known gaps, and [`docs/BUILD-LOG.md`](docs/BUILD-LOG.md) for how it was built.
