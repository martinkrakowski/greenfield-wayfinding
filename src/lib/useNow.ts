import { useEffect, useMemo, useState } from 'react'
import { shiftedNow } from './hours'
import { urlClock, useSettings } from './settings'

export type ClockSource = 'url' | 'demo' | 'real'

/**
 * The time used for opening hours, and where it came from. A `?at=` URL parameter wins, then the
 * demo clock from Demo settings, then real time (refreshed each minute).
 */
export function useNow(): { now: Date; source: ClockSource } {
  const { settings } = useSettings()
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000)
    return () => clearInterval(t)
  }, [])
  return useMemo(() => {
    void tick
    const url = urlClock()
    if (url) return { now: shiftedNow(url.time, url.day), source: 'url' as const }
    if (settings.clock === 'demo') return { now: shiftedNow(settings.time, settings.day), source: 'demo' as const }
    return { now: new Date(), source: 'real' as const }
  }, [tick, settings.clock, settings.time, settings.day])
}
