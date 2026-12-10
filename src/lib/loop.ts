import type { Door, MapData, Space } from '@mappedin/mappedin-js'
import { trafficTier } from '../config/traffic'
import { distanceBetween } from './here'
import { MAX_STOPS } from './plan'
import type { Store } from './stores'

export type Loop = { stops: Store[]; walkM: number }

/**
 * The "Just browsing" loop: a walk past the mall's quiet tenants that are open now, in
 * nearest-neighbour order from where the visitor is, until the walk (including the way back, when
 * the loop ends at the car) reaches `budgetM` or MAX_STOPS stops. Pure apart from the SDK's walking
 * distances, so the same inputs always give the same loop. `exclude` is the store the visitor is
 * at (never a stop); `seed` (the local day) rotates the first stop among the nearest three so the
 * same shops are not always first.
 */
export function buildLoop(
  mapData: MapData,
  stores: readonly Store[],
  origin: Door | Space,
  isOpen: (s: Store) => boolean,
  budgetM: number,
  returnTo?: Door | Space,
  opts: { exclude?: string; seed?: number } = {},
): Loop {
  const pool = stores.filter((s) => s.id !== opts.exclude && trafficTier(s.displayName) === 'low' && s.group !== 'Services' && isOpen(s))
  const stops: Store[] = []
  let at: Door | Space = origin
  let walkM = 0
  while (stops.length < MAX_STOPS) {
    const candidates = pool
      .filter((s) => !stops.includes(s))
      .map((s) => ({ s, d: distanceBetween(mapData, at, s.space) }))
      .filter((x) => Number.isFinite(x.d))
      .sort((a, b) => a.d - b.d)
    const next = stops.length === 0 ? candidates[Math.abs(opts.seed ?? 0) % Math.min(3, candidates.length)] : candidates[0]
    if (!next) break
    const back = returnTo ? distanceBetween(mapData, next.s.space, returnTo) : 0
    // Stop adding once the next shop, plus the walk back, would run past the budget (always keep one).
    if (stops.length > 0 && walkM + next.d + (Number.isFinite(back) ? back : 0) > budgetM) break
    stops.push(next.s)
    walkM += next.d
    at = next.s.space
  }
  if (returnTo && stops.length > 0) {
    const back = distanceBetween(mapData, at, returnTo)
    if (Number.isFinite(back)) walkM += back
  }
  return { stops, walkM }
}
