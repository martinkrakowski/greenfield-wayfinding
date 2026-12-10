import { venue } from '../config/venue'
import { groupEntries } from '../lib/entryWording'
import { ChevronDownIcon } from '../ui'

/**
 * "Where I parked": a native select (the best picker on every phone, accessible for free) shown
 * as "from {Entrance}". The choice is remembered on the device, so the visitor can find the car.
 */
export function EntrancePicker({ value, onChange }: Readonly<{ value: string; onChange: (id: string) => void }>) {
  return (
    <label className="relative flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-[15px] text-text-secondary focus-within:ring-2 focus-within:ring-brand-primary/30">
      <span className="sr-only">Where I parked</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
        {groupEntries(venue.parkingEntrances).map((g) => {
          const options = g.entries.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label} · {e.detail}
            </option>
          ))
          return g.label ? (
            <optgroup key={g.label} label={g.label}>
              {options}
            </optgroup>
          ) : (
            options
          )
        })}
      </select>
      <span aria-hidden="true">
        from <span className="font-bold text-brand-primary">{venue.parkingEntrances.find((e) => e.id === value)?.label}</span>
      </span>
      <ChevronDownIcon size={16} className="pointer-events-none text-text-muted" />
    </label>
  )
}
