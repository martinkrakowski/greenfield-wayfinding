# Migration to wayfind-sdk and Greenfield Commons

Owner decisions (defaults accepted): five entry points incl. Transit Plaza; store slugs = occupant id without `occ-`; F5 tokens re-signed on occupant ids (old till codes refused); time zone stays app config; Discover grows to ~19 quiet stores, no cap.

# 2b. Migration briefs (save as `docs/briefs/sdk-migration.md` in greenfield-wayfinding)

> In this file "the old SDK" means the commercial indoor-maps SDK the app was built on. Do not write its brand name in new code, comments or docs.

## Index and order

| Id | Title | Size | Depends on |
|---|---|---|---|
| M1 | Vendor the SDK; venue smoke tests | S | SDK S1 |
| M2 | Data-source seam over the old SDK | L | none (parallel with M1) |
| M3 | Commons runtime behind a build flag: adapter, venue pack, data derivation | L | M1, M2 |
| M4 | MapLibre canvas at parity, level switcher | L | M3; SDK S2 (soft) |
| M5 | Multi-floor behaviour: steps, entries, step-free, ranking | M | M4 |
| M6 | Cutover: Commons is the default; server data, check-in tokens, device storage, copy | M | M5 |
| M7 | Remove the old SDK, its keys and the flag | S | M6 deployed and verified |

After M1 to M5 production is unchanged (flag off). After M6 production runs on Greenfield Commons with the old code still present. M7 deletes it.

## Consuming the SDK before it is on npm

**Recommendation: vendor `npm pack` tarballs in `vendor/wayfind-sdk/` and depend on them with `file:` specs.**

| Option | Verdict |
|---|---|
| Git dependency | Rejected. npm cannot install a workspace sub-package from a monorepo URL; it would need a `prepare` build, which `npm ci --ignore-scripts` (CI and Dockerfile) skips; the node alpine build image has no git. |
| `file:` links to a sibling checkout | Rejected for CI. The sibling is not in the CI checkout or the Docker context, and the lockfile would hold paths outside the repo. Fine for local iteration, never committed. |
| Vendored tarballs | Recommended. Works offline with `npm ci --ignore-scripts`; the lockfile pins each tarball by integrity hash; the SBOM lists them; the Docker change is one `COPY`. |

Two safeguards, because the `@wayfind-sdk` scope is a working name and may not be owned on npm:
- `overrides` pin each `@wayfind-sdk/*` to the root dependency.
- A CI check fails if any `@wayfind-sdk/*` lock entry resolves from a registry.

When the SDK publishes, replace the four `file:` specs with versions and delete `vendor/`.

## Ground rules for every M-brief

**Acceptance commands**
```
npm ci --ignore-scripts --no-audit --no-fund
npx oxlint --max-warnings 13
npm test
cp .env.example .env.production && npm run build     # until M7; then plain `npm run build`
(cd server && npm ci --ignore-scripts --no-audit --no-fund && npm test)
docker build -f Dockerfile . && docker build -f server/Dockerfile server
```
M3 to M5 add `VITE_VENUE=commons npm run build`.

**Code rules (SonarCloud-friendly)**
- No `any`; no nested ternaries; functions under cognitive complexity 15; component props typed `Readonly<...>`.
- `globalThis` instead of `window`; `Number.isFinite`; no commented-out code; no duplicated string literals (use constants).
- Every new module has a test file. Pure logic lives outside components so it can be tested in the node environment (vitest includes `src/**/*.test.ts` only).
- No secrets, keys or tokens in code or fixtures.

---

## M1. Vendor the SDK; venue smoke tests

**Goal.** The app installs the SDK from committed tarballs in CI and Docker. No app code uses it yet.

**Files**
- `vendor/wayfind-sdk/wayfind-sdk-{core,fixtures,maplibre,react}-0.0.0.tgz`, `vendor/wayfind-sdk/VENDOR.json` (the SDK's `artifacts/manifest.json`), `vendor/wayfind-sdk/README.md` (how to refresh; MIT code, CC0 venue data).
- `scripts/vendor-sdk.mjs <path-to-sdk>`: runs the SDK's `npm run pack`, copies tarballs and manifest, verifies each sha256. Refuses a manifest with `dirty: true`.
- `scripts/check-vendor.mjs`: asserts every `@wayfind-sdk/*` entry in `package-lock.json` resolves from `file:vendor/`, and each tarball's sha256 equals `VENDOR.json`.
- `package.json`: four `file:vendor/wayfind-sdk/...tgz` dependencies, `maplibre-gl` `^6.21.0` (declared now so npm does not auto-install a different peer), `overrides` for the four packages, scripts `vendor-sdk` and `check:vendor`.
- `package-lock.json`.
- `Dockerfile`: `COPY vendor ./vendor` before `RUN npm ci`.
- `.github/workflows/ci.yml`: `npm run check:vendor` after install.
- `src/venue/commons.ts`: `loadCommons()`, a memoised `parseVenue(greenfieldCommons)`.
- `src/venue/commons.test.ts`.
- `docs/DECISIONS.md`: the consumption decision.

**Named tests**
- `commons venue: parses with no validation issues`
- `commons venue: three levels P1, L1, L2 with ordinals -1, 0, 1`
- `commons venue: 62 occupants, each with ext.greenfield traffic and seven days of hours`
- `commons venue: every edge has costFactor 1` (guards the transfer-time workaround in M3)
- `commons venue: a route from North Entrance to the east anchor changes level; the step-free one uses only elevators`
- `vendor: lockfile resolves every SDK package from vendor/`

**Acceptance.** The ground-rule commands, plus `npm run check:vendor`. The web image builds with no network access to the SDK repository.

**Out of scope.** Any UI or behaviour change. The CLI and adapter packages.

---

## M2. Data-source seam over the old SDK

**Goal.** App logic stops importing the old SDK. One adapter folder owns it. Nothing changes for the visitor.

**The seam (`src/map/types.ts`, no SDK imports)**
```ts
export type PlaceId = string
export type LevelId = string
export type MapPoint = { readonly position: readonly [lng: number, lat: number]; readonly levelId: LevelId }
export type LevelInfo = { readonly id: LevelId; readonly ordinal: number; readonly name: string; readonly shortName: string }
export type Walk = { readonly distanceM: number; readonly transferS: number; readonly levelChanges: number }
export type OccupantInfo = { id: PlaceId; name: string; categories: readonly string[]; description: string; spaceId: PlaceId; levelId: LevelId; tier?: TrafficTier; hours?: WeekHours }
export type RouteFailure = 'no-origin' | 'no-step-free' | 'no-route' | 'failed'
export type RawStep = {
  kind: 'depart' | 'turn' | 'level-change' | 'arrive'
  turn?: 'left' | 'right' | 'back'
  landmark?: string
  connector?: { type: 'stairs' | 'escalator' | 'elevator' | 'ramp'; name?: string; toLevelId: LevelId; direction: 'up' | 'down' }
  distanceM: number; offsetM: number; at: MapPoint; headingDeg?: number; leg: number; ref: number
}
export type WalkRoute = { distanceM: number; transferS: number; stepFree: boolean; levelIds: readonly LevelId[]; legs: number; steps: readonly RawStep[]; native: unknown }
export type RouteAnswer = { ok: true; route: WalkRoute } | { ok: false; reason: RouteFailure }
export interface VenueSource {
  readonly id: string; readonly name: string
  readonly levels: readonly LevelInfo[]; readonly defaultLevelId: LevelId
  occupants(): readonly OccupantInfo[]
  restrooms(): readonly PlaceId[]
  has(id: PlaceId): boolean
  pointOf(id: PlaceId): MapPoint | undefined
  walk(from: PlaceId, to: PlaceId, options?: { stepFree?: boolean }): Walk | undefined
  route(request: { origin: PlaceId; destination: PlaceId; via?: PlaceId; stepFree: boolean }): Promise<RouteAnswer>
}
export type VenueRuntime = { source: VenueSource; MapCanvas: ComponentType<MapCanvasProps> }
```
`offsetM` is metres from the route start across all legs. `ref` and `native` are opaque to everything outside the adapter.

**Files, new**
- `src/map/types.ts`, `src/map/index.ts` (`loadRuntime(): Promise<VenueRuntime>`), `src/map/distance.ts`.
- `src/map/legacy/source.ts`, `src/map/legacy/MapCanvas.tsx` (today's map view plus `MapLayer.tsx`, moved), `src/map/legacy/index.ts`, `src/map/legacy/packages.ts` (the old package names, exported as `LEGACY_PACKAGES`).
- `src/venues/legacy/pack.ts`: entries, corridors, promotions, listings, about copy, the "simulate a visit" picks, time zone, tenant records from `src/data/tenants.json`.
- `src/config/pack.ts`: exports the active pack.
- `src/test/tenants.ts`: venue-neutral test tenants with explicit tiers.
- `src/map/boundary.test.ts`, `src/map/distance.test.ts`.

**Files, changed**
- `src/lib/stores.ts`: `Store` drops `space`; adds `target: PlaceId`, `spaceId?: PlaceId`, `levelId: LevelId`, `slug: string`, `tier?`, `hours?`. `buildDirectory(source)`.
- `src/lib/here.ts`, `loop.ts`, `onTheWay.ts`, `scenic.ts`, `steps.ts`, `useRoute.ts`, `useOnTheWay.ts`, `useScenic.ts`, `src/hooks/useParkedLocation.ts`: take a `VenueSource` and `PlaceId`s.
- `src/config/venue.ts`, `tenants.ts`, `traffic.ts`, `promotions.ts`, `about.ts`: read from the pack. `tenants.ts` gains `registerTenants(records)`; promotions and listings are keyed by store id.
- `src/lib/hours.ts`: `openStatus` and `hoursFor` accept a store (id first, name fallback).
- `src/lib/plan.ts`, `planner.ts`, `usePlanner.ts`, `metrics` call sites in `App.tsx`: use `store.slug`, not `storeSlug(displayName)`.
- `src/App.tsx`, `src/main.tsx`: load the runtime, then render.
- `src/test/fakes.ts`: `fakeSource(table)` replaces `fakeMap`. All `*.test.ts` use `src/test/tenants.ts` names.

**Behaviour rules**
1. No visible change: same strings, same order, same camera.
2. Only `src/map/legacy/**` and `src/index.css` may reference the old SDK.
3. `distanceBetween(source, from, to, options?)` is the one function ranking code calls. It returns **effective metres**: `walk.distanceM + walk.transferS * venue.walkingSpeed`, or `Infinity` when `walk` is undefined. Display code uses `walk` directly: metres from `distanceM`, time as `distanceM / pace + transferS`.
4. The legacy adapter reports one level (`main`), `transferS` 0 and `levelChanges` 0, and moves today's instruction folding out of `steps.ts` into the adapter. `steps.ts` keeps the wording.
5. A scenic route is one `route` call with `via`. The legacy adapter chains two calls internally. An intermediate `arrive` (its `leg` is not the last) becomes "Walk past {via}", and the next leg's `depart` is dropped.
6. `Store.slug` for the legacy pack is `storeSlug(displayName)`, so server contracts are unchanged.
7. Tests no longer depend on the bundled venue's tenant names.

**Named tests**
- `seam: only src/map/legacy imports the old SDK packages`
- `distanceBetween: unreachable is Infinity`
- `distanceBetween: transfer seconds count as metres at the venue walking speed`
- `buildDirectory: one store per occupant, sorted by display name, slug set`
- `tenants: lookups read the registered records, id first then name`
- `routeSteps: an intermediate arrival becomes "Walk past" and the next depart is dropped`
- Every existing test, renamed to the neutral fixtures, still passes.

**Out of scope.** The new SDK, levels in the UI, any data change, server changes.

---

## M3. Commons runtime behind a build flag

**Goal.** `VITE_VENUE=commons` builds a working app on Greenfield Commons: directory, search, routing, hours, tiers, a plain map. The default build is unchanged.

**Files, new**
- `src/map/wayfind/source.ts`: `VenueSource` over `createLocalRouter`.
- `src/map/wayfind/steps.ts`: manoeuvres to `RawStep`.
- `src/map/wayfind/MapCanvas.tsx`: minimal for now: `WayfindProvider`, `VenueMapView` with `BLANK_STYLE` and the bundled worker URL (as `examples/mall` in the SDK), `RouteLayer` with `fit`, click to select.
- `src/map/wayfind/index.ts`.
- `src/venues/commons/pack.ts`, `src/venues/commons/tenant-extras.json`, `src/venues/commons/derive.ts`, `src/venues/commons/data.test.ts`, `src/venues/commons/pack.test.ts`, `src/map/wayfind/source.test.ts`.

**Files, changed**
- `src/map/index.ts`, `src/config/pack.ts`: choose by `import.meta.env.VITE_VENUE` (`commons`, else legacy). Adapters load by dynamic `import()` so only one SDK ships per build.
- `src/vite-env.d.ts`: `VITE_VENUE?: 'legacy' | 'commons'`.
- `server/data/needs.csv`: commons rows appended (the file is keyed by map, so both coexist).
- `package.json`: `"venue-data": "UPDATE_VENUE_DATA=1 vitest run src/venues/commons/data.test.ts"`.
- `.github/workflows/ci.yml`: add the commons build.

**Behaviour rules**
1. One store per occupant. `id` is the occupant id; `slug` is the id without `occ-`; `displayName` is `localize(name, ['en'])`; `target` is the occupant id; `spaceId` and `levelId` come from its first space.
2. `group` from `categories[0]` (`shopping`, `food`, `services`). `category` is `categories[1]`, capitalised, hyphens to spaces.
3. `tier` and `hours` come from `ext.greenfield` at runtime. Hours convert from `{ mon..sun: [open, close] | null }` to the Sunday-first `WeekHours`. No bundled copy of either.
4. `sells` and `description` come from `tenant-extras.json`, keyed by occupant id.
5. `walk` runs one `rank` from the origin against every known place, per `(origin, stepFree)`, and caches it. `transferS` is `durationS − distanceM / venue.walkingSpeedMps` until the vendored SDK has S3.
6. Manoeuvres: `buildManeuvers(leg, venue, { minTurnDeg: 45, minLegM: 4, landmarkRadiusM: 20 })`. `left` and `sharp-left` map to `left`; `right` and `sharp-right` to `right`; `u-turn` to `back`.
7. Failures: `unknown-endpoint` or `endpoint-not-routable` on the origin maps to `no-origin`; `no-accessible-route` to `no-step-free`; `no-route` to `no-route`; anything else to `failed`.
8. `source.id` is `greenfield-commons`; the needs feed is requested with it.
9. `derive.ts` holds pure functions for the catalogue and the needs rows (section 3). The data test compares committed files with derived output, and rewrites them when `UPDATE_VENUE_DATA=1`.

**Named tests**
- `commons source: 62 stores; ids are occupant ids; slug drops the occ- prefix`
- `commons source: group from the first category, label from the second`
- `commons source: tier and hours come from ext.greenfield`
- `commons source: hours are Sunday-first and null means closed`
- `commons source: seven restrooms`
- `commons source: P1-A to Guest Services step-free is longer and has transfer time`
- `commons source: walk is cached per origin and step-free flag`
- `commons source: a via route joins two legs`
- `commons source: no step-free route maps to no-step-free` (use the SDK's Harbour Mall fixture, which has one)
- `commons source: an unknown origin maps to no-origin`
- `commons pack: every entry resolves to a routable place`
- `commons pack: every corridor, promotion and listing id is an occupant id`
- `commons pack: sponsored stores are low tier`
- `commons pack: extras cover every occupant, name no unknown id, give at least three items each`
- `commons pack: each intent fits at least three stores above the need floor`
- `venue data: the commons rows of needs.csv equal the derived rows`

**Out of scope.** Markers, camera parity, level switcher (M4). Level-change wording (M5). `server/catalogue.json`, tokens, storage (M6).

---

## M4. MapLibre canvas at parity, level switcher

**Goal.** The commons build's map does everything the old one did, and the visitor can change level.

**Files**
- `src/map/wayfind/MapCanvas.tsx` (complete), `src/map/wayfind/scene.ts` (pure helpers), `src/map/wayfind/scene.test.ts`.
- `src/lib/level.ts`, `src/lib/level.test.ts`: which level to show.
- `src/components/LevelSwitcher.tsx`.
- `src/map/types.ts`: `MapCanvasProps` gains `levelId` and `onLevelChange`.
- `src/App.tsx`: level state; render the switcher when `source.levels.length > 1`.
- `src/components/MapControls.tsx`: share the right-hand stack.
- `src/index.css`: MapLibre stylesheet, `.wayfind-label`, existing `gf-yah` and `gf-step-dot` classes.

**Behaviour rules: map**
1. Create the map with `maxPitch: 70`, no attribution control, `fadeDuration: 0`, initial bounds `venue.bounds(defaultLevelId)`. No network requests.
2. Theme: `routeColor`, `routeWalkedColor`, `routeCasingColor`, `selectedFill`, `hoverFill` from today's constants.
3. Group colours: `setSpaceState(spaceId, { color })` once per store. Highlight with `{ selected: true }` and clear with `{ selected: false }`. Never clear with `null`: that also removes the group colour.
4. Labels: a function returning the store's display name for store spaces and the space name for restrooms; nothing for spaces under 10 m². CSS: `pointer-events: none`, max width 14ch, two-line clamp.
5. Markers are DOM elements built with `createElement` and `textContent`, never HTML strings. "You are here" and the step dot use `addMarker`, so they hide on other levels.
6. Route: `RouteLayer route={route.native}`, `progressM` from the active step's `offsetM` when "show progress" is on.
7. Camera, all with the panel inset as `padding`:
   - overview: `fitRoute` with the overview bearing, pitch 0;
   - step: `focusManeuver` at `step.ref`, `mode: 'walking'` with `pitchDeg: 68` when walking view is on, else heads-up with pitch 40 or 0;
   - idle at a store: `fitFeatures([spaceId])`, max zoom 19.5;
   - idle otherwise: fit `venue.bounds(levelId)`.
   Keep the 750 ms first-move delay and the 120 ms idle debounce.
8. Hover: with SDK S2, hover only store spaces and set `labelMinZoom` 18. Without S2, ship with hover on everywhere and note it in the QA checklist.

**Behaviour rules: levels**
9. The shown level is App state, passed to the canvas as a controlled value.
10. It follows, in this order of events: the visitor's place when idle; the route's first level when a route appears; the active step's level while stepping (a level-change step shows the level it starts on; the next step shows the new level); the selected store's level when there is no route.
11. A tap on the switcher holds until the next event in rule 10.
12. The switcher lists levels top floor first, by `shortName`, as a labelled group of buttons with `aria-pressed`. It marks the level the visitor is on, the destination's level, and every level the route touches. It hides when the phone sheet is full height, like the other controls.

**Named tests**
- `level: idle follows the visitor's level`
- `level: a new route shows its first level`
- `level: a level-change step shows the level it starts on, the next step the new level`
- `level: a manual choice holds until the next follow event`
- `scene: label text is the store name, the restroom name, or nothing for a kiosk`
- `scene: progress is the active step's offset, null on the overview`
- `scene: overview bearing faces the level centre from an entrance and is 0 from parking`

**Out of scope.** 3D, chevrons, label collision, stacked view (SDK polish briefs). Directory level chips and wording (M5).

---

## M5. Multi-floor behaviour

**Goal.** Routes across levels read correctly, step-free routes use elevators, and every ranking surface is level-aware.

**Files.** `src/lib/steps.ts`, `src/lib/here.ts`, `src/lib/scenic.ts`, `src/lib/useRoute.ts`, `src/lib/useOnTheWay.ts`, `src/App.tsx`, `src/components/RoutePanel.tsx`, `Directory.tsx`, `NearbyDialog.tsx`, `EntrancePicker.tsx`, `AboutDialog.tsx`, `SettingsDialog.tsx`, `src/ui/icons.tsx` (elevator, escalator, stairs), `src/venues/commons/pack.ts`, and tests beside each lib file.

**Behaviour rules**
1. **Entries.** The pack lists five, in this order; the first is the default:

   | Entry id | Label | Detail | Place | Kind |
   |---|---|---|---|---|
   | `north-entrance` | North Entrance | Street level, north side | `op-north-entrance` | entrance |
   | `east-entrance` | East Entrance | Street level, east end | `op-east-entrance` | entrance |
   | `transit-plaza` | Transit Plaza | Bus and tram stop, south side | `op-transit-plaza` | transit |
   | `p1-a` | Parking P1-A | Underground, west | `sp-p1-a` | parking |
   | `p1-b` | Parking P1-B | Underground, south-east | `sp-p1-b` | parking |

   `?e=` accepts exactly these ids. Pickers group them as "Entrances" and "Parking".
2. **Wording.** Start: "Enter from {label}" for an entrance or transit; "Start from {label}" for parking; "Leave {store}" unchanged. Arrival at the entry: "Exit at {label}" or "Back at {label}". For the transit entry, "Back to my car" reads "Back to Transit Plaza"; one helper owns this.
3. **Level-change steps.** `StepKind` gains `elevator`, `escalator`, `stairs`. Text: "Take the {connector name} to {level name} ({shortName})". The route summary adds "via {connector names}".
4. **Level chips.** Store rows, the route header, nearby cards and trip stops show the level's `shortName` when the venue has more than one level.
5. **Step-free.** The toggle sets `stepFree` on the route request. It also applies to every `walk` used for nearby, alternatives, Discover distances, the loop, "on your way" and scenic, so a quoted walk is one the visitor can take. `no-step-free` shows the existing "No step-free route" message. "On your way" drops the asynchronous path check: a candidate needs a defined step-free `walk` on both legs.
6. **Ranking** uses `distanceBetween` (effective metres) everywhere. `NEED_PENALTY_K`, `MAX_DETOUR_M`, `FEATURED_RADIUS_M`, `MIN_SCENIC_EXTRA_M` and the loop budget keep their values.
7. **Scenic.** A corridor store qualifies only if routing through it adds no level change over the direct route.
8. **Nearest restroom** is the smallest effective distance, so a same-level restroom beats a nearer one a floor away.
9. Walking time everywhere is `distanceM / pace + transferS`.

**Named tests**
- `steps: an elevator step names the connector and the level`
- `steps: a route from P1 to L2 by one elevator has one level-change step`
- `here: start and arrival wording follow the entry kind`
- `here: the nearest restroom prefers the same level over a shorter walk a floor away`
- `nearby: with step-free on, distances use the step-free walk`
- `onTheWay: a candidate with no step-free walk on either leg is skipped`
- `scenic: a corridor that adds a level change is not offered`
- `walk time: transfer seconds are added to walking time at the chosen pace`
- `urlEntry: an old-venue entry id is ignored`

**Out of scope.** Planner prompt changes for levels, grouping trip stops by level, avoiding specific connector types.

---

## M6. Cutover

**Goal.** The default build runs on Greenfield Commons. Server data, check-in tokens and device storage match it. Old-venue leftovers on a device or a printed code fail safely.

**Files, client**
- `src/config/pack.ts`, `src/map/index.ts`: commons is the default; `VITE_VENUE=legacy` still builds the old venue until M7.
- `src/lib/storageEpoch.ts` and test; called in `src/main.tsx` before the first render.
- `src/lib/checkin.ts`, `src/hooks/useCheckin.ts`, `src/components/DealsDialog.tsx`: the token payload and the remembered check-in are a store id.
- `index.html`, `src/components/MapBrand.tsx`, `LoadScreens.tsx`, `FarewellDialog.tsx`, `Directory.tsx`: venue name from `source.name`.
- `src/venues/commons/pack.ts`: about copy (three levels, hours, washrooms on every level, guest services place `occ-guest-services`).

**Files, server**
- `server/catalogue.json` (derived), `server/data/needs.csv` (commons rows only).
- `server/lib/catalogue.js`: entries `{ id, slug, name, sells, traffic }`, `BY_ID`; delete `storeSlug`.
- `server/lib/checkin.js`, `server/routes/redeem.js`, `server/scripts/checkin-links.js`.
- `server/routes/plan.js`: venue name and the example slugs in the prompt.
- `server/test/*.js`.
- Delete `scripts/build-catalogue.mjs` and the `catalogue` script; `npm run venue-data` replaces them.

**Files, docs.** `README.md`, `docs/QA-CHECKLIST.md` (rewritten from the verification plan), `docs/DECISIONS.md`.

**Behaviour rules**
1. **Storage epoch.** `greenfield.venue` holds the venue id. When it differs from `source.id`, remove `greenfield.trips`, `greenfield.visited`, `greenfield.loopExposure`, `greenfield.parkedAt`, `greenfield.checkin`, `greenfield.intent` and `greenfield.metrics`, then write the new id. Keep `greenfield.sid`, `greenfield.variant` and `greenfield.demoSettings`: a device stays in its measurement group.
2. **Check-in tokens.** The signed payload is the occupant id. The server looks it up in `BY_ID`; an unknown payload is `403 invalid-token`, which refuses every old-venue code. The response is `{ ok, id, store: <display name>, status }`. The stored record keeps `store: slug`. `checkin-links.js` takes occupant ids, or `--all`.
3. **Catalogue test.** `src/venues/commons/data.test.ts` now also asserts `server/catalogue.json` equals the derived catalogue. The server test checks only internal consistency (unique slugs; every needs row id is in the catalogue), because the server job has no access to the SDK.
4. The API's limits already fit: slugs match `/^[a-z0-9-]{1,64}$/` (the longest is 53) and the map id matches the needs route's pattern.
5. **Deploy.** Promote the web and api images together: slugs and the token format change in both. The API holds events in memory, so the report restarts from zero. Record the cutover date in `docs/DECISIONS.md`.

**Named tests**
- `storage epoch: a venue change clears trips, visits, exposure, parked spot, check-in, intent and queued events`
- `storage epoch: session id, variant and settings survive`
- `storage epoch: a second run changes nothing`
- `checkin: the coupon check uses the store id in the token`
- Server: `redeem: a token for a catalogue id is accepted and answers with the display name`
- Server: `redeem: a token signed for an old-venue store name is refused`
- Server: `catalogue: slugs are unique and match the events pattern`
- Server: `needs: every row belongs to greenfield-commons and to a catalogue id`
- Server: `plan: the prompt lists commons slugs and marks low-traffic stores quiet`
- `venue data: server/catalogue.json equals the derived catalogue`

**Acceptance.** Ground-rule commands, then the browser verification plan against the default build with the API running.

**Out of scope.** Deleting old code (M7). A per-level planner. Persisting server events.

---

## M7. Remove the old SDK, its keys and the flag

**Goal.** No old-SDK code, package, key or mention remains outside historical docs.

**Files**
- Delete `src/map/legacy/`, `src/venues/legacy/`, `src/data/tenants.json`, `scripts/probe-map.mjs`, `scripts/probe-doors.mjs`, `scripts/probe-routes.mjs`.
- Add `scripts/probe-venue.mjs` (prints entries, levels and a sample route with `core` and `fixtures`; no keys).
- `src/config/pack.ts`, `src/map/index.ts`: remove the flag. Keep the dynamic import so MapLibre stays in its own chunk.
- `package.json`, `package-lock.json`: remove both old-SDK packages.
- `.env.example`: delete (no `VITE_*` variable remains). `src/vite-env.d.ts`: remove the three old-SDK variables and `VITE_VENUE`.
- `Dockerfile`: remove the `cp .env.example .env.production` step and the key comments.
- `.github/workflows/ci.yml`: remove the `cp` and the second build.
- `src/index.css`: remove the old stylesheet import.
- `src/map/boundary.test.ts`: becomes `no old-SDK package in package.json or the lockfile`.
- `README.md`, `docs/DECISIONS.md`: current stack only.

**Behaviour rules**
1. `npm run build` works with no env file.
2. The keys in `.env.example` were the vendor's published demo keys, so nothing needs rotating; they remain in git history. If a real key was ever used locally, revoke it with the vendor. Delete the local `.env.local`.
3. Historical files (`docs/BUILD-LOG.md`, older briefs, earlier `DECISIONS.md` entries) are left as written.

**Acceptance**
```
npm run build                                   # no .env file present
OLD=<old scope, typed in the shell, not saved>  # then:
git grep -il "$OLD" -- . ':!docs' ; test $? -eq 1
grep -ril "$OLD" dist ; test $? -eq 1
grep -c "VITE_" dist/assets/*.js                # 0
```
Plus the ground-rule commands and one pass of the browser verification plan.

**Out of scope.** Rewriting git history. Moving to published SDK versions.

---

# 3. Data mapping

| App concept | Today | After migration |
|---|---|---|
| Map key (needs feed, CSV `map` column) | Hosted map id | `greenfield-commons` (`venue.meta.id`) |
| Store id | Location-profile id `loc_…` | Occupant id `occ-…` |
| Store slug (events, planner, report) | Derived from the display name | Occupant id without `occ-` |
| Route target | Space or door object | `PlaceId`: occupant id, restroom space id, or entry place |
| Group | Regex over category names | `categories[0]`: shopping, food, services |
| Category | Most specific profile category | `categories[1]`, humanised |
| Traffic tier | `src/data/tenants.json` | `ext.greenfield.traffic`, read at runtime |
| Hours | `src/data/tenants.json` | `ext.greenfield.hours`, read at runtime; mall hours stay the fallback |
| Bundled need score | Per record | From tier: low 0.9, medium 0.5, high 0.1 (unchanged) |
| Live need score | `needs.csv` by map and store id | Same file and API, rows re-keyed |
| `sells`, description | `tenants.json` | `src/venues/commons/tenant-extras.json`, hand-written, keyed by occupant id |
| Sponsored, promos, listings | Keyed by display name | Keyed by occupant id, in the commons pack |
| Scenic corridors | Five store ids | Occupant ids in the commons pack |
| Parking entrances | Three door ids | Five entries (M5 table) |
| Check-in token payload | Store display name | Occupant id |
| Server catalogue | `{ slug, name, sells, traffic }` | `{ id, slug, name, sells, traffic }` |

**Venue facts that shape the data.** 62 occupants, 31 per shopping level, none on P1. 23 are low traffic; four of those are services, which Discover, the loop and "on your way" already exclude, leaving 19. Bramble Bakehouse, Glasshouse Plants and Pageturner Comics are closed on Mondays. The retail hours pattern equals today's mall hours.

**Tenant extras.** One entry per occupant: `{ "sells": [...], "description": "" }`. Start from defaults by second category, then hand-edit:

| Category | Default items |
|---|---|
| apparel | clothing, jackets, jeans, accessories |
| home | home decor, kitchenware, gifts |
| accessories | jewellery, watches, gifts |
| toys | toys, games, puzzles, kids gifts |
| beauty | beauty, skincare, makeup, gifts |
| electronics | electronics, headphones, chargers, phone accessories |
| books | books, magazines, stationery, greeting cards |
| grocery | groceries, snacks, drinks, fresh produce |
| pets | pet food, pet toys, pet supplies |
| bakery, cafe | coffee, pastries, breakfast, snacks |
| dessert | ice cream, dessert, sweets, treats |
| restaurant, fast-food | lunch, dinner, quick bite, vegetarian |
| pharmacy | pharmacy, prescriptions, vitamins, first aid, toiletries |
| other services | the service itself, in two or three phrasings |

Hand-edit the stores whose name says more than the category (candles, soap, florist, plants, fabrics, pens, comics, records, video games, bridal, shoe repair and keys, phone cases, charms, pizza, burgers, dumplings, curry, noodles, salads, waffles, pretzels, juice). The intents match on `gift`, `jewel`, `candle`, `beauty`, `toy`, `craft`, `candy`, `sweets`; a test requires at least three fits each.

**Promotions and corridors (proposed; all new copy).**

| Role | Occupant |
|---|---|
| Sponsored, Saturday event | `occ-wren-nest-jewellers` |
| Sponsored, offer on two weekdays | `occ-tallow-sage` |
| Sponsored, offer until 11:00 | `occ-fresh-press-juice` |
| Sunday event, not sponsored | `occ-lark-stitch-fabrics` |
| Offer with an end date | `occ-quill-ink-stationers` |
| Always-on offer | `occ-cocoa-cart` |
| Friday event | `occ-noodle-lantern` |
| Coupons | `occ-cinder-vinyl`, `occ-greenbowl-salads`, `occ-lumen-lighting` |
| Scenic corridors, L1 | `occ-quill-ink-stationers`, `occ-tidepool-pets`, `occ-lucky-charm-cart`, `occ-mossgate-gifts` |
| Scenic corridors, L2 | `occ-cinder-vinyl`, `occ-tallow-sage`, `occ-pageturner-comics`, `occ-petal-press` |

Every sponsored store above is low tier, as the placement rule requires. By my estimate the L1 corridors add 8 to 35 s on common L1 routes, inside the 60 s cap; the L2 picks are unchecked.

**Derived server files.**
- `server/catalogue.json`: one entry per occupant in venue order, `sells` from the extras, `traffic` from the venue.
- `server/data/needs.csv`: header unchanged; one row per occupant, `greenfield-commons,<occupant id>,…`, with the current demo triples by tier: low `700,-0.15,5`; medium `2500,0.0,14`; high `5000,0.12,30`. A real feed replaces the file without code changes.

**Regeneration.** `npm run venue-data` runs `src/venues/commons/data.test.ts` with `UPDATE_VENUE_DATA=1`, which rewrites both server files from the vendored fixture and the extras. Without the variable the same test fails on any drift. Run it after every `npm run vendor-sdk`. It is a vitest test, not a standalone script, because the derivation is TypeScript shared with the app and the server CI job cannot see the SDK; the SDK's own fixtures use the same pattern.

**Check-in links.** `CHECKIN_SECRET=… node server/scripts/checkin-links.js <app-url> occ-cinder-vinyl …` or `--all`. Reprint every till code at cutover.

---

# 4. Browser verification plan

Run the default build with the API (`npm run dev` plus `server`), once at 390 × 844 and once on desktop. Use `?at=14:00&day=1` (Monday 2 pm) unless stated. Keep the network and console panels open.

**Load**
- No request leaves the origin except `/api/*`. No tile, font or sprite requests. Console is clean.
- Title, brand, loading screen and About say Greenfield Commons, three levels.
- Record the gzipped bundle size against the 1.0 MB noted in the old QA checklist.

**Entrances**
- The picker lists three entrances and two parking zones. Default is North Entrance on L1.
- Each of the five: the "You are here" marker sits at it, and the map shows its level (P1 for parking).
- `?e=p1-a` starts at Parking P1-A with the sheet at half height. `?e=south` is ignored.
- Reload keeps the chosen entry. Changing the default in settings clears the saved one.

**Level switching**
- The switcher shows L2, L1, P1. A tap changes the map, labels and markers; the marker hides off its level.
- Select an L2 store from L1: the switcher marks L1 (you), L2 (destination) and the route's levels.
- Step through a cross-level route: the level changes on the step after the level-change step. A manual tap holds until the next step.
- Clicking the map selects only stores on the shown level.
- Anchor names fit their rows and labels without breaking the layout.

**Routing and step-free** (expected connectors, to confirm)

| From → to | Default | Step-free |
|---|---|---|
| Parking P1-A → Guest Services | West Stairs, about 79 m | Atrium Elevator, about 127 m |
| North Entrance → Larkspur & Hale | East Stairs | East Elevator |
| East Entrance → Tallow & Sage Soap Works | Atrium Escalator (up) | Atrium Elevator |
| Spice Route Curry House → Parking P1-A | Escalator down, then West Stairs | Atrium Elevator, one step from L2 to P1 |
| Transit Plaza → Aldermoor & Fenwick | No level change, about 102 m | Same |

- Each level change is one step naming the connector and the level, with the right icon.
- Toggling step-free re-routes, and the time and distance change.
- Progress greys the walked part across levels. Walking view tilts to 68 degrees.
- With reduced motion set in the OS, camera moves are instant.

**Level-aware ranking**
- Arrive at Larkspur & Hale: the nearest restroom offered is the L2 east one, not the L1 family restroom.
- "What's nearby" on L2 lists L2 stores first, each with a level chip.
- With step-free on from P1-A, quoted walk times match the step-free route's time.

**Hours**
- Bramble Bakehouse, Glasshouse Plants and Pageturner Comics show the closed gate with open alternatives. "Navigate anyway" routes; reselecting shows the gate again.
- The until-11:00 offer is hidden at 14:00 and shown at `?at=09:00`.

**Trip flow**
- Plan a trip (on-device and AI) with stops on both levels and "back to my car" from P1-A. Accept; each arrival shows "Stop N of M done" with nearby stores; Continue goes on.
- Back out of a leg: the Resume banner appears and works. Skip a closed stop.
- "Just browsing": the loop card appears, starts, and its stops are quiet, open stores.
- "On your way" offers one quiet store on a route overview and adds it as a stop.
- Scenic appears only when it adds under a minute and no level change.
- Search "candles", "toys" and "pizza": each finds stores by what they sell.

**Farewell card**
- Finish a trip at the car: the card shows the stops done and the places visited. Closing returns to the directory at the entry.
- From Transit Plaza, the return wording names the plaza, not a car.

**Holdout**
- Settings → Measurement group → holdout: no Discover, no loop card, no "on your way", no scenic offer; nearby is ordered by walk alone; the planner has no quiet bias. Routing, hours and check-in still work.
- Set it back to automatic and `localStorage['greenfield.variant'] = 'holdout'`: same experience, and events post with `variant: "holdout"` and are not marked forced.
- `/api/events/summary` counts the session under the right group.

**Storage epoch**
- Before first load of the new build, seed old-shape `greenfield.trips`, `greenfield.visited`, `greenfield.parkedAt`, and note `greenfield.sid` and `greenfield.variant`. After load the first three are gone, the last two unchanged, and nothing errors.

**F5, F7, F8**
- A link from `checkin-links.js` for `occ-cinder-vinyl` opens Deals with the coupon redeemed. A second scan the same day says already redeemed.
- A link signed for an old-venue store name shows the invalid message; the API answers 403.
- `/report` with the secret lists Commons tenants, the 23 quiet ones every week, with impressions, taps, arrivals and verified arrivals after the steps above.

**After M7.** Repeat Load, one route and the trip flow on the built image (`docker run`, port 8080).

---

