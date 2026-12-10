import type { EntryKind, ParkingEntrance } from '../venues/types'
import type { Here } from './here'
import type { Store } from './stores'

/** The line that starts a route. An entry with no kind keeps the original single-level wording. */
export function startLine(here: Here): string {
  if (here.kind === 'store') return `Leave ${here.label}`
  if (here.entry === undefined) return `Enter the mall from ${here.label}`
  return here.entry === 'parking' ? `Start from ${here.label}` : `Enter from ${here.label}`
}

/** The line that ends a route at the entry the visitor came in by, or at a store. */
export function arrivalLine(selected: Store): string {
  if (selected.kind !== 'parking') return `${selected.displayName} is ahead of you`
  if (selected.entry === undefined) return `Exit to ${selected.displayName}`
  return selected.entry === 'parking' ? `Back at ${selected.displayName}` : `Exit at ${selected.displayName}`
}

/** "Back to my car", except at the transit stop, where there is no car. One helper owns the wording. */
export function backLabel(entry: EntryKind | undefined, label: string): string {
  return entry === 'transit' ? `Back to ${label}` : 'Back to my car'
}

/** The trip's closing action: "Head back to my car", or to the transit stop. */
export function headBackLabel(entry: EntryKind | undefined, label: string): string {
  return entry === 'transit' ? `Head back to ${label}` : 'Head back to my car'
}

export type EntryGroup = { label?: string; entries: readonly ParkingEntrance[] }

/**
 * The entries as the pickers list them: "Entrances" (street doors and the transit stop), then "Parking".
 * A venue whose entries carry no kind gets one unlabelled group, as before.
 */
export function groupEntries(entries: readonly ParkingEntrance[]): EntryGroup[] {
  if (entries.every((e) => e.kind === undefined)) return [{ entries }]
  const parking = entries.filter((e) => e.kind === 'parking')
  const doors = entries.filter((e) => e.kind !== 'parking')
  return [
    { label: 'Entrances', entries: doors },
    { label: 'Parking', entries: parking },
  ].filter((g) => g.entries.length > 0)
}

/** The small line at the top of the farewell card: where the visitor has ended up. */
export function farewellLead(entry: EntryKind | undefined, label: string): string {
  return entry === 'transit' ? `You’re back at ${label}` : 'You’re back at your car'
}
