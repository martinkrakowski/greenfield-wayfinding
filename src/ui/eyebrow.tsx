import type { ReactNode } from 'react'
import { cn } from './cn'

export type EyebrowTag = 'span' | 'p' | 'h2' | 'h3'

/**
 * Small uppercase group label, from Campaign Foundry's `Eyebrow`. Sans rather than mono:
 * this is a consumer app, not a review console.
 */
export function Eyebrow({ as: Tag = 'span', className, children }: { as?: EyebrowTag; className?: string; children?: ReactNode }): ReactNode {
  return <Tag className={cn('text-[11px] font-semibold uppercase tracking-eyebrow text-text-muted', className)}>{children}</Tag>
}
