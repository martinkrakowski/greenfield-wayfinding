import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadLiveNeeds } from './lib/needs'

// Live tenant-need scores load before the first render (bounded wait; the bundled file covers a failure).
void loadLiveNeeds().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
