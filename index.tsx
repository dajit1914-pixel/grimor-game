import React, {Component, type ErrorInfo, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';

class ErrorBoundary extends Component<
  {children: ReactNode},
  {error: string | null}
> {
  state = {error: null as string | null};

  static getDerivedStateFromError(error: Error) {
    return {error: error?.stack || error?.message || String(error)};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Game crashed:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={errorStyle}>
          <h2>Grimoire Vale - Loading Error</h2>
          <pre>{this.state.error}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const errorStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 999999,
  overflow: 'auto',
  padding: '20px',
  background: '#160d12',
  color: '#ffffff',
  fontSize: '14px',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
};

window.addEventListener('error', (event) => {
  console.error('JavaScript error:', event.message, event.error);
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Promise error:', event.reason);
});

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <div style={{width: '100vw', height: '100vh', overflow: 'hidden'}}>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </div>,
);
