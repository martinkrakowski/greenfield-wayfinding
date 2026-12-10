import { useCallback, useState } from 'react'
import { countIntent } from '../lib/metrics'
import { intentById, type Intent, type IntentId } from '../config/intents'

const KEY = 'greenfield.intent'
/** A visit, not forever: next week's trip may be a different kind of visit. */
const TTL_MS = 4 * 60 * 60 * 1000

function load(): Intent | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id?: unknown; at?: unknown } | null
    if (!raw || typeof raw.id !== 'string' || typeof raw.at !== 'number' || Date.now() - raw.at > TTL_MS) return undefined
    return intentById(raw.id)
  } catch {
    return undefined
  }
}

/** The visitor's chosen intent for this visit, kept on the phone only. */
export function useIntent(): { intent: Intent | undefined; setIntent: (id: IntentId | undefined) => void } {
  const [intent, setIntent] = useState<Intent | undefined>(load)
  const choose = useCallback((id: IntentId | undefined) => {
    const next = intentById(id)
    setIntent(next)
    if (next) countIntent(next.id)
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify({ id: next.id, at: Date.now() }))
      else localStorage.removeItem(KEY)
    } catch {
      // Private mode: the choice still applies for this page load.
    }
  }, [])
  return { intent, setIntent: choose }
}
