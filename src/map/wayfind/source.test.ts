import { createLocalRouter, parseVenue, type LocalRouter } from '@wayfind-sdk/core'
import { GREENFIELD_COMMONS_IDS as ids, harbourMall, harbourMallIds } from '@wayfind-sdk/fixtures'
import { describe, expect, it, vi } from 'vitest'
import { buildDirectory } from '../../lib/stores'
import { loadCommons } from '../../venue/commons'
import { tenantExtras } from '../../venues/commons/pack'
import type { VenueSource } from '../types'
import { createWayfindSource } from './source'

const venue = loadCommons()
const source: VenueSource = createWayfindSource(venue, { extras: tenantExtras })
const stores = buildDirectory(source)
const GUEST_SERVICES = 'occ-guest-services'

function storeById(id: string) {
  const store = stores.find((s) => s.id === id)
  if (!store) throw new Error(`no store ${id}`)
  return store
}

describe('commons source', () => {
  it('commons source: 62 stores; ids are occupant ids; slug drops the occ- prefix', () => {
    expect(stores).toHaveLength(62)
    expect(stores.every((s) => s.id.startsWith('occ-') && s.slug === s.id.slice(4) && s.target === s.id)).toBe(true)
    expect(storeById('occ-fresh-press-juice')).toMatchObject({ displayName: 'Fresh Press Juice', slug: 'fresh-press-juice', levelId: 'level-l1' })
  })

  it('commons source: group from the first category, label from the second', () => {
    expect(storeById('occ-pretzel-post')).toMatchObject({ group: 'Food', category: 'Fast food' })
    expect(storeById('occ-oakmere-optical')).toMatchObject({ group: 'Services', category: 'Optician' })
    expect(storeById('occ-hollow-reed-books')).toMatchObject({ group: 'Shopping', category: 'Books' })
  })

  it('commons source: tier and hours come from ext.greenfield', () => {
    expect(storeById('occ-aldermoor-fenwick').tier).toBe('high')
    expect(storeById('occ-oakmere-optical').tier).toBe('low')
    expect(storeById('occ-thistle-thread').tier).toBe('medium')
    expect(storeById('occ-aldermoor-fenwick').hours?.[1]).toEqual({ open: '09:00', close: '21:00' })
  })

  it('commons source: hours are Sunday-first and null means closed', () => {
    const aldermoor = storeById('occ-aldermoor-fenwick').hours
    expect(aldermoor?.[0]).toEqual({ open: '10:00', close: '19:00' })
    const bakehouse = storeById('occ-bramble-bakehouse').hours
    expect(bakehouse).toHaveLength(7)
    expect(bakehouse?.[1]).toBeNull()
    expect(bakehouse?.[2]).not.toBeNull()
  })

  it('commons source: seven restrooms', () => {
    expect(source.restrooms()).toHaveLength(7)
    expect(source.restrooms()).toContain(ids.restroomP1)
  })

  it('commons source: P1-A to Guest Services step-free is longer and has transfer time', () => {
    const plain = source.walk(ids.parkingA, GUEST_SERVICES)
    const stepFree = source.walk(ids.parkingA, GUEST_SERVICES, { stepFree: true })
    expect(plain).toBeDefined()
    expect(stepFree).toBeDefined()
    expect(stepFree?.distanceM).toBeGreaterThan(plain?.distanceM ?? Infinity)
    expect(stepFree?.transferS).toBeGreaterThan(0)
    expect(stepFree?.levelChanges).toBeGreaterThan(0)
  })

  it('commons source: walk is cached per origin and step-free flag', () => {
    const local = createLocalRouter(venue)
    const rank = vi.fn(local.rank.bind(local))
    const router: LocalRouter = { route: local.route.bind(local), routeSync: local.routeSync.bind(local), rank }
    const counted = createWayfindSource(venue, { router })
    counted.walk(ids.northEntrance, 'occ-cocoa-cart')
    counted.walk(ids.northEntrance, 'occ-tallow-sage')
    expect(rank).toHaveBeenCalledTimes(1)
    counted.walk(ids.northEntrance, 'occ-cocoa-cart', { stepFree: true })
    expect(rank).toHaveBeenCalledTimes(2)
    counted.walk(ids.eastEntrance, 'occ-cocoa-cart')
    expect(rank).toHaveBeenCalledTimes(3)
    counted.walk(ids.northEntrance, 'occ-cocoa-cart', { stepFree: true })
    expect(rank).toHaveBeenCalledTimes(3)
  })

  it('commons source: a via route joins two legs', async () => {
    const answer = await source.route({ origin: ids.northEntrance, destination: 'occ-cocoa-cart', via: 'occ-tallow-sage', stepFree: false })
    expect(answer.ok).toBe(true)
    if (!answer.ok) return
    const { route } = answer
    expect(route.legs).toBe(2)
    expect(new Set(route.steps.map((s) => s.leg))).toEqual(new Set([0, 1]))
    expect(route.steps.filter((s) => s.kind === 'arrive')).toHaveLength(2)
    expect(route.steps.at(-1)?.offsetM).toBeCloseTo(route.distanceM, 3)
    expect(route.steps.some((s) => s.kind === 'level-change' && s.connector !== undefined)).toBe(true)
  })

  it('commons source: no step-free route maps to no-step-free', async () => {
    const harbour = createWayfindSource(parseVenue(harbourMall))
    const answer = await harbour.route({ origin: harbourMallIds.westEntrance, destination: harbourMallIds.pixelArcade, stepFree: true })
    expect(answer).toEqual({ ok: false, reason: 'no-step-free' })
    const plain = await harbour.route({ origin: harbourMallIds.westEntrance, destination: harbourMallIds.pixelArcade, stepFree: false })
    expect(plain.ok).toBe(true)
  })

  it('commons source: an unknown origin maps to no-origin', async () => {
    const answer = await source.route({ origin: 'nowhere', destination: 'occ-cocoa-cart', stepFree: false })
    expect(answer).toEqual({ ok: false, reason: 'no-origin' })
    expect(source.walk('nowhere', 'occ-cocoa-cart')).toBeUndefined()
  })
})
