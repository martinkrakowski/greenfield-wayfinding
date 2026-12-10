import { describe, expect, it } from 'vitest'
import { fetchReport, parseReport, rowsForWeek } from './report'

const row = (over: Record<string, unknown> = {}) => ({ week: '2026-12-07', slug: 'a', name: 'A', quiet: true, impressions: 0, taps: 0, arrivals: 0, verified: 0, lift: null, ...over })
const reply = (status: number, body: unknown = {}) => (() => Promise.resolve(new Response(JSON.stringify(body), { status }))) as typeof fetch

describe('report', () => {
  it('keeps well-formed rows and drops the rest', () => {
    const r = parseReport({ weeks: ['2026-12-07', 3], rows: [row({ impressions: 4 }), { week: 1 }, row({ slug: 'b', lift: Number.NaN, taps: -2 })] })
    expect(r?.weeks).toEqual(['2026-12-07'])
    expect(r?.rows).toHaveLength(2)
    expect(r?.rows[1]).toMatchObject({ lift: null, taps: 0 })
    expect(parseReport({ rows: 'x' })).toBeUndefined()
  })

  it('lists one week most-shown first', () => {
    const report = parseReport({ weeks: ['w2', 'w1'], rows: [row({ week: 'w1', name: 'B', impressions: 1 }), row({ week: 'w1', name: 'C', impressions: 5 }), row({ week: 'w2' })] })!
    expect(rowsForWeek(report, 'w1').map((r) => r.name)).toEqual(['C', 'B'])
  })

  it('tells a wrong secret from an unset one from a failure', async () => {
    expect(await fetchReport('s', reply(401))).toEqual({ ok: false, reason: 'unauthorized' })
    expect(await fetchReport('s', reply(503))).toEqual({ ok: false, reason: 'unavailable' })
    expect(await fetchReport('s', reply(500))).toEqual({ ok: false, reason: 'failed' })
    expect(await fetchReport('s', reply(200, { nope: true }))).toEqual({ ok: false, reason: 'failed' })
    expect(await fetchReport('s', reply(200, { weeks: ['w'], rows: [row()] }))).toMatchObject({ ok: true })
  })
})
