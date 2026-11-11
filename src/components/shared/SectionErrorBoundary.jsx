import { Component } from 'react';

/** Keeps one broken section from unmounting the rest of the page. */
export default class SectionErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className={`text-sm text-red-700 leading-relaxed rounded-xl border border-red-100 bg-red-50 px-4 py-4 ${this.props.showReload ? 'm-4' : ''}`}>
          <p>{this.props.label || 'This section'} could not be shown.</p>
          {this.props.showReload && (
            <button type="button" className="btn-secondary mt-3" onClick={() => window.location.reload()}>
              Reload
            </button>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}
