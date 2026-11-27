import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Widget name shown in the fallback message. */
  name: string;
}

interface State {
  failed: boolean;
}

/**
 * Isolates a widget so a rendering error does not take down the dashboard.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env?.DEV) console.error(`[${this.props.name}]`, error, info.componentStack);
  }

  private retry = (): void => this.setState({ failed: false });

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="panel" role="alert">
        <h2>{this.props.name} unavailable</h2>
        <p>Other dashboard features remain available.</p>
        <button type="button" onClick={this.retry}>
          Retry widget
        </button>
      </section>
    );
  }
}
