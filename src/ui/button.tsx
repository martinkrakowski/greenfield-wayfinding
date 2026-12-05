import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { cn } from './cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost'
type ButtonSize = 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** React 19: a ref is an ordinary prop, passed through to the <button>. */
  ref?: Ref<HTMLButtonElement>
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-brand-primary text-brand-on-primary hover:bg-brand-primary-hover shadow-sm',
  secondary: 'bg-background text-text-primary border border-border-control hover:bg-surface-2',
  ghost: 'bg-transparent text-text-primary hover:bg-surface-2',
}

// Consumer sizing: every size clears the 44px touch target.
const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'h-11 px-4 text-[15px]',
  lg: 'h-12 px-6 text-base',
}

/** Base button, from Campaign Foundry's `Button`, re-sized for touch. */
export function Button({ variant = 'primary', size = 'md', className, type = 'button', ...rest }: ButtonProps): ReactNode {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors',
        'disabled:pointer-events-none disabled:opacity-50',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    />
  )
}
