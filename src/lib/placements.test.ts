import { describe, expect, it, vi } from 'vitest'
import { store } from '../test/fakes'

vi.mock('../config/promotions', async (orig) => {
  const real = await orig<typeof import('../config/promotions')>()
  // Make an anchor a paying one: the floor, not the payment, must keep it out.
  return { ...real, promoFor: (n: string) => (n === 'Grocery Store' ? { sponsored: true } : real.promoFor(n)) }
})

const { PLACEMENT_CAP, newPlacementSession, pinFirst, placementFor } = await import('./placements')
const { directorySponsor } = await import('./discover')

const bead = store('Bead Boutique') // sponsored, low tier
const dan = store("Dan's Thrift Shop") // not sponsored, low tier
const grocery = store('Grocery Store') // high tier (an anchor)
const base = { surface: 'nearby', screen: 'nearby:Origin', needBased: true } as const
const rows = (...s: ReturnType<typeof store>[]) => s.map((x) => ({ store: x, distance: 10 }))

describe('placementFor', () => {
  it('a paying anchor is never pinned', () => {
    expect(placementFor({ ...base, candidates: rows(bead), session: newPlacementSession() })?.basis).toBe('paid')
    expect(placementFor({ ...base, candidates: rows(grocery), session: newPlacementSession() })).toBeUndefined()
    expect(placementFor({ ...base, needBased: false, candidates: rows(grocery), session: newPlacementSession() })).toBeUndefined()
  })

  it('a paid slot is taken before a need-based one, and labelled', () => {
    const session = newPlacementSession()
    expect(placementFor({ ...base, candidates: rows(dan, bead), session })).toMatchObject({ basis: 'paid', store: { id: bead.id } })
    expect(placementFor({ ...base, screen: 's2', candidates: rows(dan), session })).toMatchObject({ basis: 'need', store: { id: dan.id } })
    // Need-based never reorders: a busy store ranked first leaves the quiet one behind it unlabelled.
    expect(placementFor({ ...base, screen: 's3', candidates: rows(grocery, dan), session })).toBeUndefined()
  })

  it('the holdout gets no need-based placement', () => {
    expect(placementFor({ ...base, needBased: false, candidates: rows(dan), session: newPlacementSession() })).toBeUndefined()
  })

  it('a store beyond the radius is not placed', () => {
    expect(placementFor({ ...base, candidates: [{ store: bead, distance: 200 }], session: newPlacementSession() })).toBeUndefined()
  })

  it('the same store is not shown twice on one screen', () => {
    const shown = new Set([bead.id])
    expect(placementFor({ ...base, candidates: rows(bead), shown, session: newPlacementSession() })).toBeUndefined()
    const out = pinFirst(rows(dan, bead), placementFor({ ...base, candidates: rows(dan, bead), session: newPlacementSession() }))
    expect(out.map((r) => r.store.id)).toEqual([bead.id, dan.id])
  })

  it('frequency cap holds', () => {
    const session = newPlacementSession()
    for (let i = 0; i < PLACEMENT_CAP; i++) {
      expect(placementFor({ ...base, screen: `s${i}`, candidates: rows(bead), session })).toBeDefined()
    }
    expect(placementFor({ ...base, screen: 'one-too-many', candidates: rows(bead), session })).toBeUndefined()
    // A screen already counted keeps its placement when it re-renders.
    expect(placementFor({ ...base, screen: 's0', candidates: rows(bead), session })).toBeDefined()
  })
})

describe('directorySponsor', () => {
  const ctx = { query: '', group: 'All', hoursOn: false, now: new Date('2026-01-17T18:00:00Z') } as const
  const stores = [store('Soap Stop'), bead, dan]

  it('picks a sponsored store once and not one Discover already shows', () => {
    const first = directorySponsor(stores, ctx, undefined, newPlacementSession())
    expect(first?.basis).toBe('paid')
    const shown = new Set([first!.store.id])
    const next = directorySponsor(stores, ctx, shown, newPlacementSession())
    expect(next?.store.id).not.toBe(first!.store.id)
  })

  it('shows nothing while searching, or when every sponsored store is already on screen', () => {
    expect(directorySponsor(stores, { ...ctx, query: 'soap' }, undefined, newPlacementSession())).toBeUndefined()
    expect(directorySponsor(stores, ctx, new Set(['Soap Stop', 'Bead Boutique']), newPlacementSession())).toBeUndefined()
  })
})
