import { isHighNeed, needScore } from '../config/traffic'
import { distanceBetween } from '../map/distance'
import type { VenueSource } from '../map/types'
import { MAX_STOPS } from './plan'
import type { Store } from './stores'

export type Loop = { stops: Store[]; walkM: number }

type Candidate = { s: Store; d: number }

/**
 * How much a store should be shown: its need score, divided down by how often the loop showed it
 * lately, so exposure spreads across equally needy tenants. Rounded so float noise is not a difference.
 */
export function rotationWeight(store: Store, exposure: Readonly<Record<string, number>> = {}): number {
  return Math.round((needScore(store) / (1 + (exposure[store.id] ?? 0))) * 1000) / 1000
}

/**
 * The next stop among the three nearest candidates (sorted nearest first): the heaviest, nearest on
 * a tie. When all three tie and `seed` is given, the seed rotates the pick so the same shop is not
 * always first.
 */
function pickNext(candidates: Candidate[], weight: (s: Store) => number, seed?: number): Candidate | undefined {
  const near = candidates.slice(0, 3)
  if (near.length === 0) return undefined
  const top = Math.max(...near.map((c) => weight(c.s)))
  const best = near.filter((c) => weight(c.s) === top)
  if (seed !== undefined && best.length === near.length) return near[Math.abs(seed) % near.length]
  return best[0]
}

/**
 * The "Just browsing" loop: a walk past the mall's quiet tenants that are open now, in
 * nearest-neighbour order from where the visitor is, until the walk (including the way back, when
 * the loop ends at the car) reaches `budgetM` or MAX_STOPS stops. Pure apart from the source's walking
 * distances, so the same inputs always give the same loop. `exclude` is the store the visitor is
 * at (never a stop); `seed` (the local day) rotates the first stop among the nearest three so the
 * same shops are not always first. Each next stop is the heaviest of the nearest three by
 * `rotationWeight` (need score over recent `exposure`, impressions by store id), so a tenant the
 * loop has shown less often goes first among equal scores.
 */
export function buildLoop(
  source: VenueSource,
  stores: readonly Store[],
  origin: string,
  isOpen: (s: Store) => boolean,
  budgetM: number,
  returnTo?: string,
  opts: { exclude?: string; seed?: number; exposure?: Readonly<Record<string, number>>; stepFree?: boolean } = {},
): Loop {
  const pool = stores.filter((s) => s.id !== opts.exclude && isHighNeed(s) && s.group !== 'Services' && isOpen(s))
  const stops: Store[] = []
  const walk = { stepFree: opts.stepFree ?? false }
  let at: string = origin
  let walkM = 0
  while (stops.length < MAX_STOPS) {
    const candidates = pool
      .filter((s) => !stops.includes(s))
      .map((s) => ({ s, d: distanceBetween(source, at, s.target, walk) }))
      .filter((x) => Number.isFinite(x.d))
      .sort((a, b) => a.d - b.d)
    const next = pickNext(candidates, (s) => rotationWeight(s, opts.exposure), stops.length === 0 ? (opts.seed ?? 0) : undefined)
    if (!next) break
    const back = returnTo ? distanceBetween(source, next.s.target, returnTo, walk) : 0
    // Stop adding once the next shop, plus the walk back, would run past the budget (always keep one).
    if (stops.length > 0 && walkM + next.d + (Number.isFinite(back) ? back : 0) > budgetM) break
    stops.push(next.s)
    walkM += next.d
    at = next.s.target
  }
  if (returnTo && stops.length > 0) {
    const back = distanceBetween(source, at, returnTo, walk)
    if (Number.isFinite(back)) walkM += back
  }
  return { stops, walkM }
}
