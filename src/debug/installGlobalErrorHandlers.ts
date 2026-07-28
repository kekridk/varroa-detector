import { logDebug } from './debugLog'

export function installGlobalErrorHandlers(): void {
  window.addEventListener('error', (e) => {
    logDebug(`WINDOW ERROR: ${e.message} @ ${e.filename}:${e.lineno}:${e.colno}\n${e.error?.stack ?? '(no stack)'}`)
  })
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason
    const msg = reason instanceof Error ? `${reason.message}\n${reason.stack}` : String(reason)
    logDebug(`UNHANDLED PROMISE REJECTION: ${msg}`)
  })
}
