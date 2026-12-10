import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button, CarIcon, CloseIcon, IconButton } from '../ui'
import { LevelChip } from './LevelChip'

export type PlanSheetStop = { slug: string; name: string; levelId?: string; need: string; walk?: string; suggested?: boolean }

export type PlanSheetProposal = {
  summary: string
  source: 'ai' | 'device'
  notice?: string
  stops: PlanSheetStop[]
  home: boolean
  homeLabel: string
}

type Props = {
  /** A plan is being produced. */
  busy: boolean
  /** AI prose so far. */
  streamed: string
  proposal?: PlanSheetProposal
  onSubmit: (text: string) => void
  onSwap: (index: number) => void
  onRemove: (index: number) => void
  onAccept: () => void
  onClose: () => void
}

const MAX_CHARS = 300

const EXAMPLES = ['Toys for the kids, lunch, then a gift and go home', 'Coffee, then magazines', 'Birthday cake and party supplies']

/**
 * "Plan my trip": a native modal <dialog> that takes a request and shows the proposed stops.
 * It only presents state; the parent runs the planner and owns the proposal.
 */
// The ::backdrop colour is a literal (slate-900 at 40%), as in NearbyDialog.
export function PlanSheet({ busy, streamed, proposal, onSubmit, onSwap, onRemove, onAccept, onClose }: Readonly<Props>) {
  const [text, setText] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // A native modal <dialog>: the browser traps focus, closes on Esc, restores focus on close.
  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    textRef.current?.focus()
    // No d.close() on cleanup: it fires the native close event, which calls onClose (see NearbyDialog).
  }, [])

  // Keep the sheet above the on-screen keyboard, as ContactChat does, via --keyboard-inset.
  useEffect(() => {
    const d = dialogRef.current
    if (typeof window === 'undefined' || !window.visualViewport || !d) return
    const vv = window.visualViewport
    const updateInset = () => {
      // Pinch-zoom shrinks vv.height without a keyboard; only a non-zoomed viewport gives a real inset.
      const zoomed = Math.abs((vv.scale ?? 1) - 1) > 0.01
      const inset = zoomed ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      d.style.setProperty('--keyboard-inset', `${inset}px`)
    }
    updateInset()
    vv.addEventListener('resize', updateInset)
    vv.addEventListener('scroll', updateInset)
    return () => {
      vv.removeEventListener('resize', updateInset)
      vv.removeEventListener('scroll', updateInset)
      d.style.removeProperty('--keyboard-inset')
    }
  }, [])

  const submit = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed || busy) return
    onSubmit(trimmed)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter plans; Shift+Enter is a newline. Ignore Enter while an IME is composing.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit(text)
    }
  }

  const canSubmit = text.trim().length > 0 && !busy
  const status = busy
    ? 'Planning…'
    : proposal
      ? `Plan ready, ${proposal.stops.length} ${proposal.stops.length === 1 ? 'stop' : 'stops'}`
      : ''
  const canStart = !!proposal && proposal.stops.length > 0 && !busy

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="plan-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Native light dismiss, as in NearbyDialog.
      {...{ closedby: 'any' }}
      onClose={onClose}
      style={{ maxHeight: 'calc(100dvh - var(--keyboard-inset, 0px) - 1rem)' }}
      className="m-auto max-md:mx-0 max-md:mb-[var(--keyboard-inset,0px)] max-md:mt-auto open:flex w-full max-w-none flex-col overflow-hidden rounded-t-xl bg-background p-0 text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)] md:max-w-md md:rounded-xl"
    >
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <h2 id="plan-title" className="min-w-0 flex-1 text-lg leading-tight font-bold text-text-emphasis">
          ✨ Plan my trip
        </h2>
        <IconButton label="Close" onClick={onClose} className="-mr-2">
          <CloseIcon />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        <div>
          <label htmlFor="plan-text" className="sr-only">What do you need today?</label>
          <textarea
            id="plan-text"
            ref={textRef}
            value={text}
            maxLength={MAX_CHARS}
            rows={3}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Tell me what you need, in your own words"
            className="block w-full resize-none rounded-md border border-border-control bg-background px-3 py-2 text-base text-text-primary placeholder:text-text-muted"
          />
          <div className="mt-2 flex items-center gap-3">
            <span className="min-w-0 flex-1 text-[12px] text-text-muted">
              {text.length}/{MAX_CHARS}
            </span>
            <Button className="min-w-28" disabled={!canSubmit} onClick={() => submit(text)}>
              Plan it
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                disabled={busy}
                onClick={() => {
                  setText(example)
                  submit(example)
                }}
                className="min-h-11 rounded-full border border-border bg-surface px-3 py-2 text-left text-[13px] text-text-secondary transition-colors hover:bg-surface-2 disabled:opacity-50"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {/* Only a short status is announced; the streamed prose sits outside the live region. */}
        <p role="status" aria-live="polite" className="text-[13px] font-semibold text-text-muted empty:hidden">
          {status}
        </p>
        {busy && streamed ? (
          <div className="rounded-lg bg-surface-2 px-3 py-2.5">
            <p className="text-[15px] whitespace-pre-line text-text-secondary">{streamed}</p>
          </div>
        ) : null}

        {proposal && !busy ? (
          <section aria-label="Proposed trip" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-[12px] font-semibold text-brand-on-tint">
                {proposal.source === 'ai' ? 'AI' : 'On device'}
              </span>
              <p className="min-w-0 flex-1 text-[15px] text-text-primary">{proposal.summary}</p>
            </div>
            {proposal.notice ? <p className="text-[13px] text-text-muted">{proposal.notice}</p> : null}

            {proposal.stops.length > 0 ? (
              <ol className="space-y-2">
                {proposal.stops.map((stop, i) => (
                  <li key={`${stop.slug}-${i}`} className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-tint text-[13px] font-bold text-brand-on-tint">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2">
                        <span className="min-w-0 truncate text-[15px] font-semibold text-text-emphasis">{stop.name}</span>
                        {stop.levelId ? <LevelChip levelId={stop.levelId} /> : null}
                        {stop.suggested ? <span className="shrink-0 rounded-sm bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">Suggested by Greenfield</span> : null}
                      </p>
                      <p className="truncate text-[13px] text-text-muted">
                        for {stop.need}
                        {stop.walk ? ` · ${stop.walk}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSwap(i)}
                      aria-label={`Swap ${stop.name}`}
                      className="min-h-11 shrink-0 rounded-md border border-border-control px-2.5 text-[13px] font-medium text-text-secondary hover:bg-surface-2"
                    >
                      Swap
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(i)}
                      aria-label={`Remove ${stop.name}`}
                      className="min-h-11 shrink-0 rounded-md px-2.5 text-[13px] font-medium text-error hover:bg-surface-2"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[13px] text-text-muted">No stops yet. Try another request.</p>
            )}

            {proposal.home ? (
              <p className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-[15px] text-text-secondary">
                <CarIcon size={18} className="shrink-0" />
                <span className="min-w-0 truncate">Back to your car · {proposal.homeLabel}</span>
              </p>
            ) : null}
          </section>
        ) : null}
      </div>

      <footer className="space-y-3 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button className="w-full" size="lg" disabled={!canStart} onClick={onAccept}>
          Start trip
        </Button>
        <p className="text-center text-[12px] text-text-muted">Only what you type is sent to plan your trip. Trips are saved on this device.</p>
      </footer>
    </dialog>
  )
}
