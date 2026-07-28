type Listener = (lines: string[]) => void

const lines: string[] = []
const listeners = new Set<Listener>()

function notify(): void {
  const snapshot = [...lines]
  for (const l of listeners) l(snapshot)
}

export function logDebug(message: string): void {
  const timestamp = new Date().toISOString().slice(11, 23)
  lines.push(`[${timestamp}] ${message}`)
  if (lines.length > 300) lines.shift()
  notify()
  console.log(message)
}

export function subscribeDebugLog(listener: Listener): () => void {
  listeners.add(listener)
  listener([...lines])
  return () => listeners.delete(listener)
}

export function getDebugLogText(): string {
  return lines.join('\n')
}

export function logCapabilities(): void {
  const caps = {
    userAgent: navigator.userAgent,
    isSecureContext: window.isSecureContext,
    origin: window.location.origin,
    showDirectoryPicker: 'showDirectoryPicker' in window,
    OffscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    cryptoRandomUUID: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function',
    webgpu: 'gpu' in navigator,
    createImageBitmap: typeof createImageBitmap !== 'undefined',
    hardwareConcurrency: navigator.hardwareConcurrency,
  }
  logDebug(`Capabilities: ${JSON.stringify(caps, null, 1)}`)
}
