# Build log

How this went from brief to working software, and the decisions along the way. AI tooling: Claude Code (Opus) as the main pair programmer; a second model (Fable) for an independent second opinion on one judgement call; Grok for early research on the SDK.

## Day 1 (2026-12-04)

**Brief → plan (about 30 min)**
- Restated the brief. Stated pain: shoppers can't find stores, and foot traffic concentrates near the anchor stores, which drives tenant churn.
- What the app must do: get a first-time visitor from parking to a store, with instructions they can follow.
- Picked the smallest stack that fits: Vite + React + TypeScript and the Mappedin React SDK.
  - Considered Next.js and rejected it: the app has one screen, no server and no SEO needs, and the map renders only in the browser (WebGL).
- Considered using Hexagen Monaco, my own AI-development governance engine, and decided against it. An independent model review agreed: architecture enforcement doesn't pay off in a 2-day slice. It becomes worth it at multi-property rollout.

**Checked the data before designing the UI (about 20 min)**
- AI-written scripts (`scripts/probe-*.mjs`) loaded both public demo malls in Node and listed what was there.
- **Mall Demo – Facility:** has a real "Parking" point, but its tenants are named "Store 110" etc. A directory of those would be lifeless.
- **Mall Demo – Consumer:** has realistic tenants with categories, but no tagged parking.
- **Decision:** use the Consumer map and map 3 parking entrances from exterior doors in a per-property config. This raises a customer question: who tags entrances on Greenfield's real map?
- Found that the SDK's raw instructions are noisy, e.g. "slight left 1 m, slight left 6 m, right 2 m". Decided to post-process them into human steps.
- Found that the SDK doesn't provide landmarks, so I compute the nearest named store to each turn myself.

**Design system (about 15 min)**
- Ported the tokens and primitives from my Campaign Foundry design system into `src/ui`.
- Re-themed them for a shopper:
  - Light-first instead of dark
  - Greenfield green instead of the original blue
  - Larger type and 44 px tap targets instead of console density
- This is the same token rule as the original: components never use raw colours.

**First working slice (about 30 min):** directory → route → steps, checked in Chrome.

**Polish from watching it run (about 30 min)**
- *"Turn right" showed up as a turn to the screen's left*, because the entrance sits at the top of the map. Fix: in step mode the map turns to face the direction you walk in to each step, tilted like car navigation.
- Too few steps named a landmark. Widened the radius from 12 m to 20 m.
- Phone layout: the camera assumed the sheet covered 50% of the screen when it was really 62%, so the start of the route was hidden. Now one constant drives both.
- Step mode hides the summary so the steps get the space.

**QA (about 20 min):** routed every entrance to every store with a script (72 of 72). Wrote `QA-CHECKLIST.md`, which also lists the gaps that would break in production.

## Where AI helped most

- **Reading an unfamiliar SDK quickly:** checked the real v6 type definitions rather than trusting memory. That caught several API names that an earlier AI summary had wrong.
- **Throwaway data-probing scripts:** the map choice came from evidence in minutes.
- **A second-model review** on a judgement call, to avoid confirmation bias.

## Where I overrode or corrected AI

- An earlier AI summary had the wrong role title and invented "panel" details. Fixed them against the source brief.
- I kept voice search out of scope, despite it being an appealing demo, because of the risk to the success criteria (Safari support, mall noise).
