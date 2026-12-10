import { describe, expect, it } from 'vitest'
import { activeIntent } from './useIntent'

describe('useIntent', () => {
  it('intent expires after TTL without a reload', () => {
    const at = Date.parse('2026-01-12T14:00:00Z')
    const hour = 3_600_000
    const stored = { id: 'bite' as const, at }
    expect(activeIntent(stored, at + 3 * hour)?.id).toBe('bite')
    // Same stored value, a later clock: gone, with no reload in between.
    expect(activeIntent(stored, at + 4 * hour + 1)).toBeUndefined()
    expect(activeIntent(undefined, at)).toBeUndefined()
  })
})
