import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'

const classic = new URLSearchParams(location.search).has('classic') || location.hash === '#editor'
const viewer =
  location.pathname.startsWith('/simulations/') || new URLSearchParams(location.search).has('viewer')
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
// Keep distinct lazy boundaries so each route preloads its own CSS in production.
const Viewer = lazy(() => import('./studio/Viewer'))
const Classic = lazy(() => import('./App'))
const Studio = lazy(() => import('./studio/Simulate'))
const App = viewer ? Viewer : classic ? Classic : Studio

const root = document.getElementById('root')
if (!root) throw new Error('The application root is missing.')

createRoot(root).render(
  <StrictMode>
    <Suspense fallback={<div role="status">Loading Souvix…</div>}>
      <App />
    </Suspense>
  </StrictMode>,
)
