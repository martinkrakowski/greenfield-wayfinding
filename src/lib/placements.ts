import { FEATURED_RADIUS_M, promoFor } from '../config/promotions'
import { NEED_THRESHOLD, needScore } from '../config/traffic'
import type { Store } from './stores'

/** Where a placement can appear. */
export type PlacementSurface = 'nearby' | 'alternatives' | 'directory'

/** Why a store was placed: a paid slot ("Sponsored") or Greenfield's own need score ("Suggested by Greenfield"). */
export type PlacementBasis = 'paid' | 'need'

export type Placement = { store: Store; basis: PlacementBasis }

/** A paid or need-based placement needs a need score of at least this, so paying cannot outrank need. */
export const PLACEMENT_FLOOR = NEED_THRESHOLD

/** One store is placed on at most this many distinct screens in a session. */
export const PLACEMENT_CAP = 3

/** The screens each store has been placed on this session, by store id. */
export type PlacementSession = Map<string, Set<string>>

const defaultSession: PlacementSession = new Map()

/** A fresh session, for tests. */
export const newPlacementSession = (): PlacementSession => new Map()

export type PlacementContext = {
  surface: PlacementSurface
  /** Identifies this screen (for example `nearby:<store id>`): re-running for the same screen counts once toward the cap. */
  screen: string
  /** In rank order; a `distance` beyond the featured radius rules a store out. */
  candidates: readonly { store: Store; distance?: number }[]
  /** Store ids already shown on this screen. */
  shown?: ReadonlySet<string>
  /** Allow a need-based placement when no paid one qualifies. False for the holdout, which gets no new nudges. */
  needBased: boolean
  session?: PlacementSession
}

function underCap(session: PlacementSession, id: string, screen: string): boolean {
  const seen = session.get(id)
  return !seen || seen.has(screen) || seen.size < PLACEMENT_CAP
}

function record(session: PlacementSession, id: string, screen: string): void {
  const seen = session.get(id) ?? new Set<string>()
  seen.add(screen)
  session.set(id, seen)
}

/**
 * The one placement for a screen, or undefined. Eligible: need score at or above PLACEMENT_FLOOR,
 * close enough, not already on this screen, and under the session's frequency cap. A paid
 * (sponsored) candidate is taken first; otherwise, when `needBased`, the top-ranked candidate if it is eligible.
 */
export function placementFor(c: PlacementContext): Placement | undefined {
  const session = c.session ?? defaultSession
  const eligible = c.candidates.filter(
    ({ store, distance }) =>
      needScore(store) >= PLACEMENT_FLOOR &&
      (distance === undefined || distance <= FEATURED_RADIUS_M) &&
      !c.shown?.has(store.id) &&
      underCap(session, store.id, c.screen),
  )
  const paid = eligible.find(({ store }) => promoFor(store.displayName)?.sponsored)
  // A need-based placement never reorders: it labels the top-ranked candidate, and only when that one is eligible.
  const top = eligible.find((e) => e === c.candidates[0])
  const chosen = paid ?? (c.needBased ? top : undefined)
  if (!chosen) return undefined
  record(session, chosen.store.id, c.screen)
  return { store: chosen.store, basis: paid ? 'paid' : 'need' }
}

/** Put the placed row first and tag it; the others keep their order. */
export function pinFirst<T extends { store: Store }>(rows: readonly T[], placement: Placement | undefined): (T & { placement?: PlacementBasis })[] {
  if (!placement) return [...rows]
  const placed = rows.find((r) => r.store.id === placement.store.id)
  if (!placed) return [...rows]
  return [{ ...placed, placement: placement.basis }, ...rows.filter((r) => r !== placed)]
}
