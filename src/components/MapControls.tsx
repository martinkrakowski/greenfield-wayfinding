import type { ReactNode } from 'react'
import { MinusIcon, PlusIcon, RecenterIcon, ResetIcon, cn } from '../ui'
import { MapButton } from './MapButton'

/** Map controls: zoom (desktop), recentre, and start over. */
export function MapControls({
  isDesktop,
  dragging,
  snap,
  sheetPx,
  onZoom,
  onRecenter,
  onStartOver,
  levels,
}: Readonly<{
  isDesktop: boolean
  dragging: boolean
  snap: string
  sheetPx: number
  onZoom: (delta: number) => void
  onRecenter: () => void
  onStartOver: () => void
  /** The level switcher, when the venue has more than one level; it shares the stack and hides with it. */
  levels?: ReactNode
}>) {
  return (
    <div
      // Under the shelf (z-5 vs z-10), so a shelf dragged or snapped over them always covers them.
      // Hidden by class, not the hidden attribute: `flex` would override the attribute's display:none.
      className={cn(
        'absolute right-4 z-[5] flex flex-col items-end gap-2',
        !isDesktop && !dragging && 'transition-[bottom] duration-300 ease-default',
        !isDesktop && snap === 'full' && 'hidden',
      )}
      style={{ bottom: isDesktop ? 16 : sheetPx + 16 }}
    >
      {levels}
      <fieldset aria-label="Map controls" className="m-0 flex min-w-0 flex-col overflow-hidden rounded-xl border-0 p-0 bg-background shadow-md">
        {isDesktop ? (
          <>
            <MapButton label="Zoom in" onClick={() => onZoom(1)}><PlusIcon /></MapButton>
            <MapButton label="Zoom out" onClick={() => onZoom(-1)}><MinusIcon /></MapButton>
          </>
        ) : null}
        <MapButton label="Recentre map" onClick={onRecenter}><RecenterIcon /></MapButton>
        {/* Always visible. With a route or an arrival to lose it asks first; with nothing to
            lose it just returns to the starting view. */}
        <MapButton label="Start over" onClick={onStartOver}><ResetIcon /></MapButton>
      </fieldset>
    </div>
  )
}
