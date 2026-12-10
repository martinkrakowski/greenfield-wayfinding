import { bearingDeg } from '@wayfind-sdk/core'
import { GREENFIELD_COMMONS_IDS as ids } from '@wayfind-sdk/fixtures'
import { describe, expect, it } from 'vitest'
import { loadCommons } from '../../venue/commons'
import { tenantExtras } from '../../venues/commons/pack'
import type { Here } from '../../lib/here'
import type { WalkRoute } from '../types'
import { areaM2, createHoverPredicate, createLabeler, fittingBearing, LABEL_LOCALES, LABEL_MIN_ZOOM, listedSteps, MIN_LABEL_AREA_M2, overviewBearing, progressM, stepManeuvers } from './scene'
import { createWayfindSource } from './source'

const venue = loadCommons()
const label = createLabeler(venue)
const source = createWayfindSource(venue, { extras: tenantExtras })

function spaceOf(id: string) {
  const space = venue.space(id)
  if (!space) throw new Error(`no space ${id}`)
  return space
}

async function crossLevelRoute(): Promise<WalkRoute> {
  const answer = await source.route({ origin: ids.parkingA, destination: 'occ-guest-services', stepFree: false })
  if (!answer.ok) throw new Error('no route')
  return answer.route
}

describe('scene', () => {
  it('scene: label text is the store name, the restroom name, or nothing for a kiosk', () => {
    expect(label(spaceOf('sp-fresh-press-juice'))).toBeUndefined()
    expect(areaM2(spaceOf('sp-fresh-press-juice'))).toBeLessThan(MIN_LABEL_AREA_M2)
    expect(label(spaceOf('sp-l1-family-west'))).toBe('Family Restroom')
    const store = venue.occupants.find((o) => venue.space(o.spaceIds[0] ?? '') && areaM2(spaceOf(o.spaceIds[0] ?? '')) >= MIN_LABEL_AREA_M2)
    expect(store).toBeDefined()
    expect(label(spaceOf(store?.spaceIds[0] ?? ''))).toBeTruthy()
    expect(label(spaceOf('sp-p1-a'))).toBeUndefined()
  })

  it('scene: progress is the active step offset, null on the overview', async () => {
    const steps = listedSteps(await crossLevelRoute())
    expect(steps.length).toBeGreaterThan(2)
    expect(progressM(steps, null)).toBeNull()
    expect(progressM(steps, 0)).toBe(0)
    expect(progressM(steps, 1)).toBe(steps[1]?.offsetM)
    expect(progressM(steps, steps.length + 5)).toBeNull()
  })

  it('scene: overview bearing faces the level centre from an entrance and is 0 from parking', () => {
    const entrance: Here = { kind: 'entrance', label: 'North Entrance', place: 'op-north-entrance' }
    const parking: Here = { kind: 'entrance', label: 'Parking P1-A', place: ids.parkingA }
    const from = venue.pointOf('op-north-entrance')
    const [west, south, east, north] = venue.bounds('level-l1')
    expect(from).toBeDefined()
    expect(overviewBearing(venue, entrance, 'level-l1')).toBeCloseTo(bearingDeg(from?.position ?? [0, 0], [(west + east) / 2, (south + north) / 2]), 6)
    expect(overviewBearing(venue, parking, 'level-l1')).toBe(0)
    expect(overviewBearing(venue, undefined, 'level-l1')).toBe(0)
  })

  it('scene: a via route lists one departure and a step maneuver keeps the step position', async () => {
    const answer = await source.route({ origin: ids.northEntrance, destination: 'occ-cocoa-cart', via: 'occ-tallow-sage', stepFree: false })
    if (!answer.ok) throw new Error('no route')
    const steps = listedSteps(answer.route)
    expect(steps.filter((s) => s.kind === 'depart')).toHaveLength(1)
    const maneuvers = stepManeuvers(steps)
    expect(maneuvers).toHaveLength(steps.length)
    expect(maneuvers[1]?.at).toEqual(steps[1]?.at)
  })

  it('scene: hover accepts store spaces only', () => {
    const hover = createHoverPredicate(venue)
    const storeSpace = spaceOf(venue.occupants.find((o) => o.id === 'occ-cocoa-cart')?.spaceIds[0] ?? '')
    expect(hover(storeSpace)).toBe(true)
    expect(hover(spaceOf(ids.restroomP1))).toBe(false)
    expect(hover(spaceOf(ids.parkingA))).toBe(false)
    const withoutOccupants = venue.spaces.filter((s) => venue.occupantsOfSpace(s.id).length === 0)
    expect(withoutOccupants.length).toBeGreaterThan(0)
    expect(withoutOccupants.every((s) => !hover(s))).toBe(true)
  })

  it('scene: labels start at zoom 18 in English', () => {
    expect(LABEL_MIN_ZOOM).toBe(18)
    expect(LABEL_LOCALES).toEqual(['en'])
  })

  it('scene: a mall in a window of the other shape turns to run along the long side; in a matching window it stays', () => {
    const none = { top: 0, right: 0, bottom: 0, left: 0 }
    const tall = fittingBearing(venue, venue.defaultLevelId, 0, { viewport: { width: 390, height: 844 }, padding: none, pitch: 45 })
    const wide = fittingBearing(venue, venue.defaultLevelId, 0, { viewport: { width: 1400, height: 500 }, padding: none, pitch: 45 })
    // The mall is turned off the compass on its site, so the fit lines it up with the window rather than with north.
    expect(((tall - wide + 360) % 360)).toBeOneOf([90, 270])
    expect(wide % 15).toBe(0)
  })
})
