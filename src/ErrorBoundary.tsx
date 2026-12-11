import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

/**
 * If a render throws, the page says so and offers a way back instead of going blank.
 * The request and the saved versions stay in this browser, so nothing is lost.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept in the console for whoever is looking, never sent anywhere.
    console.error('BriefReady stopped rendering:', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div className="app">
        <main id="main">
          <section className="sheet" style={{ margin: '4rem auto', maxWidth: '46rem' }}>
            <header className="sheet-head">
              <span className="num">!</span>
              <h3>Something went wrong on this page</h3>
            </header>
            <p>
              Nothing you pasted was sent anywhere, and anything you saved is still in this browser. Reloading the page brings back the last
              state it had. If it happens again, use <strong>Download Markdown</strong> from the previous session if you still have it open in
              another tab.
            </p>
            <div className="row">
              <button className="primary" onClick={() => window.location.reload()}>
                Reload the page
              </button>
            </div>
          </section>
        </main>
      </div>
    )
  }
}
