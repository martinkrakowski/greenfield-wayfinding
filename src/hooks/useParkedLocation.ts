import { useCallback, useEffect, useRef, useState } from 'react'
import { venue } from '../config/venue'
import type { VenueSource } from '../map/types'
import { clearParkedAt, loadParkedAt, saveParkedAt } from '../lib/here'
import { useSettings } from '../lib/settings'
import { urlEntrance } from '../lib/urlEntry'

const ENTRANCE_IDS: readonly string[] = venue.parkingEntrances.map((e) => e.id)

/** The ids a parked-at choice can take, plus the fallback sample used by "Simulate a visit". */
export { ENTRANCE_IDS }

/** How this visit started: an entry QR (`?e=`) or a plain open. F1 (measurement) can record it. */
export type EntrySource = 'qr' | 'direct'
const QR_ENTRANCE = urlEntrance(ENTRANCE_IDS)
export const entrySource: EntrySource = QR_ENTRANCE ? 'qr' : 'direct'

/**
 * "Where I parked": remembered on this device, so it survives a reload and the walk back.
 * With nothing saved, the default entrance from Demo settings. `onChange` runs whenever the
 * spot is changed or cleared (the caller forgets where the visitor had arrived).
 */
export function useParkedLocation(source: VenueSource, onChange: () => void) {
  const { settings } = useSettings()
  const [savedParkedId, setSavedParkedId] = useState<string | undefined>(() => {
    // A scanned entry QR names the door the visitor is at now, so it wins over a remembered spot.
    if (QR_ENTRANCE) saveParkedAt(QR_ENTRANCE, ENTRANCE_IDS)
    return QR_ENTRANCE ?? loadParkedAt(ENTRANCE_IDS)
  })
  const parkedId = savedParkedId ?? settings.defaultEntrance
  // The chosen entrance, or (when it is not on the map) the first entrance that is.
  const chosen = venue.parkingEntrances.find((e) => e.id === parkedId) ?? venue.parkingEntrances[0]
  const onMap = venue.parkingEntrances.find((e) => source.has(e.placeId))
  const parked = source.has(chosen.placeId) ? chosen : (onMap ?? chosen)
  const parkedPlace = source.has(parked.placeId) ? parked.placeId : undefined
  // None of the entrances is on the map: tell the visitor rather than fail quietly.
  const parkedNotice = parkedPlace ? undefined : 'None of the parking entrances could be found on the map, so routes from the car are unavailable.'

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

  return { parkedId, parked, parkedPlace, parkedNotice, changeParked, clearParked }
}
