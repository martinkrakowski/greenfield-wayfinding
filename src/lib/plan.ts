/**
 * Shared contract for "Plan my trip". Every lane builds against this file; change it only on
 * the feat/trip-planner integration branch.
 *
 * Flow: the shopper types a request -> a planner (on-device, or the /api/plan server) returns a
 * PlanResult -> the client maps slugs to map stores, drops closed ones, shows a proposal -> on
 * Accept it becomes a Trip, routed one leg at a time and kept in "My planned trips".
 */

/** Stable store key shared by client and server: the display name, lower-cased, non-alphanumerics as "-". */
export function storeSlug(displayName: string): string {
  return displayName
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** One stop a planner proposes: which store, and what the shopper wants there ("toys", "lunch"). */
export type PlanStop = { slug: string; need: string; /** A quieter store was chosen among equally good fits (on device), or a low-tier store (AI): shown as "Suggested by Greenfield". */ suggested?: boolean }

/** What either planner returns. `home`: finish at the shopper's parking entrance. */
export type PlanResult = {
  stops: PlanStop[]
  home: boolean
  source: 'ai' | 'device'
  /** Short explanation shown above the proposal (AI prose, or a generated line on device). */
  summary: string
  /** Needs the planner left out, each with the reason: "toys (closed)", "lunch (5-stop limit)". */
  dropped?: string[]
}

/** At most this many store stops in one plan. */
export const MAX_STOPS = 5

/** A stop in an accepted trip. `id` is the Mappedin store id (client only); `done` once arrived. */
export type TripStop = { id: string; need: string; done: boolean; /** Set when the shopper skipped the stop (closed, say) rather than visiting it. */ skipped?: boolean }

/** An accepted trip, as kept in "My planned trips" (localStorage, this device only). */
export type Trip = {
  id: string
  /** Epoch ms when the trip was accepted. */
  at: number
  /** The shopper's request, as typed. */
  text: string
  source: 'ai' | 'device'
  stops: TripStop[]
  home: boolean
  status: 'active' | 'done' | 'abandoned'
}

/**
 * /api/plan contract.
 * Request:  POST /api/plan  JSON { text: string }  (1..300 chars after trim)
 * Errors before streaming (JSON body { code }):
 *   400 invalid | 429 rate-limited | 429 over-budget | 503 unavailable
 * Success: 200 text/event-stream, each event `data: <json>\n\n`, one of
 *   { type: 'delta', text: string }        prose, appended
 *   { type: 'done', plan: { stops: PlanStop[], home: boolean } }
 *   { type: 'error', code: 'no-plan' | 'upstream' }
 * The model ends its reply with `PLAN: gamespot=toys; taco-tuesday=lunch; HOME`; the server strips
 * that line, keeps only known slugs, de-duplicates, caps at MAX_STOPS. Any error, a stream that
 * ends without `done`, or no `done` within 6 s: the client falls back to the on-device planner.
 */
export type PlanEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; plan: { stops: PlanStop[]; home: boolean } }
  | { type: 'error'; code: 'no-plan' | 'upstream' }

export type PlanErrorCode = 'invalid' | 'rate-limited' | 'over-budget' | 'unavailable' | 'no-plan' | 'upstream' | 'network' | 'timeout'
