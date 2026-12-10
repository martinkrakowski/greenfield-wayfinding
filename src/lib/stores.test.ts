import { describe, expect, it } from 'vitest'
import type { OccupantInfo } from '../map/types'
import { fakeSource } from '../test/fakes'
import { buildDirectory } from './stores'

const occupant = (id: string, name: string, over: Partial<OccupantInfo> = {}): OccupantInfo => ({
  id,
  name,
  categories: ['Shopping', 'Gifts'],
  description: '',
  spaceId: `space-${id}`,
  levelId: 'main',
  ...over,
})

describe('buildDirectory', () => {
  it('buildDirectory: one store per occupant, sorted by display name, slug set', () => {
    const source = { ...fakeSource({}), occupants: () => [occupant('o2', 'Zinc Zone'), occupant('o1', 'Alder Beads'), occupant('o3', 'Mint Café⚕️', { categories: ['Food Court'] })] }
    const stores = buildDirectory(source)
    expect(stores.map((s) => s.id)).toEqual(['o1', 'o3', 'o2'])
    expect(stores.map((s) => s.slug)).toEqual(['alder-beads', 'mint-caf', 'zinc-zone'])
    expect(stores[0]).toMatchObject({ target: 'space-o1', spaceId: 'space-o1', levelId: 'main', tier: 'low', sells: ['jewelry', 'beads', 'gifts'] })
    expect(stores[1].group).toBe('Food')
  })

  it('takes the tier and hours the venue reports over the tenant record', () => {
    const hours = [null, null, null, null, null, null, null] as const
    const source = { ...fakeSource({}), occupants: () => [occupant('o1', 'Alder Beads', { tier: 'high', hours: [...hours] })] }
    expect(buildDirectory(source)[0]).toMatchObject({ tier: 'high', hours: [...hours] })
  })
})
