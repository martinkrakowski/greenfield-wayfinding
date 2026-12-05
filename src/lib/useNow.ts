import { useEffect, useState } from 'react'
import { demoNow } from './hours'

/** The current time for opening hours, refreshed each minute (honours the ?at= demo override). */
export function useNow(): Date {
  const [now, setNow] = useState(() => demoNow())
  useEffect(() => {
    const t = setInterval(() => setNow(demoNow()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}
