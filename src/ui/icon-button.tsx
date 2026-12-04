import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from './cn'

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** Required: an icon-only control has no text to name it. */
  readonly label: string
}

/** Square icon control, from Campaign Foundry's `IconButton`, enlarged to 44px for touch. */
export function IconButton({ label, className, type = 'button', ...rest }: IconButtonProps): ReactNode {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-11 flex-none place-items-center rounded-md text-text-secondary transition-colors hover:bg-surface-2 hover:text-text-emphasis',
        'disabled:pointer-events-none disabled:opacity-40',
        className,
      )}
      {...rest}
    />
  )
}
