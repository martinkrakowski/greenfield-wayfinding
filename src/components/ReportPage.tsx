import { useState, type FormEvent } from 'react'
import { fetchReport, fetchReportCsv, REASON_TEXT, rowsForWeek, type Report } from '../lib/report'

const liftText = (lift: number | null): string => {
  if (lift === null) return 'n/a'
  return `${lift > 0 ? '+' : ''}${lift.toFixed(2)}`
}

function saveCsv(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'leasing-report.csv'
  a.click()
  URL.revokeObjectURL(url)
}

/** The leasing dashboard at /report: per quiet tenant per week, behind a shared secret kept only in this page's memory. */
export function ReportPage() {
  const [secret, setSecret] = useState('')
  const [report, setReport] = useState<Report>()
  const [week, setWeek] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const load = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    const res = await fetchReport(secret)
    setBusy(false)
    if (!res.ok) {
      setReport(undefined)
      setError(REASON_TEXT[res.reason])
      return
    }
    setReport(res.report)
    setWeek(res.report.weeks[0] ?? '')
  }

  const download = async () => {
    const text = await fetchReportCsv(secret)
    if (text) saveCsv(text)
    else setError(REASON_TEXT.failed)
  }

  const rows = report ? rowsForWeek(report, week) : []
  return (
    <main className="mx-auto max-w-4xl p-4 text-sm">
      <h1 className="text-xl font-semibold">Leasing report</h1>
      <p className="mt-1 text-gray-600">Exposure each quiet tenant received from the browsing loop, week by week, with lift against the holdout.</p>
      <form onSubmit={load} className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span>Report secret</span>
          <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" className="rounded border border-gray-300 px-2 py-1" />
        </label>
        <button type="submit" disabled={busy || secret === ''} className="rounded bg-gray-900 px-3 py-1.5 text-white disabled:opacity-50">
          {busy ? 'Loading' : 'Show report'}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-red-700">
          {error}
        </p>
      )}
      {report && (
        <section className="mt-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <span>Week of</span>
              <select value={week} onChange={(e) => setWeek(e.target.value)} className="rounded border border-gray-300 px-2 py-1">
                {report.weeks.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => void download()} className="rounded border border-gray-300 px-3 py-1.5">
              Download CSV
            </button>
          </div>
          <table className="mt-3 w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-gray-300">
                <th className="py-1 pr-2">Tenant</th>
                <th className="px-2 text-right">Impressions</th>
                <th className="px-2 text-right">Taps</th>
                <th className="px-2 text-right">Arrivals</th>
                <th className="px-2 text-right">Verified</th>
                <th className="pl-2 text-right">Lift</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.slug} className="border-b border-gray-100">
                  <td className="py-1 pr-2">
                    {r.name}
                    {r.quiet ? '' : ' (not quiet)'}
                  </td>
                  <td className="px-2 text-right tabular-nums">{r.impressions}</td>
                  <td className="px-2 text-right tabular-nums">{r.taps}</td>
                  <td className="px-2 text-right tabular-nums">{r.arrivals}</td>
                  <td className="px-2 text-right tabular-nums">{r.verified}</td>
                  <td className="pl-2 text-right tabular-nums">{liftText(r.lift)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-gray-600">Lift is arrivals per nudged device minus arrivals per holdout device that week; n/a until both groups had a device.</p>
        </section>
      )}
    </main>
  )
}
