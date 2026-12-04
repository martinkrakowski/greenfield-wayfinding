import { useSyncExternalStore } from 'react'

const DESKTOP_MIN_WIDTH = 768

export type Viewport = { width: number; height: number; isDesktop: boolean }

let cached: Viewport | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function read(): Viewport {
  const width = window.innerWidth
  const height = window.innerHeight
  if (!cached || cached.width !== width || cached.height !== height) {
    cached = { width, height, isDesktop: width >= DESKTOP_MIN_WIDTH }
  }
  return cached
}

/**
 * Window size, debounced. Anything that frames the camera depends on it, so the map
 * refits on resize, phone rotation, or DevTools opening.
 */
export function useViewport(): Viewport {
  return useSyncExternalStore(
    (cb) => {
      const onResize = () => {
        clearTimeout(timer)
        timer = setTimeout(cb, 150)
      }
      window.addEventListener('resize', onResize)
      return () => window.removeEventListener('resize', onResize)
    },
    read,
    () => ({ width: 0, height: 0, isDesktop: false }),
  )
}
