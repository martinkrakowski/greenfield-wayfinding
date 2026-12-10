import { mallDay } from './hours'
import { sessionId, type Source, type Variant } from './metrics'

/**
 * Redeemable check-in. A till QR opens the app at `?checkin=<signed store token>`; the app posts
 * the token to POST /api/redeem, which verifies it. The device remembers the answer for the mall
 * day so the coupon shows as redeemed and a second check-in is not sent. Nothing here is a nudge:
 * the holdout group checks in the same way.
 */

export type CheckinState = { day: number; store: string }
export type CheckinResult =
  | { kind: 'redeemed'; store: string }
  | { kind: 'already'; store?: string }
  | { kind: 'invalid' }
  | { kind: 'unavailable' }

/** Verified counts from `GET /api/redeem/summary`. */
export type CheckinSummary = { verified: Record<Variant, number>; redemptions: Record<Variant, number> }

type Store = Pick<Storage, 'getItem' | 'setItem'>
const KEY = 'greenfield.checkin'
const TOKEN_RE = /^[A-Za-z0-9_-]{1,300}\.[A-Za-z0-9_-]{1,100}$/

const deviceStorage = (): Store | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/** The token in a URL query string, or undefined when absent or not shaped like a token. */
export function tokenFromSearch(search: string): string | undefined {
  const t = new URLSearchParams(search).get('checkin')
  return t && TOKEN_RE.test(t) ? t : undefined
}

/** The store name inside a token (unverified: the server checks the signature), or undefined. */
export function storeFromToken(token: string): string | undefined {
  try {
    const b64 = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    return new TextDecoder().decode(bytes) || undefined
  } catch {
    return undefined
  }
}

/** The store this device checked in at today (mall time), or undefined. */
export function checkedInToday(now: Date, store: Store | undefined = deviceStorage()): string | undefined {
  try {
    const raw: unknown = JSON.parse(store?.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return undefined
    const r = raw as Partial<CheckinState>
    return r.day === mallDay(now) && typeof r.store === 'string' ? r.store : undefined
  } catch {
    return undefined
  }
}

export function rememberCheckin(now: Date, storeName: string, store: Store | undefined = deviceStorage()): void {
  try {
    store?.setItem(KEY, JSON.stringify({ day: mallDay(now), store: storeName } satisfies CheckinState))
  } catch {
    // Storage blocked: the server still enforces one a day.
  }
}

/** Send a scanned token. Never throws. */
export async function submitCheckin(token: string, ctx: { variant: Variant; forced: boolean; source: Source; coupon: boolean }, now: Date = new Date()): Promise<CheckinResult> {
  const before = checkedInToday(now)
  if (before) return { kind: 'already', store: before }
  try {
    const res = await fetch('/api/redeem', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, sid: sessionId(), variant: ctx.variant, forced: ctx.forced, source: ctx.source, coupon: ctx.coupon }),
    })
    const j: unknown = await res.json().catch(() => undefined)
    if (res.ok && j && typeof j === 'object' && typeof (j as { store?: unknown }).store === 'string') {
      const storeName = (j as { store: string }).store
      rememberCheckin(now, storeName)
      return { kind: 'redeemed', store: storeName }
    }
    if (res.status === 409) return { kind: 'already' }
    if (res.status === 403 || res.status === 400) return { kind: 'invalid' }
  } catch {
    // fall through
  }
  return { kind: 'unavailable' }
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0)
const pair = (x: unknown): Record<Variant, number> => {
  const o = x && typeof x === 'object' ? (x as Record<string, unknown>) : {}
  return { nudged: num(o.nudged), holdout: num(o.holdout) }
}

/** Read `GET /api/redeem/summary`; undefined when the API is unavailable or answers something else. */
export async function fetchCheckinSummary(signal?: AbortSignal): Promise<CheckinSummary | undefined> {
  try {
    const res = await fetch('/api/redeem/summary', { signal })
    if (!res.ok) return undefined
    const j: unknown = await res.json()
    if (!j || typeof j !== 'object' || (j as { ok?: unknown }).ok !== true) return undefined
    const o = j as Record<string, unknown>
    return { verified: pair(o.verified), redemptions: pair(o.redemptions) }
  } catch {
    return undefined
  }
}
