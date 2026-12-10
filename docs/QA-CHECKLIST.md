# QA checklist: Greenfield wayfinding, first slice

Tested 2026-12-04 on a local dev build (`npm run dev`) in Chrome on macOS, and as a production build (`npm run build`).
Map: Mappedin public demo "Mall Demo – Consumer", main level only.

Legend: ✅ passed · ⚠️ works with a known gap · 🔲 needs a real device or real customer data

## Success criteria (from the brief)

| # | Check | Result |
|---|---|---|
| S1 | A visitor opens the app and sees where they are | ✅ "You are here" marker at the chosen parking entrance on first load |
| S2 | They find a store | ✅ A–Z directory of 24 places, live search, category chips |
| S3 | They are routed from the parking entrance to that store | ✅ Route drawn and framed; checked from South Parking to Bob's Burger Club and Taco Tuesday |
| S4 | The instructions can actually be followed | ⚠️ Steps are merged and name nearby stores, and the map turns to face the walking direction. Not yet walked in a real building (see Gaps) |

## Data and routing

| # | Check | Result |
|---|---|---|
| D1 | Every directory entry can be routed to from the default entrance | ✅ 24 of 24 routed (`scripts/probe-routes.mjs`) |
| D2 | Places with no space (kiosks, checkout lanes, vending) are left out of the directory | ✅ |
| D3 | Duplicate names appear once (the map has two "Kiosk" entries) | ✅ |
| D4 | Emoji in tenant names are stripped for display ("Drug Store⚕️" shows as "Drug Store") | ✅ |
| D5 | Each of the 3 parking entrances routes to every store | ✅ 72 of 72 routes (3 entrances × 24 places), `node scripts/probe-routes.mjs <mapId> <doorId>` |
| D6 | The step-free toggle gives a route, or a clear message if there isn't one | ⚠️ The toggle works. The demo map is one level with no stairs, so the step-free route is the same route. It can't really be tested on this map |
| D7 | No route found shows a message, not a blank panel | ⚠️ The error message exists in code but is unreachable on this map |

## Instructions

| # | Check | Result |
|---|---|---|
| I1 | Bends of 1–2 m are merged into the walk | ✅ e.g. 10 raw instructions become 6 steps |
| I2 | Turns name a nearby store when one is within 20 m | ⚠️ About half do, e.g. "Turn right at Mall Reception". Some turns are in open corridors with nothing nearby |
| I3 | Distances read naturally (rounded to 5 m above 10 m) | ✅ |
| I4 | In step mode the map turns to face the walking direction, so "left" appears on screen-left | ✅ Checked on steps 2 and 3 |
| I5 | Back, Next and the arrow keys step through the route | ✅ |
| I6 | "Done" keeps the visitor at the destination: "You are here" moves there, the map stays on it, and the next route starts from it ("Leave Lyn's Bakery") | ✅ |
| I7 | "What's nearby" on arrival: nearest restroom, 4 closest stores with walk times, Back to my car, Not now, Esc and Close | ✅ Restroom from Lyn's Bakery: 1 min, 65 m, to the nearer of 2 washrooms |
| I8 | "Back to my car" routes from the current store to the remembered parking entrance | ✅ From Dan's Thrift Shop to South Parking: 1 min, 85 m |
| I9 | Reset returns to the parking entrance and the mall overview, keeping the parking bookmark | ✅ |
| I10 | The parking entrance and "Visited today" survive a page reload; history entries expire after 12 hours | ✅ Reload checked; expiry checked in code, not over time |
| I11 | The "What's nearby" dialog at phone width | 🔲 Not yet tested: the browser couldn't be set to phone width. Covered by the real-phone test |
| I12 | "Where I've shopped" lists arrivals with times, routes back on tap, and has Clear; a visit is recorded at the arrival step without Done | ✅ "Bob's Burger Club · arrived 9:04 PM" without tapping Done |

## Layout and accessibility

| # | Check | Result |
|---|---|---|
| L1 | Phone layout (bottom sheet) at about 700×650 | ✅ The camera leaves room for the sheet, so the route isn't hidden |
| L2 | Desktop layout (side panel) at 1280×800 | ⚠️ Checked before the camera and sheet changes. Needs a recheck |
| L3 | Real phones: iOS Safari and Android Chrome | 🔲 Not tested. Device emulation only |
| L4 | Tap targets are at least 44 px | ✅ Buttons, rows and the switch, by design in `src/ui` |
| L5 | Search uses 16 px text, so iOS doesn't zoom the page | ✅ |
| L6 | Keyboard: the search, chips, list, picker and step controls can all be reached | ✅ Native elements and a single focus ring |
| L7 | Screen reader names: the switch, the icon buttons, the step list and "Step N of M" announcements | ✅ Checked in the accessibility tree. Not tested with VoiceOver |
| L8 | Reduced motion turns off the pulse and transitions | ✅ In CSS, not checked with the OS setting |
| L9 | Colour contrast of tokens is ≥ 4.5:1 for text | ✅ Values carried over from Campaign Foundry's measured palette; brand green checked at 6.4:1 |
| L10 | Phone shelf: dragging the grip or header snaps to collapsed, half or full; a grip tap steps through them; Enter and Space work | ✅ Mouse drags in Chrome at 704×757 |
| L11 | Full screen shows every step; collapsed shows only the current step (or the walk summary) with Back/Next | ✅ Bob's Burger Club: 6 steps at full; "Walk 9 m, then Turn right at Mall Reception" collapsed |
| L12 | Touch dragging and fast flicks on a real phone | 🔲 Tested with mouse drags only |
| L13 | Dragging the shelf doesn't conflict with scrolling the list inside it (iOS Safari) | 🔲 Needs a real iPhone |

## States

| # | Check | Result |
|---|---|---|
| T1 | Loading screen while the map downloads | ✅ |
| T2 | Map fails to load (offline, bad key) | ⚠️ Error screen with Retry is built, but the offline case hasn't been triggered |
| T3 | Search with no results | ✅ Message plus a "Show all stores" action |

## Trip planner

| # | Check | Result |
|---|---|---|
| P1 | AI plan from a natural request (staging) | ✅ "Toys, then lunch, then my car" → Gamespot, Bob's Burger Club, home |
| P2 | Swap and Remove update the stops and the summary | ✅ |
| P3 | Trip legs advance, and one visit is recorded per stop | ✅ |
| P4 | API down or no key → on-device plan with a notice | ✅ |
| P5 | An off-topic or injection request gets no plan | ✅ |
| P6 | Closed stores are left out of plans and swaps | ✅ |
| P7 | The keyboard doesn't cover the sheet on iOS | ⚠️ Built (keyboard inset), not tried on a real iPhone |

## MapLibre canvas (`VITE_VENUE=commons`)

- Hover highlights store spaces only, and labels start at zoom 18, as in the old map (SDK S2 `hover` and `attachOptions`). Both parity gaps of M4 are closed.
- The SDK's 3D theme and camera director are in the vendored snapshot (P1, P3). The app does not use the 3D theme yet; the map is flat.
- Multi-floor (M5, `VITE_VENUE=commons`): routes across levels, step-free routes by elevator only, and the shown level following the route steps were checked in a real browser (Playwright, headless Chromium). A level tapped while stepping holds until the next step.

## Known gaps (what would break in production)

1. **Bundle size is 1.0 MB gzipped.** Almost all of it is the 3D map engine. On a weak signal in a parking garage the first load will be slow. Fixes: a lighter loading screen, caching with a service worker, and checking whether Mappedin offers a lighter 2D mode for phones.
2. **Parking entrances are hard-coded door IDs.** If Greenfield edits the map in Maker, those IDs can change and the "You are here" marker silently disappears. Fix: tag entrances in the map itself, plus a startup check that warns when a configured door is missing.
3. **Credentials are in the browser bundle.** They're demo keys here. Production should use a server-side token exchange.
4. **There is no real positioning.** "You are here" assumes the visitor is at the entrance they picked. Someone who has already walked in gets wrong first steps. Fix: a "Start from a store" option, or QR codes at entrances.
5. **Landmark quality depends on the map data.** Naming the nearest store isn't always the store you'd notice. Better: landmarks flagged by Greenfield (fountains, escalators, anchors).
6. **Only one level.** This matches the brief's scope, but Greenfield's real properties are likely to have several floors.
7. **No analytics.** We can't yet show Greenfield whether it reduces "can't find it" complaints or spreads foot traffic.
8. **After "Done", the app assumes the visitor followed the route.** "You are here" moves to the destination when the visitor taps Done, not from real positioning. Someone who taps Done early, or wanders off, gets their next route from the wrong place. Reset and the parking picker are the way out.

9. **The AI plan depends on one provider (OpenRouter).** An outage drops it to the on-device planner, which works but is less flexible.
10. **The planner's rate limit and budget are per pod and in memory,** so they reset on restart. A real deployment needs a shared store.

## Before handing to the customer

- [ ] Walk 5 real routes in the building with the app open, from each parking entrance, and fix the instructions people stumble on
- [ ] Run on real iOS and Android phones on mobile data in the garage
- [ ] Get the tenant list checked against Greenfield's leasing data
- [ ] Add a startup check that every configured entrance exists in the map
- [ ] Recheck the desktop layout at 1280 px (L2)
