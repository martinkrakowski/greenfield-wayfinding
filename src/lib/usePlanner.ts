import { useCallback, useRef, useState } from 'react'
import { MAX_STOPS, storeSlug, type PlanStop, type Trip } from './plan'
import { alternativesFor, planOnDevice } from './planner'
import { requestPlan } from './plan-sse'
import { openStatus } from './hours'
import type { Store } from './stores'
import type { PlanSheetProposal } from '../components/PlanSheet'

/** A proposal with each stop resolved to a map store. */
type Draft = { text: string; source: 'ai' | 'device'; summary: string; notice?: string; home: boolean; stops: { store: Store; need: string }[] }

const NOTICE: Record<string, string> = {
  'over-budget': 'The AI planner is resting for today, so this was planned on your device.',
  'rate-limited': 'Lots of requests right now, so this was planned on your device.',
  timeout: 'The AI planner took too long, so this was planned on your device.',
}
const FALLBACK_NOTICE = 'The AI planner isn’t available, so this was planned on your device.'

/**
 * "Plan my trip": runs the AI planner (or the on-device one), resolves its stops to open map
 * stores, lets the shopper swap or remove stops, and turns the result into a Trip.
 */
export function usePlanner(opts: { stores: Store[]; now: Date; useAi: boolean; respectHours: boolean }) {
  const { stores, now, useAi, respectHours } = opts
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [streamed, setStreamed] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const abortRef = useRef<AbortController | null>(null)

  const isOpenNow = useCallback((s: Store) => !respectHours || openStatus(s.displayName, now).open, [respectHours, now])

  /** Slugs from either planner -> open map stores, de-duplicated, capped. */
  const resolve = useCallback(
    (stops: PlanStop[]) => {
      const bySlug = new Map(stores.map((s) => [storeSlug(s.displayName), s]))
      const out: { store: Store; need: string }[] = []
      for (const p of stops) {
        const store = bySlug.get(p.slug)
        if (!store || !isOpenNow(store) || out.some((o) => o.store.id === store.id)) continue
        out.push({ store, need: p.need })
        if (out.length >= MAX_STOPS) break
      }
      return out
    },
    [stores, isOpenNow],
  )

  const planLocally = useCallback(
    (text: string, notice?: string): Draft => {
      const r = planOnDevice(text, stores, now, { respectHours })
      return { text, source: 'device', summary: r.summary, notice, home: r.home, stops: resolve(r.stops) }
    },
    [stores, now, respectHours, resolve],
  )

  const submit = useCallback(
    async (text: string) => {
      abortRef.current?.abort()
      setDraft(undefined)
      setStreamed('')
      if (!useAi) {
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
      const resolved = resolve(result.stops)
      // The AI named nothing usable (unknown or closed stores): fall back rather than show an empty plan.
      if (resolved.length === 0 && !result.home) {
        setDraft(planLocally(text, FALLBACK_NOTICE))
        return
      }
      setDraft({ text, source: 'ai', summary: prose.trim(), home: result.home, stops: resolved })
    },
    [useAi, planLocally, resolve],
  )

  const swap = useCallback(
    (i: number) => {
      setDraft((d) => {
        if (!d) return d
        const stop = d.stops[i]
        const exclude = d.stops.map((s) => s.store.displayName)
        const alt = alternativesFor(stop.need, stores, now, exclude)[0]
        if (!alt) return d
        const stops = d.stops.map((s, j) => (j === i ? { store: alt, need: s.need } : s))
        return { ...d, stops }
      })
    },
    [stores, now],
  )

  const remove = useCallback((i: number) => setDraft((d) => (d ? { ...d, stops: d.stops.filter((_, j) => j !== i) } : d)), [])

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
      notice: draft.notice,
      home: draft.home,
      homeLabel,
      stops: draft.stops.map((s) => ({ slug: storeSlug(s.store.displayName), name: s.store.displayName, need: s.need })),
    }

  return { open, busy, streamed, openSheet, close, submit, swap, remove, toTrip, proposal }
}
