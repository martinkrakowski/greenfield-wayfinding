# Greenfield Commons · Find your way

An indoor wayfinding web app for Greenfield Commons, a fictional three-level mall, built on the wayfind SDK and MapLibre. It gets a first-time visitor from an entrance or the car park to a store, with instructions they can actually follow.

**Try it live: [wayfinding.martinkrakowski.com](https://wayfinding.martinkrakowski.com)** (designed for a phone; works on desktop too)

> Greenfield Commons is the invented venue of the wayfind SDK fixtures: two shopping levels, 62 stores and a parking level. Every name and offer is demo content.

## What it does

- **You are here.** The app opens with a pulsing marker at your parking entrance. Choose North Entrance, East Entrance, Transit Plaza or Parking P1-A or P1-B from the header.
- **Find a store.** An A–Z directory built from the venue's own occupant data, with instant search (by name or category: "coffee", "fashion") and Shopping / Food / Services filters.
- **Get routed.** Tap a store, in the list or on the map, and the route draws from your entrance. You see the walk time and distance up front.
- **Follow the steps.** "Walk 9 m, then turn right at Mall Reception." Raw route instructions are merged into fewer, clearer steps that name nearby stores. In step mode the map turns to face the way you're walking, so *left* on the screen is your left.
- **Step-free route** toggle, and **Also nearby** suggestions on arrival, which point people at smaller tenants beyond the anchors.
- Works on phones (bottom sheet) and desktop (side panel). Keyboard and screen-reader friendly.

## Run it

```bash
npm ci --ignore-scripts
npm run dev                  # http://localhost:5173
(cd server && npm ci --ignore-scripts && npm start)   # the API on :8081 (plan, events, check-in, report)
```

`npm run build` creates a static production build in `dist/`. The default build is Greenfield Commons.

When the vendored SDK changes, run `npm run vendor-sdk` and then `npm run venue-data`: it rewrites `server/catalogue.json` and the commons rows of `server/data/needs.csv` from the venue, and the same test fails on any drift without it. Till check-in links are printed with `CHECKIN_SECRET=… node server/scripts/checkin-links.js <app-url> --all` (or occupant ids).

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
| `src/venues/commons/` | The venue pack: entries, about copy, promotions, corridors and the data derivation. `src/config/venue.ts` reads it. |
| `src/lib/stores.ts` | Builds the directory from the venue's occupants, plus search |
| `src/lib/steps.ts` | Turns route instructions into human steps: merges bends, names landmarks |
| `src/components/` | `MapLayer` (everything drawn on the map), `Directory`, `RoutePanel`, `EntrancePicker` |
| `src/ui/` | A small UI kit ported from my Campaign Foundry design system and re-themed for Greenfield (tokens in `src/index.css`) |
| `scripts/` | Vendoring and its check; development probes of the venue |
| `Dockerfile`, `deploy/` | The container: the Vite build served by unprivileged nginx |
| `.github/workflows/` | CI (`ci.yml`) and the signed image build (`build-image.yml`) |

Stack: Vite, React 19, TypeScript, Tailwind 4, the vendored wayfind SDK and MapLibre.

## Scope

**Shipped:** routing across three levels from five entry points, a directory with search, step-by-step instructions, store hours, deals, trip planning, step-free routing and "What's nearby".

**Left out on purpose:**
- Live positioning or blue dot (needs hardware or a positioning service)
- Photos
- Analytics
- Kiosk mode
- Voice search

See [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md) for what was tested and the known gaps, and [`docs/BUILD-LOG.md`](docs/BUILD-LOG.md) for how it was built.
