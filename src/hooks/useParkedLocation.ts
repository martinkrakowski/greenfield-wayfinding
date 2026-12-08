import { useCallback, useEffect, useRef, useState } from 'react'
import type { Door } from '@mappedin/mappedin-js'
import { venue } from '../config/venue'
import { clearParkedAt, loadParkedAt, saveParkedAt } from '../lib/here'
import { useSettings } from '../lib/settings'

const ENTRANCE_IDS: readonly string[] = venue.parkingEntrances.map((e) => e.id)

/** The ids a parked-at choice can take, plus the fallback sample used by "Simulate a visit". */
export { ENTRANCE_IDS }

/**
 * "Where I parked": remembered on this device, so it survives a reload and the walk back.
 * With nothing saved, the default entrance from Demo settings. `onChange` runs whenever the
 * spot is changed or cleared (the caller forgets where the visitor had arrived).
 */
export function useParkedLocation(doors: Map<string, Door>, onChange: () => void) {
  const { settings } = useSettings()
  const [savedParkedId, setSavedParkedId] = useState<string | undefined>(() => loadParkedAt(ENTRANCE_IDS))
  const parkedId = savedParkedId ?? settings.defaultEntrance
  const parked = venue.parkingEntrances.find((e) => e.id === parkedId)!
  const parkedDoor = doors.get(parked.doorId)

  const changeParked = useCallback((id: string) => {
    setSavedParkedId(id)
    saveParkedAt(id, ENTRANCE_IDS)
    onChange()
  }, [onChange])
  // Demo settings: visitor memory.
  const clearParked = useCallback(() => {
    clearParkedAt()
    setSavedParkedId(undefined)
    onChange()
  }, [onChange])
  // "Default parking entrance" changed in Demo settings (or Restore demo defaults): start from it now.
  // Without this, a parking spot remembered earlier keeps overriding the new default, on screen and after reload.
  const defaultEntranceRef = useRef(settings.defaultEntrance)
  useEffect(() => {
    if (defaultEntranceRef.current === settings.defaultEntrance) return
    defaultEntranceRef.current = settings.defaultEntrance
    clearParked()
  }, [settings.defaultEntrance, clearParked])

  return { parkedId, parked, parkedDoor, changeParked, clearParked }
}
