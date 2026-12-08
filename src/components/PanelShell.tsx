import type { ReactNode } from 'react'
import { cn } from '../ui'
import type { useSheet } from '../lib/useSheet'

export const PANEL_W = 400
const SNAP_LABEL = { peek: 'collapsed', half: 'half open', full: 'expanded' } as const

/** The panel frame: left column on desktop, bottom sheet (with a grip) on phones. */
export function PanelShell({
  isDesktop,
  collapsed,
  sheet,
  children,
}: Readonly<{ isDesktop: boolean; collapsed: boolean; sheet: ReturnType<typeof useSheet>; children: ReactNode }>) {
  return (
    <section
      aria-label="Wayfinding"
      className={cn(
        'absolute z-10 flex flex-col bg-background shadow-lg',
        isDesktop ? cn('top-4 left-4 rounded-xl', !collapsed && 'bottom-4') : 'inset-x-0 bottom-0 overflow-hidden rounded-t-xl',
        !isDesktop && !sheet.dragging && 'transition-[height] duration-300 ease-default',
      )}
      style={isDesktop ? { width: PANEL_W } : { height: sheet.heightPx }}
    >
      {/* The grip moves the sheet on phones. */}
      {isDesktop ? (
        <div className="h-3 shrink-0" />
      ) : (
        <div {...sheet.handlers} className="shrink-0 touch-none select-none">
          <button
            type="button"
            data-grip
            onClick={sheet.onGripClick}
            aria-label={`Panel ${SNAP_LABEL[sheet.snap]}. Tap to resize`}
            className="flex h-7 w-full cursor-grab items-center justify-center active:cursor-grabbing"
          >
            <span className="h-1.5 w-10 rounded-full bg-border-hover" />
          </button>
        </div>
      )}

      {children}
    </section>
  )
}
