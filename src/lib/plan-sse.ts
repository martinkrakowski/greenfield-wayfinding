import type { PlanErrorCode, PlanEvent, PlanStop } from './plan'

/**
 * Client for POST /api/plan (see the contract in `plan.ts`). Streams the model's prose through
 * `onDelta` and resolves with the planned stops, or with an error code the caller can fall back on.
 */

export const PLAN_TIMEOUT_MS = 6000

const ERROR_CODES: readonly PlanErrorCode[] = [
  'invalid',
  'rate-limited',
  'over-budget',
  'unavailable',
  'no-plan',
  'upstream',
  'network',
  'timeout',
]

const isPlanErrorCode = (value: unknown): value is PlanErrorCode =>
  typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value)

/**
 * Incremental SSE parser for plan events: feed it chunks, it emits validated events.
 * Buffers an incomplete trailing block across chunks, normalizes CRLF, and ignores malformed
 * or non-data lines instead of throwing. Ported from martin-krakowski.com's `createSseParser`.
 */
export const createPlanSseParser = () => {
  let buffer = ''
  let events: PlanEvent[] = []

  const parseBlock = (block: string) => {
    for (const line of block.split('\n')) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (!data) continue
      let parsed: unknown
      try {
        parsed = JSON.parse(data)
      } catch {
        continue
      }
      const event = validatePlanEvent(parsed)
      if (event) events.push(event)
    }
  }

  return {
    /** Feed a raw chunk; returns the validated events it completed. */
    push(chunk: string): PlanEvent[] {
      events = []
      buffer = (buffer + chunk).replace(/\r\n/g, '\n')
      let idx
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        parseBlock(buffer.slice(0, idx))
        buffer = buffer.slice(idx + 2)
      }
      return events
    },
  }
}

const validateStops = (raw: unknown): PlanStop[] | null => {
  if (!Array.isArray(raw)) return null
  const stops: PlanStop[] = []
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) return null
    const record = entry as Record<string, unknown>
    if (typeof record.slug !== 'string' || typeof record.need !== 'string') return null
    stops.push({ slug: record.slug, need: record.need })
  }
  return stops
}

const validatePlanEvent = (parsed: unknown): PlanEvent | null => {
  if (typeof parsed !== 'object' || parsed === null) return null
  const record = parsed as Record<string, unknown>
  if (record.type === 'delta' && typeof record.text === 'string') {
    return { type: 'delta', text: record.text }
  }
  if (record.type === 'done' && typeof record.plan === 'object' && record.plan !== null) {
    const plan = record.plan as Record<string, unknown>
    const stops = validateStops(plan.stops)
    if (!stops || typeof plan.home !== 'boolean') return null
    return { type: 'done', plan: { stops, home: plan.home } }
  }
  if (record.type === 'error' && (record.code === 'no-plan' || record.code === 'upstream')) {
    return { type: 'error', code: record.code }
  }
  return null
}

/**
 * Ask the AI planner for a trip. Resolves once: with the plan on `done`, with the server's code on
 * an error event or a non-200 answer, `upstream` when the stream ends without `done`, `network` when
 * the request fails, and `timeout` when no answer completes within PLAN_TIMEOUT_MS. The caller's
 * `signal` aborts the request; the resolved value is then `network`, which the caller ignores.
 */
export async function requestPlan(
  text: string,
  onDelta: (t: string) => void,
  signal: AbortSignal,
): Promise<{ stops: PlanStop[]; home: boolean } | { error: PlanErrorCode }> {
  const controller = new AbortController()
  let timedOut = false
  const abortFromCaller = () => controller.abort()
  if (signal.aborted) controller.abort()
  else signal.addEventListener('abort', abortFromCaller, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, PLAN_TIMEOUT_MS)

  const cleanup = () => {
    clearTimeout(timer)
    signal.removeEventListener('abort', abortFromCaller)
  }

  try {
    let response: Response
    try {
      response = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      })
    } catch {
      return { error: timedOut ? 'timeout' : 'network' }
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { code?: unknown } | null
      if (timedOut) return { error: 'timeout' }
      return { error: isPlanErrorCode(body?.code) ? body.code : 'unavailable' }
    }
    if (!response.body) return { error: 'upstream' }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    const parser = createPlanSseParser()
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        for (const event of parser.push(decoder.decode(value, { stream: true }))) {
          if (event.type === 'delta') {
            try {
              onDelta(event.text)
            } catch {
              /* a throwing caller must not change the outcome of the stream */
            }
          } else if (event.type === 'done') {
            void reader.cancel().catch(() => undefined)
            return event.plan
          } else {
            void reader.cancel().catch(() => undefined)
            return { error: event.code }
          }
        }
      }
    } catch {
      return { error: timedOut ? 'timeout' : 'network' }
    }
    // The stream ended without a `done` event.
    return { error: timedOut ? 'timeout' : 'upstream' }
  } finally {
    cleanup()
  }
}
