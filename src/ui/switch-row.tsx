import type { ReactNode } from 'react'
import { cn } from './cn'

export interface SwitchRowProps {
  readonly label: string
  readonly checked: boolean
  readonly onToggle: () => void
  readonly children?: ReactNode
}

/**
 * Labelled boolean with a status line, from Campaign Foundry's `SwitchRow`. A real
 * role="switch"; the whole row is the tap target.
 */
export function SwitchRow({ label, checked, onToggle, children }: SwitchRowProps): ReactNode {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left"
    >
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-text-primary">{label}</span>
        {children ? <span className="mt-0.5 block text-[13px] text-text-muted">{children}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'relative flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors',
          checked ? 'border-brand-primary bg-brand-primary' : 'border-border-control bg-surface-2',
        )}
      >
        <span
          className={cn(
            'absolute size-5 rounded-full shadow-sm transition-[left]',
            checked ? 'left-[1.4rem] bg-brand-on-primary' : 'left-0.5 bg-text-secondary',
          )}
        />
      </span>
    </button>
  )
}
