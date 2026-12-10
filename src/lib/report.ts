/** The leasing report from GET /api/report (see server/routes/report.js), checked on arrival. */
export type ReportRow = {
  week: string
  slug: string
  name: string
  quiet: boolean
  impressions: number
  taps: number
  arrivals: number
  verified: number
  /** Arrivals per nudged device minus arrivals per holdout device; null until both groups had a device. */
  lift: number | null
}
export type Report = { weeks: string[]; rows: ReportRow[] }
export type ReportResult = { ok: true; report: Report } | { ok: false; reason: 'unauthorized' | 'unavailable' | 'failed' }

const REPORT_URL = '/api/report'
const HEADER = 'x-report-secret'

const count = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0)
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

function parseRow(x: unknown): ReportRow | undefined {
  if (!isObj(x) || typeof x.week !== 'string' || typeof x.slug !== 'string' || typeof x.name !== 'string') return undefined
  const lift = typeof x.lift === 'number' && Number.isFinite(x.lift) ? x.lift : null
  return {
    week: x.week,
    slug: x.slug,
    name: x.name,
    quiet: x.quiet === true,
    impressions: count(x.impressions),
    taps: count(x.taps),
    arrivals: count(x.arrivals),
    verified: count(x.verified),
    lift,
  }
}

/** A report from the API's JSON, or undefined when it is not that shape. */
export function parseReport(body: unknown): Report | undefined {
  if (!isObj(body) || !Array.isArray(body.rows) || !Array.isArray(body.weeks)) return undefined
  const rows = body.rows.map(parseRow).filter((r): r is ReportRow => r !== undefined)
  const weeks = body.weeks.filter((w): w is string => typeof w === 'string')
  return { weeks, rows }
}

export async function fetchReport(secret: string, fetcher: typeof fetch = fetch): Promise<ReportResult> {
  try {
    const res = await fetcher(REPORT_URL, { headers: { [HEADER]: secret } })
    if (res.status === 401) return { ok: false, reason: 'unauthorized' }
    if (res.status === 503) return { ok: false, reason: 'unavailable' }
    if (!res.ok) return { ok: false, reason: 'failed' }
    const report = parseReport(await res.json())
    return report ? { ok: true, report } : { ok: false, reason: 'failed' }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/** The CSV text, or undefined on any failure. */
export async function fetchReportCsv(secret: string, fetcher: typeof fetch = fetch): Promise<string | undefined> {
  try {
    const res = await fetcher(`${REPORT_URL}.csv`, { headers: { [HEADER]: secret } })
    return res.ok ? await res.text() : undefined
  } catch {
    return undefined
  }
}

/** One week's rows, most-shown first. */
export const rowsForWeek = (report: Report, week: string): ReportRow[] => report.rows.filter((r) => r.week === week).sort((a, b) => b.impressions - a.impressions || a.name.localeCompare(b.name))

export const REASON_TEXT: Record<Exclude<ReportResult, { ok: true }>['reason'], string> = {
  unauthorized: 'That secret was not accepted.',
  unavailable: 'The report is not set up on this server (no REPORT_SECRET).',
  failed: 'The report could not be loaded. Try again.',
}
