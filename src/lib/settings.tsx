import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { venue } from '../config/venue'

/**
 * Demo settings: what the "Demo settings" panel controls, kept on this device.
 *
 * This is a demo and QA aid, not shopper-facing configuration. In production the panel would be
 * removed or put behind a staff login, and the clock would always be real time.
 */
export type WalkPace = 'slow' | 'average' | 'fast'
export type TripPlanner = 'ai' | 'device'
/** 'auto' keeps the device's own measurement variant; the others force one (a demo control). */
export type VariantOverride = 'auto' | 'nudged' | 'holdout'

export type DemoSettings = {
  /** 'demo' pins the clock to `day` and `time` below; 'real' uses the mall's real local time. */
  clock: 'demo' | 'real'
  /** 0 = Sunday … 6 = Saturday. */
  day: number
  /** "HH:MM", 24h, mall-local. */
  time: string
  /** Off: every store counts as open (no "Closed" tags, no closed-store prompt). */
  respectHours: boolean
  /** The parking entrance used when the visitor hasn't picked one. */
  defaultEntrance: string
  /** Start every route as step-free. */
  stepFree: boolean
  /** Tilt the camera while stepping through directions. */
  tilt3d: boolean
  /** Low, close camera at each step, as if standing in the corridor (overrides the 40° tilt). */
  walkingView: boolean
  /** Grey out the part of the route already walked while stepping through directions. */
  showProgress: boolean
  walkPace: WalkPace
  /** Which planner "Plan my trip" uses first. 'device' never calls the server. */
  planner: TripPlanner
  /** Force the holdout (no nudges) or the nudged experience on this device, for demos. Events from a forced device stay out of the lift. */
  variant: VariantOverride
}

export const WALK_SPEED: Record<WalkPace, number> = { slow: 0.9, average: venue.walkingSpeed, fast: 1.5 }

const ENTRANCES: readonly string[] = venue.parkingEntrances.map((e) => e.id)

/** Monday, 2 pm: most stores open, and Vanessa's Craft Store (closed Mondays) shows the closed state. */
export const DEFAULT_SETTINGS: DemoSettings = {
  clock: 'demo',
  day: 1,
  time: '14:00',
  respectHours: true,
  defaultEntrance: venue.parkingEntrances[0].id,
  stepFree: false,
  tilt3d: true,
  walkingView: false,
  showProgress: true,
  walkPace: 'average',
  planner: 'ai',
  variant: 'auto',
}

const KEY = 'greenfield.demoSettings'
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

/** Read saved settings, keeping only valid values; anything else falls back to the default. */
export function loadSettings(): DemoSettings {
  let raw: Record<string, unknown> = {}
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) raw = parsed as Record<string, unknown>
  } catch {
    /* unreadable: use defaults */
  }
  const d = DEFAULT_SETTINGS
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
  return {
    clock: raw.clock === 'real' || raw.clock === 'demo' ? raw.clock : d.clock,
    day: typeof raw.day === 'number' && Number.isInteger(raw.day) && raw.day >= 0 && raw.day <= 6 ? raw.day : d.day,
    time: typeof raw.time === 'string' && HHMM.test(raw.time) ? raw.time : d.time,
    respectHours: bool(raw.respectHours, d.respectHours),
    defaultEntrance: typeof raw.defaultEntrance === 'string' && ENTRANCES.includes(raw.defaultEntrance) ? raw.defaultEntrance : d.defaultEntrance,
    stepFree: bool(raw.stepFree, d.stepFree),
    tilt3d: bool(raw.tilt3d, d.tilt3d),
    walkingView: bool(raw.walkingView, d.walkingView),
    showProgress: bool(raw.showProgress, d.showProgress),
    walkPace: raw.walkPace === 'slow' || raw.walkPace === 'fast' || raw.walkPace === 'average' ? raw.walkPace : d.walkPace,
    planner: raw.planner === 'ai' || raw.planner === 'device' ? raw.planner : d.planner,
    variant: raw.variant === 'auto' || raw.variant === 'nudged' || raw.variant === 'holdout' ? raw.variant : d.variant,
  }
}

function saveSettings(s: DemoSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* private mode: settings last until reload */
  }
}

/** A `?at=HH:MM` (and optional `&day=0-6`) URL parameter, which overrides the panel's clock. */
export function urlClock(search: string = typeof location === 'undefined' ? '' : location.search): { day?: number; time: string } | undefined {
  const p = new URLSearchParams(search)
  const at = p.get('at')
  if (!at || !HHMM.test(at)) return undefined
  const day = p.get('day')
  return { time: at, day: day !== null && /^[0-6]$/.test(day) ? Number(day) : undefined }
}

type Ctx = { settings: DemoSettings; update: (patch: Partial<DemoSettings>) => void; restore: () => void }
const SettingsContext = createContext<Ctx | null>(null)

export function SettingsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [settings, setSettings] = useState(loadSettings)
  const update = useCallback((patch: Partial<DemoSettings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch }
      saveSettings(next)
      return next
    })
  }, [])
  const restore = useCallback(() => {
    saveSettings(DEFAULT_SETTINGS)
    setSettings(DEFAULT_SETTINGS)
  }, [])
  const value = useMemo(() => ({ settings, update, restore }), [settings, update, restore])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings outside SettingsProvider')
  return ctx
}

/** Walking speed in m/s for time estimates. */
export function useWalkSpeed(): number {
  return WALK_SPEED[useSettings().settings.walkPace]
}
