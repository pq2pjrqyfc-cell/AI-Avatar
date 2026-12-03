import { Component, type ReactNode } from 'react';

/** Keeps one failing screen (e.g. a WebGL context loss) from blanking the app. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('[AI Woman] screen error', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="error-box">
        <p>Something went wrong on this screen.</p>
        <p className="muted small">{this.state.error.message}</p>
        <button className="btn primary" onClick={() => this.setState({ error: undefined })}>Try again</button>
      </div>
    );
  }
}
