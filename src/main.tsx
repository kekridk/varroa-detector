import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './debug/ErrorBoundary'
import { installGlobalErrorHandlers } from './debug/installGlobalErrorHandlers'
import { logCapabilities, logDebug } from './debug/debugLog'

installGlobalErrorHandlers()
logCapabilities()
logDebug('App starting...')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
