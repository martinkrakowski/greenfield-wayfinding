/**
 * The places a visitor has arrived at during this visit, newest first, kept on the device.
 *
 * localStorage, not sessionStorage: on phones a "session" ends whenever the browser drops the
 * tab, which happens mid-visit. Entries expire after VISIT_HOURS instead, so the list is this
 * trip to the mall, not last month's. Only store IDs are kept; names come from the live map.
 */
const KEY = 'greenfield.visited'
const VISIT_HOURS = 12
const MAX = 8
/** Store IDs come from the map; anything else is never read or written. */
const ID = /^[\w-]{1,128}$/

export type Visit = { id: string; at: number }

export function loadVisits(now = Date.now()): Visit[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw
      .filter((v): v is Visit => !!v && typeof v.id === 'string' && ID.test(v.id) && typeof v.at === 'number')
      .filter((v) => now - v.at < VISIT_HOURS * 3_600_000)
  } catch {
    return []
  }
}

/** Record an arrival; a repeat visit moves to the top instead of appearing twice. */
export function recordVisit(id: string, now = Date.now()): Visit[] {
  const next = [{ id, at: now }, ...loadVisits(now).filter((v) => v.id !== id)].slice(0, MAX)
  save(next)
  return next
}

export function clearVisits(): Visit[] {
  save([])
  return []
}

function save(v: Visit[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v.filter((x) => ID.test(x.id) && Number.isFinite(x.at))))
  } catch {
    /* private mode: history just isn't remembered */
  }
}
