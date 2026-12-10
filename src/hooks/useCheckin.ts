import { useEffect, useRef, useState } from 'react'
import { checkedInToday, storeFromToken, submitCheckin, tokenFromSearch, type CheckinResult } from '../lib/checkin'
import { inDateWindow, listings } from '../config/promotions'
import { tenantIdForName } from '../config/tenants'
import { effectiveVariant, peekSource } from '../lib/metrics'
import type { VariantOverride } from '../lib/settings'

/**
 * Handles a till check-in link (`?checkin=<token>`) once, at load: removes the token from the
 * address bar, sends it to the server, remembers the answer for the day and opens Deals so the
 * shopper sees the coupon marked redeemed. `store` is today's check-in on this device.
 */
export function useCheckin(now: Date, override: VariantOverride, onResult: () => void) {
  const [result, setResult] = useState<CheckinResult>()
  const [store, setStore] = useState(() => checkedInToday(new Date()))
  const started = useRef(false)
  // The link is handled once, at load, with the values of that first render.
  const first = useRef({ now, override, onResult })

  useEffect(() => {
    if (started.current) return
    const token = tokenFromSearch(globalThis.location.search)
    if (!token) return
    started.current = true
    const url = new URL(globalThis.location.href)
    url.searchParams.delete('checkin')
    globalThis.history.replaceState(null, '', url)
    const { variant, forced } = effectiveVariant(first.current.override)
    // A redemption is counted only when the store the token names has a coupon on offer today.
    const name = storeFromToken(token)
    const storeId = name === undefined ? undefined : tenantIdForName(name)
    const coupon = listings().some((l) => l.kind === 'coupon' && l.store === storeId && inDateWindow(l, first.current.now))
    void submitCheckin(token, { variant, forced, source: peekSource() ?? (coupon ? 'deals' : 'map'), coupon }).then((r) => {
      setResult(r)
      if (r.kind === 'redeemed') setStore(r.store)
      else if (r.kind === 'already') setStore((s) => r.store ?? s ?? checkedInToday(new Date()))
      first.current.onResult()
    })
  }, [])

  return { result, store }
}
