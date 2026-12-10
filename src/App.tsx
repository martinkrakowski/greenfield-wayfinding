import type { VenueRuntime } from './map/types'
import { useRuntime } from './map/useRuntime'
import { SettingsProvider } from './lib/settings'
import { useWayfinder } from './lib/useWayfinder'
import { WayfinderScreen } from './components/WayfinderScreen'
import { Loading, LoadError } from './components/LoadScreens'

export default function App() {
  const { runtime, error } = useRuntime()

  if (error) return <LoadError message={error.message} />
  if (!runtime) return <Loading />
  return (
    <SettingsProvider>
      <Wayfinder runtime={runtime} />
    </SettingsProvider>
  )
}

function Wayfinder({ runtime }: Readonly<{ runtime: VenueRuntime }>) {
  const w = useWayfinder(runtime)
  return <WayfinderScreen w={w} />
}
