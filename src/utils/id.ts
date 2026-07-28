/**
 * crypto.randomUUID() requires a secure context (HTTPS or localhost) in most
 * browsers -- testing over a plain http://LAN-IP address (e.g. from a phone)
 * does not qualify, so this falls back to a non-cryptographic id in that case.
 */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
