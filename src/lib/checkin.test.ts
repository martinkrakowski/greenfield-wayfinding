import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Listing } from '../venues/types'
import { checkedInToday, couponOnOffer, fetchCheckinSummary, rememberCheckin, storeFromToken, submitCheckin, tokenFromSearch } from './checkin'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const NOW = new Date('2026-12-14T17:00:00Z')
const NEXT_DAY = new Date('2026-12-15T17:00:00Z')
const ctx = { variant: 'holdout', forced: false, source: 'deals', coupon: true } as const

afterEach(() => vi.unstubAllGlobals())

describe('check-in link', () => {
  it('reads a well-formed token from the query string', () => {
    expect(tokenFromSearch('?checkin=U29hcCBTdG9w.abc_-123')).toBe('U29hcCBTdG9w.abc_-123')
    expect(tokenFromSearch('?checkin=<script>')).toBeUndefined()
    expect(tokenFromSearch('?e=1')).toBeUndefined()
  })
})

describe('token', () => {
  it('reads the store id out of a token, including non-ASCII', () => {
    const enc = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(storeFromToken(`${enc('occ-cinder-vinyl')}.sig`)).toBe('occ-cinder-vinyl')
    expect(storeFromToken(`${enc('Café')}.sig`)).toBe('Café')
    expect(storeFromToken('!!!')).toBeUndefined()
  })
})

describe('device check-in memory', () => {
  it('lasts for the mall day and no longer', () => {
    const store = memory()
    expect(checkedInToday(NOW, store)).toBeUndefined()
    rememberCheckin(NOW, 'occ-tallow-sage', store)
    expect(checkedInToday(NOW, store)).toBe('occ-tallow-sage')
    expect(checkedInToday(NEXT_DAY, store)).toBeUndefined()
  })
})

describe('submitCheckin', () => {
  it('a check-in link shows the coupon as redeemed: the server answer names the store', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, id: 'occ-tallow-sage', store: 'Tallow & Sage Soap Works', status: 'redeemed' }), { status: 200 })))
    const r = await submitCheckin('a.b', ctx, NOW)
    expect(r).toEqual({ kind: 'redeemed', store: 'occ-tallow-sage', name: 'Tallow & Sage Soap Works' })
    const body = JSON.parse((vi.mocked(fetch).mock.calls[0][1] as RequestInit).body as string)
    expect(body).toMatchObject({ token: 'a.b', variant: 'holdout', source: 'deals', coupon: true })
  })

  it('maps refusals and outages without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":"already-redeemed"}', { status: 409 })))
    expect(await submitCheckin('a.b', ctx, NEXT_DAY)).toEqual({ kind: 'already' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":"invalid-token"}', { status: 403 })))
    expect(await submitCheckin('a.b', ctx, NEXT_DAY)).toEqual({ kind: 'invalid' })
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
    expect(await submitCheckin('a.b', ctx, NEXT_DAY)).toEqual({ kind: 'unavailable' })
  })

  it('reads the summary and ignores a bad answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, verified: { nudged: 3, holdout: 1 }, redemptions: { nudged: 2 } }), { status: 200 })))
    expect(await fetchCheckinSummary()).toEqual({ verified: { nudged: 3, holdout: 1 }, redemptions: { nudged: 2, holdout: 0 } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    expect(await fetchCheckinSummary()).toBeUndefined()
  })
})

describe('coupon check', () => {
  const enc = (t: string) => btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const coupon: Listing = { id: 'cp-cinder', store: 'occ-cinder-vinyl', kind: 'coupon', title: '$5 off' }

  it('checkin: the coupon check uses the store id in the token', () => {
    expect(couponOnOffer(`${enc('occ-cinder-vinyl')}.sig`, [coupon], NOW)).toBe(true)
    expect(couponOnOffer(`${enc('occ-tallow-sage')}.sig`, [coupon], NOW)).toBe(false)
    expect(couponOnOffer(`${enc('Cinder Vinyl')}.sig`, [coupon], NOW)).toBe(false)
    expect(couponOnOffer('!!!', [coupon], NOW)).toBe(false)
  })
})
