import { useMemo } from 'react'
import { effectiveVariant, track, type TrackedEvent, type Variant } from './metrics'
import { useSettings } from './settings'

/**
 * This device's variant (the Demo setting can override it) and a `track` bound to it. `nudged` is
 * false in the holdout, where Discover, the browsing loop, nearby tier weighting and the planner's
 * quiet bias are all off.
 */
export function useMeasure(): { variant: Variant; forced: boolean; nudged: boolean; track: (e: TrackedEvent) => void } {
  const { settings } = useSettings()
  const { variant, forced } = effectiveVariant(settings.variant)
  return useMemo(() => ({ variant, forced, nudged: variant === 'nudged', track: (e: TrackedEvent) => track(e, { variant, forced }) }), [variant, forced])
}
