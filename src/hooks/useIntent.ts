import { useCallback, useEffect, useRef, useState } from 'react'
import { useMeasure } from '../lib/useMeasure'
import { intentById, type Intent, type IntentId } from '../config/intents'

const KEY = 'greenfield.intent'
/** A visit, not forever: next week's trip may be a different kind of visit. */
const TTL_MS = 4 * 60 * 60 * 1000

type Stored = { id: IntentId; at: number }

function load(): Stored | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id?: unknown; at?: unknown } | null
    if (!raw || typeof raw.id !== 'string' || typeof raw.at !== 'number' || !intentById(raw.id)) return undefined
    return { id: raw.id as IntentId, at: raw.at }
  } catch {
    return undefined
  }
}

/** The stored choice if it is still inside its visit at `nowMs`, else undefined. */
export function activeIntent(stored: Stored | undefined, nowMs: number): Intent | undefined {
  return stored && nowMs - stored.at <= TTL_MS ? intentById(stored.id) : undefined
}

/**
 * The visitor's chosen intent for this visit, kept on the phone only. It expires 4 hours after it
 * was chosen, measured on the app's clock (`now`), so it lapses live without a reload.
 */
export function useIntent(now: Date): { intent: Intent | undefined; setIntent: (id: IntentId | undefined) => void } {
  const [stored, setStored] = useState<Stored | undefined>(load)
  const { track } = useMeasure()
  const nowRef = useRef(now)
  useEffect(() => {
    nowRef.current = now
  }, [now])
  const choose = useCallback((id: IntentId | undefined) => {
    const next = intentById(id)
    const at = nowRef.current.getTime()
    setStored(next ? { id: next.id, at } : undefined)
    if (next) track({ type: 'intent', intent: next.id })
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify({ id: next.id, at }))
      else localStorage.removeItem(KEY)
    } catch {
      // Private mode: the choice still applies for this page load.
    }
  }, [track])
  return { intent: activeIntent(stored, now.getTime()), setIntent: choose }
}
