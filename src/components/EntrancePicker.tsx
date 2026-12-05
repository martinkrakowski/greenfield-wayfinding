import { venue } from '../config/venue'
import { CarIcon, ChevronDownIcon } from '../ui'

/**
 * "Where I parked": a native select (the best picker on every phone, accessible for free). The
 * choice is remembered on the device, so the visitor can find their way back to the car.
 */
export function EntrancePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <label className="relative flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-border-control bg-background pr-8 pl-3 text-sm font-medium text-text-primary focus-within:ring-2 focus-within:ring-brand-primary/30">
      <CarIcon size={16} className="text-brand-primary" />
      <span className="sr-only">Where I parked</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
        {venue.parkingEntrances.map((e) => (
          <option key={e.id} value={e.id}>
            {e.label} · {e.detail}
          </option>
        ))}
      </select>
      <span aria-hidden="true">{venue.parkingEntrances.find((e) => e.id === value)?.label}</span>
      <ChevronDownIcon size={16} className="pointer-events-none absolute right-2.5 text-text-muted" />
    </label>
  )
}
