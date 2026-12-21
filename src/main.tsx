import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'

const classic = new URLSearchParams(location.search).has('classic') || location.hash === '#editor'
const App = lazy(() => (classic ? import('./App') : import('./studio/Simulate')))

const root = document.getElementById('root')
if (!root) throw new Error('The application root is missing.')

createRoot(root).render(
  <StrictMode>
    <Suspense fallback={<div role="status">Loading Souvix…</div>}>
      <App />
    </Suspense>
  </StrictMode>,
)
