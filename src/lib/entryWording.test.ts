import { describe, expect, it } from 'vitest'
import { backLabel, farewellLead, headBackLabel } from './entryWording'

describe('entry wording', () => {
  it('names the transit stop and never a car there', () => {
    expect(backLabel('transit', 'Transit Plaza')).toBe('Back to Transit Plaza')
    expect(headBackLabel('transit', 'Transit Plaza')).toBe('Head back to Transit Plaza')
    expect(farewellLead('transit', 'Transit Plaza')).toBe('You’re back at Transit Plaza')
  })

  it('keeps the car wording for parking and street entrances', () => {
    expect(farewellLead('parking', 'Parking P1-A')).toBe('You’re back at your car')
    expect(farewellLead(undefined, 'North Entrance')).toBe('You’re back at your car')
    expect(backLabel('parking', 'Parking P1-A')).toBe('Back to my car')
  })
})
