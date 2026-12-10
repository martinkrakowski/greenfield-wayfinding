# Implementation briefs: post-mortem review

Written by Fable on 2026-12-10, from an adversarial, read-only review of main `9966160`. Nothing was run.

Line numbers refer to that commit and will shift as packages land, so re-locate code by symbol name.

Three facts every brief relies on:
- `?at=14:00&day=1` is Monday 2 pm mall time. Vanessa's Craft Store is closed on Mondays, and Pancake Stack closes at 15:00.
- There is no client test runner yet; BF2 adds vitest. Server tests live in `server/test/`.
- `server/lib/catalogue.js` says `catalogue.json` is generated, but no generator exists.

## Index

| Id | Title | Size | Depends on |
|---|---|---|---|
| BF1 | Trip integrity | M | none |
| BF2 | Recommendation correctness (adds vitest) | L | none; do BF4 after it |
| BF3 | Honesty and disclosure | M | BF2 (vitest, local-day helper) |
| BF4 | Tier data model | M | BF2 (tests to protect the refactor) |
| F1 | Measurement pipeline with holdout | M | BF1, BF2 |
| F2 | Tenant-need score | M | BF4, F1 |
| F3 | "On your way" stop | M | BF1, BF2 |
| F4 | Quiet-corridor routing | M | F1, F2 |
| F5 | Redeemable check-in | M | F1 |
| F6 | Need-weighted placements | S | BF2, BF3, F2 |
| F7 | Entry QR per entrance | S | BF1 (owns resume), BF2 (walk times) |
| F8 | Loop rotation and leasing dashboard | M | BF2, F1, F2 |

**Order.** BF1 and BF2 can run in parallel, then BF3 and BF4, then F1, then F2, F3 and F7, then F6, F5, F4 and F8.

BF1 and BF2 both touch `src/App.tsx`: BF1 changes the callbacks (`pick`, `select`, `close`, `arrive`, `continueTrip`), and BF2 changes the memos (`nearbyFromHere`, `browseLoop`).

---

## BF1. Trip integrity (findings 3, 4, 5)

**Goal.** An active trip survives the app's own nudges, a closed stop and backing out of a leg. It ends only when the shopper finishes or explicitly ends it.

**Scope.**
- `src/App.tsx`: the closed gate (`goAnywayId`), `pick`, `select`, `close`, `continueTrip`, the Directory, DealsDialog and MapLayer props, and the NearbyDialog `onGo`.
- `src/lib/trips.ts` (`isTripTarget`, `firstPendingStore`).
- `src/lib/plan.ts` (`TripStop`).
- `src/components/RoutePanel.tsx` (`ClosedGate`, `ClosedGateInfo`).
- `src/components/Directory.tsx` (props, `ListTop`).

**Work order.**
1. Add a `detour` callback in `App.tsx`: when a trip is active it calls `pick` and leaves the trip alone; otherwise it calls `select`.
2. Pass `detour` as the Directory's `onSelect`, DealsDialog's `onGo`, the closed gate's `onPickAlternative`, and MapLayer's `onSelectStore`.
3. Add `skipStop` to the closed gate: mark the current stop done with `skipped: true` (an optional field on `TripStop`, accepted by `validStop`), then call `continueTrip`. Show "Skip this stop" only when on a trip.
4. Clear `goAnywayId` inside `pick`.
5. Add a "Resume trip" banner to the Directory, shown when a trip is active and nothing is selected. It shows "Stop 2 of 4 · Next: X" from `tripStripFor`, a Resume button that calls `continueTrip`, and an "End trip" button that calls `finishTrip(activeTrip, 'abandoned')`.
6. `ArrivedBanner`'s back-to-car keeps using `select`.

**Acceptance (browser, `?at=14:00&day=1`).**
- Start the loop, tap a Discover card mid-trip, arrive: the card reads "Stop N of M done" and Continue goes to the next loop stop.
- Plan a trip including Vanessa's Craft Store with Opening hours off, then turn them on: the gate shows "Skip this stop", and skipping routes to the next stop.
- "Navigate anyway" to a closed store, close, reselect it: the gate appears again.
- Back out of a leg: the Resume banner shows, and Resume routes to the pending stop.
- My planned trips shows no "abandoned" trip after any of these.

**Out of scope.** Resuming after a reload; reordering stops.

**Size.** M.

---

## BF2. Recommendation correctness (findings 6, 7, 8, 9, 12, 14)

**Goal.** Every suggestion is open, reachable, relevant, fairly rotated and shows its walk time. Add vitest to pin the logic down.

**Scope.**
- `src/lib/here.ts` (`nearbyStores`, `alternativesTo`), `src/lib/loop.ts`, `src/lib/discover.ts`.
- `src/config/traffic.ts` (`TIER_PENALTY_M`), `src/config/promotions.ts` (`FEATURED_RADIUS_M`).
- `src/App.tsx` memos, `src/hooks/useParkedLocation.ts`, `src/components/LoopCard.tsx`, and `DiscoverStrip` in `src/components/Directory.tsx`.
- `package.json`.

**Work order.**
1. Add `vitest` and a `test` script. Tests use a fake `mapData` whose `getDistance` reads a lookup table.
2. `nearbyStores`: take an `isOpen` argument and filter on it. Pin a sponsored store only when its tier is low. Pass `isOpen` from `App.tsx`.
3. `alternativesTo`: apply `FEATURED_RADIUS_M` to the pin, and prefer stores sharing a `sells` item or `category` with the closed store before falling back to the group.
4. `buildLoop`: take an `exclude` id (the current store) and a `seed` (the local day). Rotate the starting candidate among the nearest three by seed.
5. In `LoopCard`, show "No loop available right now" instead of returning null.
6. `discoverStores`: add a `mallDay(now)` helper in `src/lib/hours.ts` built on `mallClock`. Rotate over the full eligible list, then filter to open stores. Accept an optional `distanceOf`; the strip shows "3 min walk".
7. Document and test `TIER_PENALTY_M`, including that a low store within 40 m outranks a high store next door.
8. In `useParkedLocation`, replace the `find(...)!` with a fallback to the first entrance whose door exists. Show a notice when none does.

**Acceptance (unit tests).**
- `here.test.ts`:
  - "nearby excludes closed stores"
  - "sponsored pin requires low tier"
  - "alternative pin respects radius"
  - "alternatives prefer the same category"
- `loop.test.ts`:
  - "excludes the current store"
  - "respects the budget including the return"
  - "different seeds give different first stops"
  - "never exceeds MAX_STOPS"
- `discover.test.ts`:
  - "rotation changes at mall midnight, not UTC midnight"
  - "a closed store keeps its turn"
  - "errand returns the minimal set" (after BF3)

**Acceptance (browser, `?at=14:00&day=1`).** Arrive next to Vanessa's Craft Store: it is not in "What's nearby". Discover cards show walk times.

**Out of scope.** Real traffic data (BF4, F2); changes to the loop's UI beyond the empty state.

**Size.** L.

---

## BF3. Honesty and disclosure (findings 10, 11, 13)

**Goal.** No false urgency and no unlabelled steering, and the app says what it dropped.

**Scope.**
- `src/config/promotions.ts`, `src/components/Promo.tsx`, `src/components/DealsDialog.tsx`.
- `DiscoverStrip` in `src/components/Directory.tsx`.
- `src/hooks/useIntent.ts`, `src/config/intents.ts`, `src/lib/discover.ts`.
- `src/lib/planner.ts`, `src/lib/usePlanner.ts`, `src/components/PlanSheet.tsx`.

**Work order.**
1. Give `Promo` and `Listing` optional `days`, `from` and `until` (`HH:MM`, mall-local) and `starts` and `ends` (ISO dates). Add `activeAt(promo, now)`. `PromoLine` takes `now` and renders nothing when the promo is inactive. Generate the "Today only" and "Ends Sunday" text from these fields and delete the free-text `ends`.
2. Change the Discover header to "Suggested by Greenfield", with an info button that opens one line: "Greenfield highlights smaller local shops. Stores don't pay to appear here."
3. In `PlanSheet`, show a "Suggested by Greenfield" tag on stops where a quieter store was chosen among equal fits. `planOnDevice` returns `suggested: true` per stop. For AI plans, flag any low-tier stop.
4. `useIntent`: accept `now` and return `undefined` once the 4-hour limit has passed, so it expires live.
5. Quick errand: replace `hideDiscover` with `discoverLimit: 1`, showing the nearest open quiet store (using BF2's `distanceOf`).
6. Planner: return `dropped: string[]` for needs beyond `MAX_STOPS` and for stops removed as closed. Show them in the notice: "Left out: X (closed), Y (5-stop limit)".

**Acceptance (browser, `?at=14:00&day=1`).**
- Lyn's Bakery's cookie offer is not shown at 14:00 and is shown at `?at=09:00`.
- The bracelet workshop line appears only on `day=6`.
- Quick errand leaves one card.
- Plan with seven needs: the notice lists two as left out.

**Acceptance (unit tests).**
- "promo inactive outside its window"
- "intent expires after TTL without a reload"
- "planner reports dropped stops"

**Out of scope.** Legal review of the wording; restyling the Sponsored tag.

**Size.** M.

---

## BF4. Tier data model (finding 2)

**Goal.** One source of truth for traffic, keyed by Mappedin store id and by property, with the server catalogue generated from it and checked.

**Scope.**
- `src/config/traffic.ts`, `src/config/tenants.ts`, `src/config/venue.ts`.
- Every caller of `trafficTier` and `trafficRank`: `here.ts`, `loop.ts`, `discover.ts`, `planner.ts` and `App.tsx`.
- `server/catalogue.json`, `server/lib/catalogue.js`, `server/test/catalogue.test.js`, `scripts/`.

**Work order.**
1. Run `scripts/probe-map.mjs` to list the location-profile ids for the demo map.
2. Create `src/data/tenants.json`: one record per store with `id`, `name`, `sells`, `hours` and `need: { tier, score (0 to 1), asOf, source }`. Nest the records under the map id.
3. Make `traffic.ts` and `tenants.ts` thin readers. `trafficTier(store)` takes a `Store` and looks it up by `id`, falling back to the name with a dev `console.warn`.
4. Add `needScore(store)`. For now the tiers map to 0.9, 0.5 and 0.1.
5. Add `scripts/build-catalogue.mjs` to write `server/catalogue.json` from the same file, and an `npm run catalogue` script.
6. Extend the server test so it fails if the generated output differs from the committed file.
7. Add a client test that every store in the fixture resolves by id.

**Acceptance.**
- Renaming a store's `name` leaves the rankings unchanged (test: "tier lookup is by id").
- The server test fails when one copy is edited by hand.
- In the browser, Discover and the loop are identical to before.

**Out of scope.** Fetching scores from an API (F2); a second mall's data.

**Size.** M.

**Needs from Greenfield.** Map ids for the other two properties, and who owns tenant records.

---

## F1. Measurement pipeline with holdout (finding 1)

**Goal.** Show the lift caused by nudges, replacing the raw share.

**Scope.** `src/lib/metrics.ts` (rewrite), the arrival and loop-start counters in `App.tsx`, the Discover tap in `Directory.tsx`, Insights in `SettingsDialog.tsx`, a new `server/routes/events.js`, and `server/index.js`.

**Work order.**
1. Create an anonymous session id and assign a variant: 10% `holdout`, the rest `nudged`, stable per device. A Demo setting can force either.
2. In the holdout, Discover, the loop, the nearby tier weighting and the planner's quiet bias are all off.
3. Record a `source` on every selection: `discover`, `loop`, `nearby`, `sponsored`, `deals`, `planner`, `search`, `map`. Carry it through to the arrival.
4. Add `POST /api/events`: batched, rate-limited, validated against a schema, with no free text.
5. Insights shows the quiet-arrival share per variant, the difference with a confidence interval, and arrivals by source, with loop arrivals separate.
6. Add loop-completed and trip-abandoned events.

**Acceptance.**
- Unit tests:
  - "variant is stable per device"
  - "arrival carries the selecting surface"
  - "lift is nudged share minus holdout share"
- Browser: force holdout and Discover is hidden. Tap Discover and arrive: Insights shows one arrival under `discover`.

**Out of scope.** Indoor positioning; a data warehouse.

**Size.** M.

**Needs from Greenfield.** Door-counter or Wi-Fi ground truth, consent wording, and the holdout percentage.

---

## F2. Tenant-need score

**Goal.** Rank by which tenants are at risk, from Greenfield's data, refreshed weekly per mall.

**Scope.** `src/data/tenants.json` and `needScore` (from BF4), a new `server/routes/needs.js`, and the callers in `here.ts`, `discover.ts` and `loop.ts`.

**Work order.**
1. Define the input CSV: store id, weekly footfall, sales trend, months to lease expiry.
2. Write a scoring function with documented weights that outputs 0 to 1 and a reason.
3. Add `GET /api/needs?map=` with caching. The client falls back to the bundled file.
4. Replace the tier penalty with `distance + (1 - score) * K`.
5. Loop and Discover eligibility becomes `score >= threshold`.

**Acceptance.**
- Unit tests:
  - "an expiring lease raises the score"
  - "a missing input falls back to the bundled tier"
  - "a recovered store drops out of Discover"
- Browser: swap the fixture and Discover changes without a rebuild.

**Out of scope.** Ingest automation.

**Size.** M.

**Needs from Greenfield.** The data feed, the weights, and a named owner for the score.

---

## F3. "On your way" stop

**Goal.** Reach task-focused shoppers before they arrive.

**Scope.** The route memo in `App.tsx`, `RoutePanel.tsx`, and a new `src/lib/onTheWay.ts`.

**Work order.**
1. For open stores with a high need score, compute the detour: distance(origin, store) + distance(store, destination) − the direct distance.
2. Pick the best one under `MAX_DETOUR_M` (start at 40 m).
3. On the route overview, show a card: "Bead Boutique · 40 seconds off your route · Add stop".
4. Adding it creates or extends a trip with the detour first (BF1's rules apply).
5. Suppress the card on step-free routes when the detour has no step-free path.

**Acceptance.**
- Unit tests:
  - "no suggestion over the max detour"
  - "never suggests a closed store"
  - "never suggests the destination"
- Browser: route from South Parking to Grocery Store, the card appears, and adding it routes via the quiet store.

**Out of scope.** Multiple suggestions.

**Size.** M.

**Needs from Greenfield.** The maximum acceptable detour.

---

## F4. Quiet-corridor routing

**Goal.** Move pass-by traffic along quiet frontages, not only destination visits.

**Scope.** `src/lib/useRoute.ts`, `src/lib/steps.ts`, `RoutePanel.tsx`, `src/config/venue.ts`.

**Work order.**
1. Spike first: confirm whether SDK 6.33's `getDirections` supports waypoints or zone costs. If neither, chain two legs through a corridor node.
2. Define corridor waypoints per mall in config.
3. Offer a "Scenic route, +1 min" toggle only when the extra time is under a cap.
4. Name the storefronts passed in the steps.
5. Emit a route-variant event (F1).

**Acceptance.**
- Unit test: "scenic route not offered above the cap".
- Browser: the toggle changes the path, and the steps name a quiet store.

**Out of scope.** Changing the default route.

**Size.** M.

**Needs from Greenfield.** Corridor definitions, and whether scenic may ever be the default.

---

## F5. Redeemable check-in

**Goal.** Verified arrivals and conversions at quiet tenants, replacing the Done tap.

**Scope.** `src/config/promotions.ts` (after BF3), the coupons in `DealsDialog.tsx`, a new `server/routes/redeem.js`, and `src/lib/metrics.ts`.

**Work order.**
1. Each tenant gets a static QR code at the till containing a signed store token.
2. Scanning opens the app at `?checkin=<token>`. The server verifies it and records the event with the session's variant and source.
3. The shopper sees the offer marked redeemed, limited to one per device per day.
4. Insights adds verified arrivals and redemptions.

**Acceptance.**
- Server tests:
  - "rejects a forged token"
  - "second redemption the same day is refused"
- Browser: a check-in link shows the coupon as redeemed.

**Out of scope.** Point-of-sale integration.

**Size.** M.

**Needs from Greenfield.** Tenant participation and who funds the offers.

---

## F6. Need-weighted placements

**Goal.** Paid placement cannot outrank need.

**Scope.** `src/config/promotions.ts`, the pins in `src/lib/here.ts`, `src/lib/discover.ts` (`directorySponsor`), and a new `src/lib/placements.ts`.

**Work order.**
1. Build one `placementFor(surface, context)` engine. Candidates are sponsored stores; a store is eligible only if its need score is above a floor and it is not already shown on that screen.
2. Add a frequency cap per session.
3. Delete `DIRECTORY_SPONSOR`.
4. Show "Sponsored" only for paid slots and "Suggested by Greenfield" for need-based ones.

**Acceptance.**
- Unit tests:
  - "a paying anchor is never pinned"
  - "the same store is not shown twice on one screen"
  - "frequency cap holds"
- Browser: Soap Stop appears once on the directory.

**Out of scope.** Billing.

**Size.** S.

**Needs from Greenfield.** The leasing policy on the floor and on pricing.

---

## F7. Entry QR per entrance

**Goal.** Start every visit at the right door with the nudges visible.

**Scope.** `src/hooks/useParkedLocation.ts`, URL parsing in `src/lib/settings.tsx` (next to the `?at=` override), `App.tsx`, `Directory.tsx`.

**Work order.**
1. `?e=south` sets the parked entrance, validated against the configured entrance ids.
2. On a QR entry, open the sheet at half height so the intent chips and Discover are visible.
3. Record the entry source (F1).
4. Resume is owned by BF1; do not rebuild it here.

**Acceptance.**
- Unit test: "an unknown entrance id is ignored".
- Browser at `?e=north&at=14:00&day=1`: the origin is North Parking, and the chips and walk times are visible without scrolling.

**Out of scope.** Printing and signage.

**Size.** S.

**Needs from Greenfield.** Where the QR signs go.

---

## F8. Loop rotation and leasing dashboard

**Goal.** Spread exposure evenly across quiet tenants and show leasing what each one received.

**Scope.** `src/lib/loop.ts`, `server/routes/events.js` (from F1), a new `server/routes/report.js` and a `/report` page.

**Work order.**
1. Weight loop candidates by need score and by inverse recent exposure.
2. Build a report per tenant per week: impressions, taps, arrivals, verified arrivals, and lift against the holdout.
3. Add CSV export.
4. Protect the page with a shared secret.

**Acceptance.**
- Unit test: "an under-exposed tenant is chosen first among equal scores".
- Browser: the report lists all eight quiet tenants with non-zero impressions after ten simulated loops.

**Out of scope.** Tenant self-service.

**Size.** M.

**Needs from Greenfield.** Who reads the report, and their fairness rule.
