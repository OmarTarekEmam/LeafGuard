import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import * as L from 'leaflet'
import './styles/global.css'

async function bootstrap() {
  globalThis.L = L
  await import('@geoman-io/leaflet-geoman-free')
  const { default: App } = await import('./app/App.jsx')

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

bootstrap()
