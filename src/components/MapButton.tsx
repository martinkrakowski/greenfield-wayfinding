import type { ReactNode } from 'react'

export function MapButton({ label, onClick, children }: Readonly<{ label: string; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-11 place-items-center text-text-secondary transition-colors not-first:border-t not-first:border-border hover:bg-surface-2 hover:text-text-emphasis"
    >
      {children}
    </button>
  )
}
