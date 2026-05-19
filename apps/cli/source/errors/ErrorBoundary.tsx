import { Component, type ReactNode } from 'react'
import { handleFatalError } from './handler.js'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export default class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  override componentDidCatch(err: unknown): void {
    handleFatalError(err)
  }

  override render() {
    if (this.state.hasError) return null
    return this.props.children
  }
}
