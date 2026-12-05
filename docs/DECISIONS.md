# Decision log

Each decision, newest last: what was decided, why, and what was rejected.

| # | Date | Decision | Why | Rejected alternative |
|---|---|---|---|---|
| D1 | 2026-12-04 | Build a client-side web app with **Vite + React + TypeScript** and the Mappedin React SDK v6 | One screen, no server, no SEO needs; the map renders only in the browser (WebGL). The smallest stack that fits | Next.js: server rendering and routing add setup for no gain. Worth it later for multi-property routes, SEO and a server-side token exchange |
| D2 | 2026-12-04 | **Don't build on Hexagen Monaco**; mention it in the presentation as a deliberate choice | Architecture enforcement doesn't pay off in a 2-day, single-page slice, and it would pull attention from the customer's problem. An independent second-model review agreed | Scaffolding the app with Hexagen to showcase it |
| D3 | 2026-12-04 | **Use Mappedin's public "Mall Demo – Consumer" map** | It has realistic tenant names and categories, and all 24 places route | "Mall Demo – Facility": it has a tagged Parking point, but its tenants are named "Store 110" etc., which makes a lifeless directory |
| D4 | 2026-12-04 | **Define 3 parking entrances in a per-property config** (`src/config/venue.ts`), mapped from exterior door IDs | The demo map has no tagged parking. Config is where per-property settings belong | Inventing a parking point on the map. Open customer question: who tags entrances on Greenfield's real maps? |
| D5 | 2026-12-04 | Provide **both a directory and search**, with the directory as the main way in | First-time visitors often don't know store names. Browsing also surfaces smaller tenants next to the anchors | Search only |
| D6 | 2026-12-04 | **Build the directory from the map's own location profiles** | The tenant list has a single source of truth and stays correct when the map is updated | A hand-maintained store list |
| D7 | 2026-12-04 | **Leave voice search out of scope**; list it as a "next" idea | Patchy Safari/iOS support and mall noise put the demo at risk for little gain. Reading steps aloud is the stronger accessibility feature later | Speech-to-text in the search field |
| D8 | 2026-12-04 | **Credentials in environment variables** (`.env.local` locally, Vercel env vars when deployed, `.env.example` committed) | Keeps values out of git. A browser-bundled key is public either way, so production needs a server-side token exchange | GitHub Secrets alone: they only reach builds that run in GitHub Actions |
| D9 | 2026-12-04 | **Reuse the Campaign Foundry design system, re-skinned**: same token architecture and primitives, but Greenfield green, light-first, consumer type and 44 px tap targets | Reuses proven, contrast-checked tokens. The original's Adobe blue, dark "Firefly" theme and console density don't suit a shopper app | Using it as-is; tokens only |
| D10 | 2026-12-04 | **Post-process SDK instructions into human steps**: merge slight bends and short jogs, and name the nearest store within 20 m | Raw output is noisy ("slight left 1 m, right 2 m…"), and the SDK has no landmark field | Showing the raw instructions |
| D11 | 2026-12-04 | **Heads-up camera in step mode**: the map faces the direction you walk in to each step, tilted 40°; the overview stays north-up | With north-up, "turn right" appeared as a turn to the screen's left when the entrance sat at the top of the map | Always north-up |
| D12 | 2026-12-04 | **The camera refits on resize and rotation** | Opening DevTools or rotating a phone left the mall clipped | Framing only on load |
| D13 | 2026-12-04 | Include a **step-free toggle** and **"Also nearby"** on arrival | Step-free is one SDK option and matters to a mall operator. "Also nearby" addresses the stated anchor-traffic pain | Leaving both for later |
| D14 | 2026-12-04 | **Git workflow:** no commits on `main` (the first 4 commits predate the rule and stay); readable feature branches merged by PR; nothing pushed until approved; no AI co-author lines | Every change gets reviewed | Committing to main |
| D15 | 2026-12-04 | **PR format:** What, Proof, Hard to undo, Assumptions, Challenge this. No section left blank | Makes the risks explicit for review | — |
| D16 | 2026-12-04 | **Deploy with GitHub Actions to GHCR, then Flux to k3s**: staging on solstice, production on Oracle Cloud (OCI). No Vercel | The same GitOps platform as every other project: signed images, promotion by pull request, staging mirroring production | Vercel: a second hosting stack outside the platform's policies |
| D17 | 2026-12-04 | **Record every decision in `docs/`**, and review doc changes before they are committed | Keeps the record of why things are the way they are | Decisions living only in chat or commit messages |
| D18 | 2026-12-04 | **Public GitHub repo** `martinkrakowski/greenfield-wayfinding` | Reviewers can read the code and its history | A private repo shared with reviewers |
| D19 | 2026-12-04 | **GitHub-hosted runners** for CI and image builds | The repo is public, so a fork's pull request must never run on a self-hosted machine. The solstice runners stay reserved for private repos | The platform template's self-hosted solstice runner |
| D20 | 2026-12-04 | **The platform's static-site pattern**: unprivileged, read-only nginx; restricted Pod Security; default-deny networking; Traefik only; image pinned by digest and promoted by platform pull request | It matches the other static sites (hexagen-site, krakowski-cloud), so nothing new needs to be reviewed or operated | A bespoke deployment |

## Open questions for the customer

1. Who owns and maintains entrance and tenant data on Greenfield's real maps (D4, D6)?
2. Which landmarks do visitors actually navigate by: fountains, anchors, escalators (D10)?
3. What does success look like in numbers: fewer complaints, longer visits, foot traffic spreading to smaller tenants?
