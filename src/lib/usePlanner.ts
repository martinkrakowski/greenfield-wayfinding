import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_STOPS, storeSlug, type PlanStop, type Trip } from './plan'
import { alternativesFor, leftOutNotice, planOnDevice } from './planner'
import { trafficTier } from '../config/traffic'
import { requestPlan } from './plan-sse'
import { openStatus } from './hours'
import type { Store } from './stores'
import type { PlanSheetProposal } from '../components/PlanSheet'

/** A proposal with each stop resolved to a map store. */
type DraftStop = { store: Store; need: string; suggested?: boolean }
type Draft = { text: string; source: 'ai' | 'device'; summary: string; notice?: string; home: boolean; stops: DraftStop[]; dropped: string[] }

const NOTICE: Record<string, string> = {
  'over-budget': 'The AI planner is resting for today, so this was planned on your device.',
  'rate-limited': 'Lots of requests right now, so this was planned on your device.',
  timeout: 'The AI planner took too long, so this was planned on your device.',
}
/** The proposal's one-line summary after the shopper edits it (the AI's prose no longer matches). */
function describe(stops: DraftStop[], home: boolean): string {
  if (stops.length === 0) return home ? 'Just back to your car.' : 'No stops left. Try a new request.'
  const items = stops.map((s) => `${s.need} at ${s.store.displayName}`).join(', ')
  return `${stops.length} stop${stops.length === 1 ? '' : 's'}: ${items}${home ? ', then back to your car' : ''}.`
}

const FALLBACK_NOTICE = 'The AI planner isn’t available, so this was planned on your device.'

/**
 * "Plan my trip": runs the AI planner (or the on-device one), resolves its stops to open map
 * stores, lets the shopper swap or remove stops, and turns the result into a Trip.
 */
export function usePlanner(opts: { stores: Store[]; now: Date; useAi: boolean; respectHours: boolean; quietBias?: boolean }) {
  const { stores, now, respectHours } = opts
  // `quietBias` false is the measurement holdout: the AI prompt prefers quiet stores, so the holdout plans on the device, with no quiet ordering.
  const quietBias = opts.quietBias !== false
  const useAi = opts.useAi && quietBias
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [streamed, setStreamed] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const abortRef = useRef<AbortController | null>(null)
  // Leaving the page (or unmounting) cancels a plan still in flight.
  useEffect(() => () => abortRef.current?.abort(), [])

  const isOpenNow = useCallback((s: Store) => !respectHours || openStatus(s.displayName, now).open, [respectHours, now])

  /** Slugs from either planner -> open map stores, de-duplicated, capped; what was left out is named. */
  const resolve = useCallback(
    (stops: PlanStop[], source: Draft['source']) => {
      const bySlug = new Map(stores.map((s) => [storeSlug(s.displayName), s]))
      const out: DraftStop[] = []
      const dropped: string[] = []
      for (const p of stops) {
        const store = bySlug.get(p.slug)
        if (!store || out.some((o) => o.store.id === store.id)) continue
        if (!isOpenNow(store)) {
          dropped.push(`${p.need} (closed)`)
          continue
        }
        if (out.length >= MAX_STOPS) {
          dropped.push(`${p.need} (${MAX_STOPS}-stop limit)`)
          continue
        }
        // On device the planner says when it chose a quieter store among equal fits; for the AI, any low-tier stop is flagged.
        const suggested = p.suggested || (source === 'ai' && trafficTier(store.displayName) === 'low')
        out.push({ store, need: p.need, ...(suggested ? { suggested: true } : {}) })
      }
      return { stops: out, dropped }
    },
    [stores, isOpenNow],
  )

  const planLocally = useCallback(
    (text: string, notice?: string): Draft => {
      const r = planOnDevice(text, stores, now, { respectHours, quietBias })
      const resolved = resolve(r.stops, 'device')
      return { text, source: 'device', summary: r.summary, notice, home: r.home, stops: resolved.stops, dropped: [...(r.dropped ?? []), ...resolved.dropped] }
    },
    [stores, now, respectHours, quietBias, resolve],
  )

  const submit = useCallback(
    async (text: string) => {
      abortRef.current?.abort()
      setDraft(undefined)
      setStreamed('')
      if (!useAi) {
        setBusy(false)
        setDraft(planLocally(text))
        return
      }
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setBusy(true)
      let prose = ''
      const result = await requestPlan(text, (t) => {
        prose += t
        setStreamed(prose)
      }, ctrl.signal)
      if (ctrl.signal.aborted) return
      setBusy(false)
      if ('error' in result) {
        setDraft(planLocally(text, NOTICE[result.error] ?? FALLBACK_NOTICE))
        return
      }
      const resolved = resolve(result.stops, 'ai')
      // The AI named stores but none is usable (unknown or closed): fall back rather than show an empty plan.
      if (resolved.stops.length === 0 && result.stops.length > 0) {
        setDraft(planLocally(text, FALLBACK_NOTICE))
        return
      }
      setDraft({ text, source: 'ai', summary: prose.trim(), home: result.home, stops: resolved.stops, dropped: resolved.dropped })
    },
    [useAi, planLocally, resolve],
  )

  const swap = useCallback(
    (i: number) => {
      setDraft((d) => {
        if (!d) return d
        const stop = d.stops[i]
        const exclude = d.stops.map((s) => s.store.displayName)
        const alt = alternativesFor(stop.need, stores, now, exclude, respectHours, quietBias)[0]
        if (!alt) return { ...d, notice: `No other open store for ${stop.need}.` }
        const stops = d.stops.map((s, j) => (j === i ? { store: alt, need: s.need } : s))
        return { ...d, stops, summary: describe(stops, d.home), notice: undefined }
      })
    },
    [stores, now, respectHours, quietBias],
  )

  const remove = useCallback(
    (i: number) =>
      setDraft((d) => {
        if (!d) return d
        const stops = d.stops.filter((_, j) => j !== i)
        return { ...d, stops, summary: describe(stops, d.home), notice: undefined }
      }),
    [],
  )

  const openSheet = useCallback(() => setOpen(true), [])
  const close = useCallback(() => {
    abortRef.current?.abort()
    setOpen(false)
    setBusy(false)
    setStreamed('')
    setDraft(undefined)
  }, [])

  /** The accepted plan as a new, active Trip (the caller starts it). */
  const toTrip = useCallback((): Trip | undefined => {
    if (!draft || draft.stops.length === 0) return undefined
    return {
      id: `trip-${Date.now().toString(36)}`,
      at: Date.now(),
      text: draft.text.slice(0, 300),
      source: draft.source,
      home: draft.home,
      status: 'active',
      stops: draft.stops.map((s) => ({ id: s.store.id, need: s.need, done: false })),
    }
  }, [draft])

  const proposal = (homeLabel: string): PlanSheetProposal | undefined =>
    draft && {
      summary: draft.summary,
      source: draft.source,
      notice: [draft.notice, leftOutNotice(draft.dropped)].filter(Boolean).join(' ') || undefined,
      home: draft.home,
      homeLabel,
      stops: draft.stops.map((s) => ({ slug: storeSlug(s.store.displayName), name: s.store.displayName, need: s.need, suggested: s.suggested })),
    }

  return { open, busy, streamed, openSheet, close, submit, swap, remove, toTrip, proposal }
}
