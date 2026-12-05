import { useCallback, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

export type Snap = 'peek' | 'half' | 'full'

const ORDER: Snap[] = ['peek', 'half', 'full']
/**
 * Space kept above the fully expanded sheet: the brand card sits 16 px from the top and is about
 * 52 px tall, plus a 16 px gap, so the sheet never slides under it.
 */
const FULL_TOP_CLEARANCE_PX = 84
/** Movement below this is a tap on the grip, not a drag. */
const TAP_SLOP_PX = 6
/** A flick faster than this (px/ms) snaps in its direction regardless of position. */
const FLICK_SPEED = 0.5

/**
 * A phone bottom sheet with three snap points. Dragging resizes it live; releasing snaps to the
 * nearest point (or the next one in the flick's direction). The camera only uses the snapped
 * height, so the map doesn't chase the finger.
 */
export function useSheet(viewportH: number, peekPx: number) {
  const [snap, setSnap] = useState<Snap>('peek')
  const [dragPx, setDragPx] = useState<number | null>(null)
  const drag = useRef<{ y: number; h: number; t: number; moved: boolean; onGrip: boolean } | null>(null)

  const heightOf = useCallback(
    (s: Snap) => {
      switch (s) {
        case 'peek':
          return peekPx
        case 'half':
          return Math.round(viewportH * 0.55)
        default:
          return Math.max(peekPx, viewportH - FULL_TOP_CLEARANCE_PX)
      }
    },
    [viewportH, peekPx],
  )
  const snappedPx = heightOf(snap)

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button:not([data-grip]), input, select, a')) return
      // Capture now, so a fast drag keeps reporting moves after the finger leaves the header.
      e.currentTarget.setPointerCapture(e.pointerId)
      const onGrip = !!(e.target as HTMLElement).closest('[data-grip]')
      drag.current = { y: e.clientY, h: snappedPx, t: performance.now(), moved: false, onGrip }
    },
    [snappedPx],
  )

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const d = drag.current
      if (!d) return
      const dy = e.clientY - d.y
      if (!d.moved && Math.abs(dy) < TAP_SLOP_PX) return
      d.moved = true
      setDragPx(Math.min(heightOf('full'), Math.max(heightOf('peek'), d.h - dy)))
    },
    [heightOf],
  )

  const onPointerUp = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const d = drag.current
      drag.current = null
      if (!d) return
      if (!d.moved) {
        // A tap on the grip steps up through the snaps, and from full back to peek.
        if (d.onGrip && e.type === 'pointerup') stepSnap()
        setDragPx(null)
        return
      }
      const h = d.h - (e.clientY - d.y)
      const speed = (d.y - e.clientY) / Math.max(1, performance.now() - d.t)
      let target = nearest(h)
      if (speed > FLICK_SPEED) target = ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(snapAtOrBelow(h)) + 1)]
      if (speed < -FLICK_SPEED) target = ORDER[Math.max(0, ORDER.indexOf(snapAtOrAbove(h)) - 1)]
      setSnap(target)
      setDragPx(null)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers below close over heightOf
    [heightOf],
  )

  function nearest(h: number): Snap {
    return ORDER.reduce<Snap>((a, b) => (Math.abs(heightOf(b) - h) < Math.abs(heightOf(a) - h) ? b : a), ORDER[0])
  }
  function snapAtOrBelow(h: number): Snap {
    return [...ORDER].reverse().find((s) => heightOf(s) <= h) ?? 'peek'
  }
  function snapAtOrAbove(h: number): Snap {
    return ORDER.find((s) => heightOf(s) >= h) ?? 'full'
  }

  function stepSnap() {
    setSnap((s) => ORDER[(ORDER.indexOf(s) + 1) % ORDER.length])
  }

  /** Keyboard activation of the grip (Enter/Space report detail 0); taps are handled on pointerup. */
  const onGripClick = useCallback((e: MouseEvent<HTMLElement>) => {
    if (e.detail === 0) setSnap((s) => ORDER[(ORDER.indexOf(s) + 1) % ORDER.length])
  }, [])

  return {
    snap,
    onGripClick,
    setSnap,
    /** Height to render now (follows the finger while dragging). */
    heightPx: dragPx ?? snappedPx,
    /** Height the camera should leave room for (only changes on snap). */
    snappedPx,
    dragging: dragPx !== null,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  }
}
