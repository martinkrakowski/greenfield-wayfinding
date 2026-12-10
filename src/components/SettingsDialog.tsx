import { INTENTS } from '../config/intents'
import { fetchCheckinSummary, type CheckinSummary } from '../lib/checkin'
import { SOURCES, SOURCE_LABEL, clearMetrics, effectiveVariant, fetchSummary, liftOf, readMetrics, summaryFromMetrics, type Summary } from '../lib/metrics'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { venue } from '../config/venue'
import { groupEntries } from '../lib/entryWording'
import { tenantRecords } from '../config/tenants'
import { DAY_NAMES, clockLabel, formatTime, hoursFor, mallClock } from '../lib/hours'
import { useSettings, type VariantOverride, type WalkPace } from '../lib/settings'
import type { ClockSource } from '../lib/useNow'
import { Button, ChevronDownIcon, CloseIcon, IconButton, SwitchRow, cn } from '../ui'

type Props = {
  now: Date
  source: ClockSource
  onClearParked: () => void
  onClearVisits: () => void
  onSimulate: () => void
  onClose: () => void
}

const PRESETS: { label: string; detail: string; day: number; time: string }[] = [
  { label: 'Morning', detail: 'Mon 8:30 am', day: 1, time: '08:30' },
  { label: 'Afternoon', detail: 'Mon 2 pm', day: 1, time: '14:00' },
  { label: 'Sunday', detail: 'Sun noon', day: 0, time: '12:00' },
  { label: 'After close', detail: 'Mon 10 pm', day: 1, time: '22:00' },
]

const VARIANTS: { id: VariantOverride; label: string }[] = [
  { id: 'auto', label: 'Automatic' },
  { id: 'nudged', label: 'Nudged' },
  { id: 'holdout', label: 'Holdout' },
]

const PACES: { id: WalkPace; label: string }[] = [
  { id: 'slow', label: 'Slow' },
  { id: 'average', label: 'Average' },
  { id: 'fast', label: 'Fast' },
]

/** "Demo settings": the clock, defaults, visitor memory, map options and the demo store data. */
export function SettingsDialog({ now, source, onClearParked, onClearVisits, onSimulate, onClose }: Readonly<Props>) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const { settings: s, update, restore } = useSettings()
  const [done, setDone] = useState<string>()

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    closeRef.current?.focus()
    // No d.close() on cleanup: it fires the native close event (see NearbyDialog).
  }, [])

  const flash = (msg: string) => setDone(msg)
  // The confirmation line clears itself after a few seconds.
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(undefined), 3000)
    return () => clearTimeout(t)
  }, [done])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-title"
      {...{ closedby: 'any' }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={onClose}
      className="m-auto max-h-[min(90dvh,48rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-background p-0 text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)]"
    >
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-background px-5 py-3">
        <div className="min-w-0 flex-1">
          <h2 id="settings-title" className="text-lg leading-tight font-bold text-text-emphasis">Demo settings</h2>
          <p className="text-[13px] text-text-muted">For demos and testing. Saved on this device only.</p>
        </div>
        <IconButton ref={closeRef} label="Close" onClick={onClose} className="-mr-2">
          <CloseIcon />
        </IconButton>
      </header>

      <div className="space-y-4 bg-surface px-4 py-4">
        <Section id="set-time" title="Time and hours" description="Which day and time the app uses for store hours.">
          <div role="radiogroup" aria-label="Clock" className="grid grid-cols-2 gap-2">
            <Choice checked={s.clock === 'demo'} onClick={() => update({ clock: 'demo' })}>Demo time</Choice>
            <Choice checked={s.clock === 'real'} onClick={() => update({ clock: 'real' })}>Real time</Choice>
          </div>
          {s.clock === 'demo' ? (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Field label="Day">
                  <Select value={String(s.day)} onChange={(v) => update({ day: Number(v) })} options={DAY_NAMES.map((d, i) => ({ value: String(i), label: d }))} />
                </Field>
                <Field label="Time">
                  <input type="time" value={s.time} onChange={(e) => e.target.value && update({ time: e.target.value })} className={CONTROL} />
                </Field>
              </div>
              <p className="mt-3 text-[13px] text-text-muted">Quick presets</p>
              <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PRESETS.map((p) => {
                  const on = s.day === p.day && s.time === p.time
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => update({ day: p.day, time: p.time })}
                      aria-pressed={on}
                      className={cn('rounded-md border px-3 py-2 text-left transition-colors', on ? 'border-brand-primary bg-brand-tint text-brand-on-tint' : 'border-border bg-background hover:bg-surface-2')}
                    >
                      <span className="block text-sm font-semibold whitespace-nowrap">{p.label}</span>
                      <span className="block text-[12px] whitespace-nowrap text-text-muted">{p.detail}</span>
                    </button>
                  )
                })}
              </div>
            </>
          ) : null}
          <p className="mt-3 rounded-md bg-surface-2 px-3 py-2 text-[13px] text-text-secondary">
            Now showing <strong className="font-semibold text-text-emphasis">{clockLabel(now)}</strong>
            {source === 'url' ? '. Set by the link’s ?at= parameter, which overrides this panel.' : '.'}
          </p>
          <Divider />
          <SwitchRow label="Respect store hours" checked={s.respectHours} onToggle={() => update({ respectHours: !s.respectHours })}>
            Off: every store counts as open, with no closed-store prompt
          </SwitchRow>
        </Section>

        <Section id="set-map" title="Map and directions" description="Where routes start, and how they are shown.">
          <Field label="Default parking entrance">
            <Select value={s.defaultEntrance} onChange={(v) => update({ defaultEntrance: v })} options={groupEntries(venue.parkingEntrances).flatMap((g) => g.entries.map((e) => ({ value: e.id, label: `${e.label} · ${e.detail}`, group: g.label })))} />
          </Field>
          <Divider />
          <SwitchRow label="Step-free routes by default" checked={s.stepFree} onToggle={() => update({ stepFree: !s.stepFree })}>
            Avoids stairs and escalators from the start
          </SwitchRow>
          <Divider />
          <SwitchRow label="3D tilt during directions" checked={s.tilt3d} onToggle={() => update({ tilt3d: !s.tilt3d })}>
            Off: a flat, top-down view for every step
          </SwitchRow>
          <Divider />
          <SwitchRow label="Walking view" checked={s.walkingView} onToggle={() => update({ walkingView: !s.walkingView })}>
            A low, close camera at each step, as if standing in the corridor
          </SwitchRow>
          <Divider />
          <SwitchRow label="Show route progress" checked={s.showProgress} onToggle={() => update({ showProgress: !s.showProgress })}>
            Greys out the part of the route already walked
          </SwitchRow>
          <Divider />
          <p className="text-[15px] font-medium text-text-primary">Walking speed</p>
          <p className="text-[13px] text-text-muted">Changes the walking-time estimates</p>
          <div role="radiogroup" aria-label="Walking speed" className="mt-2 grid grid-cols-3 gap-2">
            {PACES.map((p) => <Choice key={p.id} checked={s.walkPace === p.id} onClick={() => update({ walkPace: p.id })}>{p.label}</Choice>)}
          </div>
        </Section>

        <Section id="set-planner" title="Trip planner" description="How “Plan my trip” turns a request into stops.">
          <SwitchRow label="Use AI" checked={s.planner === 'ai'} onToggle={() => update({ planner: s.planner === 'ai' ? 'device' : 'ai' })}>
            Off: every trip is planned on this device, with no server call, even when the AI is available
          </SwitchRow>
        </Section>

        <Section id="set-variant" title="Measurement group" description="Automatic keeps this device in its own group (10% of devices are held out of every nudge). Forcing one is a demo control: it is left out of the lift.">
          <div role="radiogroup" aria-label="Measurement group" className="grid grid-cols-3 gap-2">
            {VARIANTS.map((v) => <Choice key={v.id} checked={s.variant === v.id} onClick={() => update({ variant: v.id })}>{v.label}</Choice>)}
          </div>
          <p className="mt-2 text-[13px] text-text-muted">Holdout hides Discover and the browsing loop, ranks nearby stores by distance alone, and plans trips on this device with no quiet bias.</p>
        </Section>

        <Section id="set-sample" title="Sample visit" description="Fill in a parking spot and three recent stores, to show “Back to my car” and “Where I’ve shopped”.">
          <Button variant="secondary" className="w-full whitespace-nowrap" onClick={() => { onSimulate(); flash('Sample parking spot and history added') }}>Add sample data</Button>
        </Section>

        <Section id="set-data" title="Store data" description="Invented demo data. In production it comes from Greenfield’s tenant system.">
          <details className="rounded-md border border-border bg-background">
            <summary className="cursor-pointer px-3 py-2.5 text-[15px] font-medium text-text-primary">Hours and items for {tenantRecords().length} stores</summary>
            <StoreTable day={mallClock(now).day} />
          </details>
        </Section>

        <Section id="set-insights" title="Visit insights" description="Anonymous counts from every device, read from the server; this device’s own counts when it is unavailable. The number to watch is the lift in quiet-store arrivals.">
          <Insights />
        </Section>

        <section aria-labelledby="set-danger">
          <h3 id="set-danger" className="mb-2 px-1 text-[13px] font-semibold tracking-eyebrow text-error uppercase">Danger zone</h3>
          <div className="divide-y divide-error/20 overflow-hidden rounded-lg border border-error/40 bg-background">
            <DangerRow title="Clear parking spot" detail="Forget where this device parked." action="Clear" onClick={() => { onClearParked(); flash('Parking spot cleared') }} />
            <DangerRow title="Clear shopping history" detail="Empty “Where I’ve shopped”." action="Clear" onClick={() => { onClearVisits(); flash('Shopping history cleared') }} />
            <DangerRow title="Restore demo defaults" detail="Monday 2 pm, South Parking, and every setting above reset." action="Restore" onClick={() => { restore(); flash('Demo defaults restored') }} />
          </div>
        </section>
      </div>

      <p role="status" aria-live="polite" className={cn('sticky bottom-0 border-t border-border bg-background px-5 py-2.5 text-[13px] font-medium text-success', !done && 'sr-only')}>
        {done}
      </p>
    </dialog>
  )
}

const CONTROL = 'block h-11 w-full rounded-md border border-border-control bg-background px-3 text-[15px] text-text-primary'

function Field({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <label className="block text-[13px] text-text-muted">
      {label}
      <span className="mt-1 block">{children}</span>
    </label>
  )
}

/** A native select with its own chevron, inset from the border (the browser's arrow sits against it). */
type SelectOption = { value: string; label: string; group?: string }

function OptionList({ options }: Readonly<{ options: readonly SelectOption[] }>) {
  const groups = [...new Set(options.map((o) => o.group))]
  return groups.map((group) => {
    const inGroup = options.filter((o) => o.group === group).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)
    return group ? <optgroup key={group} label={group}>{inGroup}</optgroup> : inGroup
  })
}

function Select({ value, onChange, options }: Readonly<{ value: string; onChange: (v: string) => void; options: readonly SelectOption[] }>) {
  return (
    <span className="relative block">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(CONTROL, 'appearance-none pr-10')}>
        <OptionList options={options} />
      </select>
      <ChevronDownIcon size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-text-muted" />
    </span>
  )
}

function Divider() {
  return <hr className="my-3 border-border" />
}

function DangerRow({ title, detail, action, onClick }: Readonly<{ title: string; detail: string; action: string; onClick: () => void }>) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-text-primary">{title}</p>
        <p className="text-[13px] text-text-muted">{detail}</p>
      </div>
      <button type="button" onClick={onClick} className="h-10 shrink-0 rounded-md border border-error/40 px-4 text-sm font-semibold whitespace-nowrap text-error transition-colors hover:bg-error hover:text-on-error">
        {action}
      </button>
    </div>
  )
}

function Section({ id, title, description, children }: Readonly<{ id: string; title: string; description?: string; children: ReactNode }>) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-2 px-1 text-[13px] font-semibold tracking-eyebrow text-text-muted uppercase">{title}</h3>
      <div className="rounded-lg border border-border bg-background p-4">
        {description ? <p className="mb-3 text-[13px] text-text-muted">{description}</p> : null}
        {children}
      </div>
    </section>
  )
}

function Choice({ checked, onClick, children }: Readonly<{ checked: boolean; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onClick}
      className={cn('h-11 rounded-md border text-[15px] font-medium whitespace-nowrap transition-colors', checked ? 'border-brand-primary bg-brand-primary text-brand-on-primary' : 'border-border bg-background text-text-secondary hover:bg-surface-2')}
    >
      {children}
    </button>
  )
}

function StoreTable({ day }: Readonly<{ day: number }>) {
  return (
    <div className="max-h-72 overflow-y-auto border-t border-border">
      <table className="w-full text-left text-[13px]">
        <caption className="sr-only">Store hours on {DAY_NAMES[day]} and what each store sells</caption>
        <thead className="sticky top-0 bg-surface-2 text-text-muted">
          <tr>
            <th scope="col" className="px-3 py-1.5 font-medium">Store</th>
            <th scope="col" className="px-3 py-1.5 font-medium">{DAY_NAMES[day].slice(0, 3)}</th>
            <th scope="col" className="px-3 py-1.5 font-medium">Sells</th>
          </tr>
        </thead>
        <tbody>
          {tenantRecords().map((t) => {
            const h = hoursFor({ id: t.id, displayName: t.name, hours: t.hours ?? undefined })[day]
            return (
              <tr key={t.id} className="border-t border-border align-top">
                <th scope="row" className="px-3 py-1.5 font-medium text-text-primary">{t.name}</th>
                <td className="px-3 py-1.5 whitespace-nowrap text-text-secondary">{h ? `${formatTime(h.open)}–${formatTime(h.close)}` : 'Closed'}</td>
                <td className="px-3 py-1.5 text-text-muted">{t.sells.slice(0, 4).join(', ')}{t.sells.length > 4 ? '…' : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}


/** The lift as share points with its 95% interval, e.g. "+6.0 points (95% CI -2.1 to +14.1)". */
const points = (x: number) => `${x >= 0 ? '+' : '-'}${Math.abs(x * 100).toFixed(1)}`
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '–')

/**
 * "What visitors came for": the measurement view. It reads the API's summary (every device) and,
 * when the API is unavailable, falls back to this device's own counts.
 */
function Insights() {
  const [m, setM] = useState(readMetrics)
  const [remote, setRemote] = useState<Summary>()
  const [state, setState] = useState<'loading' | 'server' | 'device'>('loading')
  const [checkins, setCheckins] = useState<CheckinSummary>()
  const { settings } = useSettings()
  const { variant, forced } = effectiveVariant(settings.variant)
  useEffect(() => {
    const ctrl = new AbortController()
    void fetchSummary(ctrl.signal).then((r) => {
      if (ctrl.signal.aborted) return
      setRemote(r)
      setState(r ? 'server' : 'device')
    })
    void fetchCheckinSummary(ctrl.signal).then((r) => !ctrl.signal.aborted && setCheckins(r))
    return () => ctrl.abort()
  }, [])
  const chosen = INTENTS.map((i) => ({ i, n: m.intents[i.id] ?? 0 }))
  const top = Math.max(1, ...chosen.map((c) => c.n))
  const sum = state === 'server' && remote ? remote : summaryFromMetrics(m, variant)
  const lift = liftOf(sum)
  const regular = SOURCES.filter((x) => x !== 'loop')
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-text-muted">
        This device is in the <strong className="font-semibold text-text-primary">{variant === 'nudged' ? 'nudged' : 'holdout'}</strong> group{forced ? ' (forced by the setting below; left out of the lift)' : ''}.{' '}
        {state === 'server' ? 'Counts are from every device.' : state === 'device' ? 'The server is unavailable, so these are this device’s counts only.' : 'Loading…'}
      </p>
      <div>
        <p className="mb-1.5 text-[13px] font-semibold text-text-emphasis">Quiet-store arrivals: nudged vs holdout</p>
        <dl className="grid grid-cols-2 gap-2 text-center">
          {(['nudged', 'holdout'] as const).map((k) => (
            <Stat key={k} label={k === 'nudged' ? 'Nudged' : 'Holdout'} value={pct(sum.variants[k].quietArrivals, sum.variants[k].arrivals)} detail={`${sum.variants[k].quietArrivals} of ${sum.variants[k].arrivals} arrivals, ${sum.variants[k].sessions} ${sum.variants[k].sessions === 1 ? 'device' : 'devices'}`} />
          ))}
        </dl>
        <p className="mt-1.5 text-[13px] text-text-secondary">
          {lift ? (
            <>
              Lift: <strong className="font-semibold text-text-primary">{points(lift.lift)} points</strong> (95% CI {points(lift.low)} to {points(lift.high)}).
              {lift.low <= 0 && lift.high >= 0 ? ' The interval includes zero: no lift is shown yet.' : ''}
            </>
          ) : (
            'Lift needs at least one arrival in each group.'
          )}
        </p>
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-semibold text-text-emphasis">Arrivals by source</p>
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[11px] text-text-muted"><th className="font-normal">Source</th><th className="text-right font-normal">Chosen</th><th className="text-right font-normal">Arrived</th><th className="text-right font-normal">Quiet</th></tr>
          </thead>
          <tbody className="tabular-nums">
            {regular.map((k) => (
              <tr key={k}><td className="text-text-secondary">{SOURCE_LABEL[k]}</td><td className="text-right">{sum.sources[k].selections}</td><td className="text-right">{sum.sources[k].arrivals}</td><td className="text-right">{pct(sum.sources[k].quietArrivals, sum.sources[k].arrivals)}</td></tr>
            ))}
            <tr className="border-t border-border"><td className="pt-1 text-text-secondary">{SOURCE_LABEL.loop} (separate)</td><td className="pt-1 text-right">{sum.sources.loop.selections}</td><td className="pt-1 text-right">{sum.sources.loop.arrivals}</td><td className="pt-1 text-right">{pct(sum.sources.loop.quietArrivals, sum.sources.loop.arrivals)}</td></tr>
          </tbody>
        </table>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        <Stat label="Discover taps" value={String(sum.discoverTaps)} />
        <Stat label="Loops started" value={String(sum.loop.started)} />
        <Stat label="Loops completed" value={String(sum.loop.completed)} />
        <Stat label="Trips abandoned" value={String(sum.tripsAbandoned)} />
      </dl>
      <div>
        <p className="mb-1.5 text-[13px] font-semibold text-text-emphasis">Till check-ins (verified by a signed store code)</p>
        {checkins ? (
          <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
            <Stat label="Verified, nudged" value={String(checkins.verified.nudged)} />
            <Stat label="Verified, holdout" value={String(checkins.verified.holdout)} />
            <Stat label="Redemptions, nudged" value={String(checkins.redemptions.nudged)} />
            <Stat label="Redemptions, holdout" value={String(checkins.redemptions.holdout)} />
          </dl>
        ) : (
          <p className="text-[13px] text-text-muted">Unavailable while the server is unreachable.</p>
        )}
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-semibold text-text-emphasis">What visitors came for (this device)</p>
        <ul className="space-y-1">
          {chosen.map(({ i, n }) => (
            <li key={i.id} className="flex items-center gap-2 text-[13px]">
              <span className="w-28 shrink-0 truncate text-text-secondary">
                <span aria-hidden="true">{i.emoji}</span> {i.label}
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                <span className="block h-full rounded-full bg-brand-primary" style={{ width: `${(n / top) * 100}%` }} />
              </span>
              <span className="w-6 text-right text-text-muted tabular-nums">{n}</span>
            </li>
          ))}
        </ul>
      </div>
      <button type="button" className="text-[13px] font-semibold text-brand-primary" onClick={() => { clearMetrics(); setM(readMetrics()) }}>
        Reset this device’s counts
      </button>
    </div>
  )
}

function Stat({ label, value, detail }: Readonly<{ label: string; value: string; detail?: string }>) {
  return (
    <div className="rounded-md bg-surface-2 px-2 py-2">
      <dt className="text-[11px] text-text-muted">{label}</dt>
      <dd className="text-lg font-bold text-text-emphasis tabular-nums">{value}</dd>
      {detail ? <dd className="text-[11px] text-text-muted">{detail}</dd> : null}
    </div>
  )
}
