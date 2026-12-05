import { useEffect, useRef, useState, type ReactNode } from 'react'
import { venue } from '../config/venue'
import { tenants } from '../config/tenants'
import { DAY_NAMES, clockLabel, formatTime, hoursFor, mallClock } from '../lib/hours'
import { useSettings, type WalkPace } from '../lib/settings'
import type { ClockSource } from '../lib/useNow'
import { Button, CloseIcon, IconButton, SwitchRow, cn } from '../ui'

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

      <div className="space-y-6 px-5 py-4">
        <Section id="set-time" title="Time and hours">
          <div role="radiogroup" aria-label="Clock" className="grid grid-cols-2 gap-2">
            <Choice checked={s.clock === 'demo'} onClick={() => update({ clock: 'demo' })}>Demo time</Choice>
            <Choice checked={s.clock === 'real'} onClick={() => update({ clock: 'real' })}>Real time</Choice>
          </div>
          {s.clock === 'demo' ? (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-[13px] text-text-muted">
                  Day
                  <select value={s.day} onChange={(e) => update({ day: Number(e.target.value) })} className="mt-1 block h-11 w-full rounded-md border border-border-control bg-background px-2 text-[15px] text-text-primary">
                    {DAY_NAMES.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </label>
                <label className="text-[13px] text-text-muted">
                  Time
                  <input type="time" value={s.time} onChange={(e) => e.target.value && update({ time: e.target.value })} className="mt-1 block h-11 w-full rounded-md border border-border-control bg-background px-2 text-[15px] text-text-primary" />
                </label>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => update({ day: p.day, time: p.time })}
                    aria-pressed={s.day === p.day && s.time === p.time}
                    className={cn('rounded-md border px-2 py-2 text-left transition-colors', s.day === p.day && s.time === p.time ? 'border-brand-primary bg-brand-tint text-brand-on-tint' : 'border-border hover:bg-surface-2')}
                  >
                    <span className="block text-sm font-semibold">{p.label}</span>
                    <span className="block text-[12px] text-text-muted">{p.detail}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <p className="mt-2 text-[13px] text-text-muted">
            Now showing <strong className="font-semibold text-text-primary">{clockLabel(now)}</strong>
            {source === 'url' ? ' (set by the link’s ?at= parameter, which overrides this panel)' : null}.
          </p>
          <div className="mt-2">
            <SwitchRow label="Respect store hours" checked={s.respectHours} onToggle={() => update({ respectHours: !s.respectHours })}>
              Off: every store counts as open, with no closed-store prompt
            </SwitchRow>
          </div>
        </Section>

        <Section id="set-start" title="Starting point">
          <label className="block text-[13px] text-text-muted">
            Default parking entrance
            <select value={s.defaultEntrance} onChange={(e) => update({ defaultEntrance: e.target.value })} className="mt-1 block h-11 w-full rounded-md border border-border-control bg-background px-2 text-[15px] text-text-primary">
              {venue.parkingEntrances.map((e) => <option key={e.id} value={e.id}>{e.label} · {e.detail}</option>)}
            </select>
          </label>
          <div className="mt-2">
            <SwitchRow label="Step-free routes by default" checked={s.stepFree} onToggle={() => update({ stepFree: !s.stepFree })}>
              Avoids stairs and escalators from the start
            </SwitchRow>
          </div>
        </Section>

        <Section id="set-memory" title="Visitor memory (this device)">
          <div className="grid gap-2 sm:grid-cols-3">
            <Button variant="secondary" onClick={() => { onClearParked(); flash('Parking spot cleared') }}>Clear parking spot</Button>
            <Button variant="secondary" onClick={() => { onClearVisits(); flash('Shopping history cleared') }}>Clear history</Button>
            <Button variant="secondary" onClick={() => { onSimulate(); flash('Sample parking spot and history added') }}>Add sample data</Button>
          </div>
          <p role="status" className="mt-2 min-h-5 text-[13px] text-success">{done}</p>
        </Section>

        <Section id="set-map" title="Map">
          <SwitchRow label="3D tilt during directions" checked={s.tilt3d} onToggle={() => update({ tilt3d: !s.tilt3d })}>
            Off: a flat, top-down view for every step
          </SwitchRow>
          <p className="mt-3 text-[13px] text-text-muted">Walking speed (changes time estimates)</p>
          <div role="radiogroup" aria-label="Walking speed" className="mt-1 grid grid-cols-3 gap-2">
            {PACES.map((p) => <Choice key={p.id} checked={s.walkPace === p.id} onClick={() => update({ walkPace: p.id })}>{p.label}</Choice>)}
          </div>
        </Section>

        <Section id="set-data" title="Store data">
          <details className="rounded-md border border-border">
            <summary className="cursor-pointer px-3 py-2.5 text-[15px] font-medium text-text-primary">Hours and items for {Object.keys(tenants).length} stores</summary>
            <StoreTable day={mallClock(now).day} />
          </details>
          <p className="mt-2 text-[13px] text-text-muted">Invented demo data, in <code>src/config/tenants.ts</code>. In production it comes from Greenfield’s tenant system.</p>
        </Section>

        <div className="border-t border-border pt-4">
          <Button variant="secondary" className="w-full" onClick={() => { restore(); flash('Demo defaults restored') }}>Restore demo defaults</Button>
        </div>
      </div>
    </dialog>
  )
}

function Section({ id, title, children }: Readonly<{ id: string; title: string; children: ReactNode }>) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-2 text-[13px] font-semibold tracking-eyebrow text-text-muted uppercase">{title}</h3>
      {children}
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
      className={cn('h-11 rounded-md border text-[15px] font-medium transition-colors', checked ? 'border-brand-primary bg-brand-primary text-brand-on-primary' : 'border-border text-text-secondary hover:bg-surface-2')}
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
          {Object.entries(tenants).map(([name, t]) => {
            const h = hoursFor(name)[day]
            return (
              <tr key={name} className="border-t border-border align-top">
                <th scope="row" className="px-3 py-1.5 font-medium text-text-primary">{name}</th>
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

