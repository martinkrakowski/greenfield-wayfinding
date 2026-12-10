# QA checklist: Greenfield Commons

Run on 2026-12-10 against the default (cutover) build with the API running, in Chromium driven by Playwright, at 390 x 844 (phone) and 1385 x 900 (desktop), with `?at=14:00&day=1` (Monday 2 pm) unless stated. Screenshots are in [`docs/qa/m6-cutover/`](qa/m6-cutover/). Greenfield Commons is a fictional venue and every name in it is invented.

Legend: ✅ passed in this run · ⚠️ passed with a note · 🔲 not run by hand (covered by unit tests, or needs a real device or customer data)

## Load

| # | Check | Result |
|---|---|---|
| L1 | No request leaves the origin except `/api/*`; no tile, font or sprite request | ✅ Only `/api/needs?map=greenfield-commons` |
| L2 | The title, brand, loading screen and About say Greenfield Commons, three levels | ✅ |
| L3 | Console is clean | ⚠️ Only GPU driver notices from headless WebGL. A `503` from `/api/plan` shows when no model key is set; the on-device planner answers |
| L4 | Gzipped size of what the default build loads | ✅ About 660 KB of JS, CSS and font (the 1.0 MB noted for the first slice was the old SDK) |
| L5 | `npm run build` needs no env file and ships no old-venue code | ✅ |

## Entrances

| # | Check | Result |
|---|---|---|
| E1 | The picker lists three entrances and two parking zones; North Entrance on L1 is the default | ✅ `phone-entrance-*.png`, `desktop-entrance-*.png` |
| E2 | Each of the five: the "You are here" marker sits at it and the map shows its level (P1 for parking) | ✅ |
| E3 | `?e=p1-a` starts at Parking P1-A with the sheet at half height; `?e=south` is ignored | ✅ |
| E4 | A reload keeps the chosen entry; changing the default in settings changes the entry | ✅ |

## Level switching

| # | Check | Result |
|---|---|---|
| V1 | The switcher shows L2, L1, P1; a tap changes the map, labels and markers | ✅ |
| V2 | A store on L2 chosen from L1 marks L1 (you), L2 (destination) and the route's levels | ✅ `phone-levels-overview.png` |
| V3 | The level changes on the step after the level-change step; a manual tap holds until the next step | ✅ `phone-levels-step*.png`, `phone-levels-manual-p1.png` |
| V4 | A map click selects only stores on the shown level | 🔲 Covered by `src/map/wayfind/scene.test.ts` |
| V5 | Anchor names fit their rows and labels | ✅ |

## Routing and step-free

| From → to | Default | Step-free | Result |
|---|---|---|---|
| Parking P1-A → Guest Services | West Stairs, 80 m | Atrium Elevator, 125 m | ✅ |
| North Entrance → Larkspur & Hale | East Stairs, 115 m | East Elevator, 110 m | ✅ |
| East Entrance → Tallow & Sage Soap Works | Atrium Escalator (up), 135 m | Atrium Elevator, 125 m | ✅ |
| Transit Plaza → Aldermoor & Fenwick | No level change | Same | ✅ |
| Spice Route Curry House → Parking P1-A | Escalator down, then West Stairs | Atrium Elevator | 🔲 Covered by `src/venues/commons/pack.test.ts` and the M5 tests |

Screenshots: `*-route-*-default.png`, `*-route-*-stepfree.png`.

- ✅ Each level change is one step naming the connector and the level.
- ✅ Toggling step-free re-routes and the time and distance change.
- 🔲 Progress greying across levels, the 68 degree walking view and reduced-motion camera moves: covered by the M4 and M5 tests, not re-run by hand.

## Level-aware ranking

- ✅ Arriving at Larkspur & Hale offers the L2 restroom as the nearest (`phone-after-done.png`).
- ⚠️ "What's nearby" lists the sponsored store first when one is near, whatever its level. Level chips show on every row.
- 🔲 With step-free on from P1-A, quoted walk times match the step-free route: covered by `src/lib/stores.test.ts`.

## Hours

- ✅ Bramble Bakehouse shows the closed gate with open alternatives; "Navigate anyway" routes; reselecting shows the gate again (`phone-hours-*.png`).
- ✅ The until-11:00 offer is absent from the directory at 14:00 and shown at `?at=10:30`. At `?at=09:00` the mall is still closed, so the directory slot skips the store; the Deals list shows the offer with its window at any time.

## Trip flow

- ✅ On-device plan with stops on both levels and "back to my car" from P1-A: each arrival shows "Stop N of M done" with nearby stores, and Continue goes on (`phone-trip-*.png`).
- ✅ Backing out of a leg shows the Resume banner and Resume works (`phone-trip-resume-banner.png`).
- ✅ A closed store is left out of the plan, with the reason (`phone-trip-closed-stop-proposal.png`).
- 🔲 The AI planner needs a model key, so its path was not run; the server prompt and the slug filter are covered by the server tests.
- ✅ "Just browsing" shows the loop card; the loop starts and its stops are quiet, open stores (`phone-loop-*.png`).
- ✅ "On your way" offers one quiet store on a route overview and adds it as a stop (`phone-onyourway-*.png`).
- ✅ Scenic is offered only when it adds under a minute and no level change.
- ✅ Search for "candles", "toys" and "pizza" finds stores by what they sell (`phone-search-candles.png`).

## Farewell card

- ✅ Finishing at the car shows the stops done and the places visited (`phone-farewell-car.png`).
- ✅ From Transit Plaza the card and the buttons name the plaza, not a car (`phone-farewell-transit-plaza.png`).

## Measurement holdout

- ✅ Settings, Measurement group, Holdout: no Discover, no loop card, no "on your way", no scenic offer; routing, step-free and hours still work (`phone-holdout-*.png`). Events post with `forced: true`.
- ✅ With settings on Automatic and `localStorage['greenfield.variant'] = 'holdout'`: the same experience, events post with `variant: "holdout"` and `forced: false`.
- ✅ `/api/events/summary` counts the session under the holdout group.

## Storage epoch

- ✅ Seeded old-shape trips, visited, parked spot and check-in; after the first load of the new build they are gone, the session id and variant are unchanged, `greenfield.venue` holds `greenfield-commons`, and nothing errors. A second load changes nothing.

## Check-in, redemption and the report

- ✅ A link from `checkin-links.js` for `occ-cinder-vinyl` opens Deals with the coupon redeemed; a second scan the same day says already redeemed (`phone-f5-*.png`).
- ✅ A link signed for an old-venue store name shows the invalid message and the API answers 403.
- ✅ `/report` with the secret lists the Commons tenants (`desktop-report.png`).

## Known gaps

- Live positioning, kiosk mode and voice search are out of scope.
- The leasing report and the check-in records live in memory: an API restart clears them.
- A real deployment needs real tenant, hours and promotion feeds; every value here is invented.
