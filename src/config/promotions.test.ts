import { describe, expect, it } from 'vitest'
import { activeAt, inDateWindow, promoFor, windowLabel } from './promotions'

// Toronto is UTC-5 in winter, UTC-5 on these dates: 14:00Z is 09:00 mall time, 19:00Z is 14:00.
const mon9 = new Date('2026-01-12T14:00:00Z')
const mon14 = new Date('2026-01-12T19:00:00Z')
const sat13 = new Date('2026-01-17T18:00:00Z')

describe('promotions', () => {
  it('promo inactive outside its window', () => {
    const cookie = promoFor("Lyn's Bakery")!.promo!
    expect(activeAt(cookie, mon9)).toBe(true)
    expect(activeAt(cookie, mon14)).toBe(false)

    const workshop = promoFor('Bead Boutique')!.promo!
    expect(activeAt(workshop, sat13)).toBe(true)
    expect(activeAt(workshop, mon14)).toBe(false)

    // Dates are inclusive and read on the mall's calendar: 04:30Z on the 14th is still the 13th in Toronto.
    const notebooks = { ends: '2026-01-13' }
    expect(activeAt(notebooks, new Date('2026-01-14T04:30:00Z'))).toBe(true)
    expect(activeAt(notebooks, new Date('2026-01-14T05:30:00Z'))).toBe(false)
    expect(inDateWindow({ starts: '2026-01-13' }, mon14)).toBe(false)
  })

  it('generates its wording from the fields', () => {
    expect(windowLabel({ until: '11:00' }, mon9)).toBe('Until 11 am daily')
    expect(windowLabel({ ends: '2026-01-18' }, mon9)).toBe('Ends Sunday')
    expect(windowLabel({ ends: '2026-12-31' }, mon9)).toBe('Ends Dec 31')
    expect(windowLabel({ starts: '2026-01-12', ends: '2026-01-12' }, mon9)).toBe('Today only')
    expect(windowLabel({}, mon9)).toBe('')
  })
})
