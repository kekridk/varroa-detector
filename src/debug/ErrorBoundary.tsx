import { Component, type ReactNode, type ErrorInfo } from 'react'
import { logDebug } from './debugLog'
import { DebugPanel } from './DebugPanel'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logDebug(`REACT RENDER ERROR: ${error.message}\n${error.stack}\nComponent stack:${info.componentStack}`)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="app">
          <div className="card">
            <h2>Something went wrong</h2>
            <p>The app hit an error while rendering. The log below should show what happened.</p>
          </div>
          <DebugPanel />
        </div>
      )
    }
    return this.props.children
  }
}
