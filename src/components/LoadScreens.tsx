import { venue } from '../config/venue'
import { Button, Skeleton } from '../ui'

export function Loading() {
  return (
    <output className="grid h-full place-items-center bg-surface p-6">
      <div className="w-full max-w-xs text-center">
        <img src="/favicon.svg" alt="" className="mx-auto size-14" />
        <p className="mt-4 text-lg font-bold text-text-emphasis">{venue.name}</p>
        <p className="mt-1 text-sm text-text-muted">Loading the mall map…</p>
        <div className="mt-6 space-y-2">
          <Skeleton className="h-3" />
          <Skeleton className="mx-auto h-3 w-2/3" />
        </div>
      </div>
    </output>
  )
}

export function LoadError({ message }: Readonly<{ message: string }>) {
  return (
    <div role="alert" className="grid h-full place-items-center bg-surface p-6">
      <div className="max-w-sm text-center">
        <p className="text-lg font-bold text-text-emphasis">We couldn’t load the map</p>
        <p className="mt-2 text-sm text-text-muted">Check your connection and try again. If you’re in the mall, directories are by every entrance.</p>
        <Button className="mt-5" onClick={() => location.reload()}>Try again</Button>
        <p className="mt-4 text-xs text-text-muted">{message}</p>
      </div>
    </div>
  )
}
