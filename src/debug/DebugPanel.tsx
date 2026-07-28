import { useEffect, useState } from 'react'
import { subscribeDebugLog, getDebugLogText } from './debugLog'

export function DebugPanel() {
  const [lines, setLines] = useState<string[]>([])
  const [copied, setCopied] = useState(false)

  useEffect(() => subscribeDebugLog(setLines), [])

  async function handleCopy() {
    const text = getDebugLogText()
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }
    } catch {
      // Clipboard API may be unavailable (e.g. insecure context) -- the textarea
      // below is always selectable/copyable manually as a fallback.
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Debug log ({lines.length})</h2>
        <button type="button" className="btn" onClick={() => void handleCopy()}>
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <p className="hint-text">
        If something looks stuck or blank, this should show what happened. Tap the log below to select all, then
        copy/share it.
      </p>
      <textarea
        readOnly
        value={lines.length > 0 ? lines.join('\n') : '(nothing logged yet)'}
        onFocus={(e) => e.currentTarget.select()}
        style={{
          width: '100%',
          height: 200,
          fontFamily: 'ui-monospace, Consolas, monospace',
          fontSize: 11,
          whiteSpace: 'pre',
        }}
      />
    </div>
  )
}
