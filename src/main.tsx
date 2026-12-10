import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadLiveNeeds } from './lib/needs'
import { ReportPage } from './components/ReportPage'
import { venue } from './config/venue'
import { applyStorageEpoch } from './lib/storageEpoch'

// Venue-bound device state from another venue is cleared before anything reads it.
applyStorageEpoch(venue.mapId)

const root = createRoot(document.getElementById('root')!)

if (globalThis.location.pathname === '/report') {
  // The leasing dashboard: no map, no needs, no nudges.
  root.render(
    <StrictMode>
      <ReportPage />
    </StrictMode>,
  )
} else {
  // Live tenant-need scores load before the first render (bounded wait; the bundled file covers a failure).
  try {
    await loadLiveNeeds()
  } finally {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  }
}
