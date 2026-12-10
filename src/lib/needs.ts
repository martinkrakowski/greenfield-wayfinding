import { setLiveNeeds } from '../config/traffic'
import { venue } from '../config/venue'

const TIMEOUT_MS = 1500

/**
 * Fetch this mall's weekly need scores from GET /api/needs and install them. Any failure (offline,
 * non-200, bad shape, slow) leaves the bundled scores in place: the app never waits on this longer
 * than TIMEOUT_MS and never errors because of it. Returns whether live scores were installed.
 */
export async function loadLiveNeeds(fetcher: typeof fetch = fetch, mapId: string = venue.mapId): Promise<boolean> {
  try {
    const res = await fetcher(`/api/needs?map=${encodeURIComponent(mapId)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!res.ok) return false
    const body: unknown = await res.json()
    const needs = (body as { needs?: Record<string, { score?: unknown }> } | null)?.needs
    if (!needs || typeof needs !== 'object') return false
    const scores: Record<string, number> = {}
    for (const [id, v] of Object.entries(needs)) {
      const score = v?.score
      if (typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 1) scores[id] = score
    }
    setLiveNeeds(scores)
    return true
  } catch {
    return false
  }
}
