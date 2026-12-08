import { useEffect, useState } from 'react'
import { cn } from '../ui'

/** Time after mount before the brand card fades in: after the map has settled and the first camera
 *  move has begun (MapLayer waits 750 ms), so it doesn't compete with the loading animation. */
const BRAND_DELAY_MS = 900

/** "Greenfield Mall" in the map's top-right corner; opens the About dialog. Fades in once the map settles. */
export function MapBrand({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShown(true), BRAND_DELAY_MS)
    return () => clearTimeout(t)
  }, [])
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="About Greenfield Mall"
      aria-haspopup="dialog"
      tabIndex={shown ? 0 : -1}
      className={cn(
        'absolute top-4 right-4 z-10 flex items-center gap-2.5 rounded-xl bg-background/90 py-2.5 pr-4 pl-2.5 shadow-md backdrop-blur-sm transition-[opacity,transform,box-shadow] duration-500 ease-default hover:shadow-lg',
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-1 opacity-0',
      )}
    >
      <img src="/favicon.svg" alt="" className="size-7" />
      <span className="text-[15px] font-bold tracking-tight text-text-emphasis">Greenfield Mall</span>
    </button>
  )
}
