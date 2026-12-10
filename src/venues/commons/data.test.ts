import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Occupant } from '@wayfind-sdk/core'
import { describe, expect, it } from 'vitest'
import { loadCommons } from '../../venue/commons'
import { catalogueEntries, categoryLabel, groupOf, needsRows, slugOf, tierOf, weekHoursOf } from './derive'
import { tenantExtras } from './pack'

const CATALOGUE_JSON = fileURLToPath(new URL('../../../server/catalogue.json', import.meta.url))
const NEEDS_CSV = fileURLToPath(new URL('../../../server/data/needs.csv', import.meta.url))
/** Set by `npm run venue-data`: rewrite the derived files instead of comparing them. */
const UPDATE = process.env.UPDATE_VENUE_DATA === '1'

const venue = loadCommons()

function occupantWith(ext: Occupant['ext']): Occupant {
  return { kind: 'occupant', id: 'occ-test', name: 'Test', categories: ['shopping'], spaceIds: [], ext }
}

describe('venue data', () => {
  it('venue data: the commons rows of needs.csv equal the derived rows', () => {
    const lines = readFileSync(NEEDS_CSV, 'utf8').split('\n').filter((l) => l.trim() !== '')
    const derived = needsRows(venue)
    if (UPDATE) {
      writeFileSync(NEEDS_CSV, [lines[0], ...derived].join('\n') + '\n')
      return
    }
    expect(lines.slice(1)).toEqual(derived)
  })

  it('venue data: server/catalogue.json equals the derived catalogue', () => {
    const derived = `${JSON.stringify(catalogueEntries(venue, tenantExtras), null, 2)}\n`
    if (UPDATE) {
      writeFileSync(CATALOGUE_JSON, derived)
      return
    }
    expect(readFileSync(CATALOGUE_JSON, 'utf8')).toBe(derived)
  })

  it('venue data: rows use the demo triple of the occupant tier', () => {
    const rows = needsRows(venue)
    expect(rows).toHaveLength(62)
    expect(rows).toContain('greenfield-commons,occ-oakmere-optical,700,-0.15,5')
    expect(rows).toContain('greenfield-commons,occ-thistle-thread,2500,0,14')
    expect(rows).toContain('greenfield-commons,occ-aldermoor-fenwick,5000,0.12,30')
  })

  it('venue data: the catalogue has one entry per occupant with its slug, items and tier', () => {
    const entries = catalogueEntries(venue, tenantExtras)
    expect(entries).toHaveLength(62)
    expect(entries[0]).toMatchObject({ id: 'occ-aldermoor-fenwick', slug: 'aldermoor-fenwick', traffic: 'high' })
    expect(entries.every((e) => e.sells.length >= 3)).toBe(true)
  })

  it('venue data: slug, group and category label come from the occupant', () => {
    expect(slugOf('occ-fresh-press-juice')).toBe('fresh-press-juice')
    expect(slugOf('sp-p1-a')).toBe('sp-p1-a')
    expect(groupOf(['food', 'fast-food'])).toBe('Food')
    expect(groupOf(['services', 'optician'])).toBe('Services')
    expect(categoryLabel(['food', 'fast-food'])).toBe('Fast food')
  })

  it('venue data: malformed ext.greenfield gives no tier and no hours', () => {
    expect(tierOf(occupantWith({ greenfield: { traffic: 'extreme' } }))).toBeUndefined()
    expect(weekHoursOf(occupantWith(undefined))).toBeUndefined()
    expect(weekHoursOf(occupantWith({ greenfield: { hours: { mon: ['09:00', '17:00'] } } }))).toBeUndefined()
    expect(weekHoursOf(occupantWith({ greenfield: { hours: { sun: 'closed' } } }))).toBeUndefined()
  })
})
