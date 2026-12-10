import { INTENTS, type Intent, type IntentId } from '../config/intents'
import { CloseIcon, cn } from '../ui'

type Props = { intent?: Intent; onChange: (id: IntentId | undefined) => void }

/**
 * "What brings you in?": optional, one tap, never a gate. Once chosen it collapses to a single line
 * ("🛍 Just browsing · Change") so it stops taking room from the list.
 */
export function IntentChips({ intent, onChange }: Readonly<Props>) {
  if (intent) {
    return (
      <div className="flex items-center gap-2 px-2 pb-2 text-[13px]">
        <span className="rounded-full bg-brand-tint px-3 py-1 font-medium text-brand-on-tint">
          <span aria-hidden="true">{intent.emoji}</span> {intent.label}
        </span>
        <button type="button" onClick={() => onChange(undefined)} className="font-semibold text-brand-primary">
          Change
        </button>
        <button type="button" aria-label={`Clear “${intent.label}”`} onClick={() => onChange(undefined)} className="ml-auto grid size-8 place-items-center rounded-full text-text-muted hover:text-text-emphasis">
          <CloseIcon size={16} />
        </button>
      </div>
    )
  }
  return (
    <div className="pb-2">
      <p id="intent-title" className="px-2 text-[11px] font-semibold tracking-eyebrow text-text-muted uppercase">
        What brings you in?
      </p>
      <div role="radiogroup" aria-labelledby="intent-title" className="mt-1.5 flex gap-2 overflow-x-auto px-2 pb-1 [scrollbar-width:none]">
        {INTENTS.map((i) => (
          <button
            key={i.id}
            type="button"
            role="radio"
            aria-checked={false}
            onClick={() => onChange(i.id)}
            className={cn('h-9 shrink-0 rounded-full border border-border px-3.5 text-[14px] text-text-secondary transition-colors hover:border-brand-primary/40 hover:bg-brand-tint/40')}
          >
            <span aria-hidden="true">{i.emoji}</span> {i.label}
          </button>
        ))}
      </div>
    </div>
  )
}
