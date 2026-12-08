/**
 * @file Global React Error Boundary
 * @description Catches unexpected rendering errors in child components and displays
 * a recoverable fallback UI instead of crashing the entire application.
 * @module components/ErrorBoundary
 */

import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Uncaught UI error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="container py-5 text-center">
          <h2 className="fw-bold text-danger">Something went wrong</h2>
          <p className="text-secondary mb-4">
            An unexpected error occurred while rendering this page.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={this.handleReset}
          >
            Return to Dashboard
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
