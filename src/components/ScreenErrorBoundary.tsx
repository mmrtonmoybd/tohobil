import { Component, type ReactNode } from 'react';
import i18n from 'i18next';

/**
 * Keeps one broken screen from blanking the whole app. Shows a short message
 * with a way back; `resetKey` (the route) clears the error on navigation.
 */
export class ScreenErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean; key: string }> {
  state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: { resetKey: string }, state: { failed: boolean; key: string }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }

  componentDidCatch(error: unknown) {
    console.error('Screen failed', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="screen-error" role="alert">
        <span className="material-symbols-rounded">error</span>
        <h2>{i18n.t('common.screenErrorTitle')}</h2>
        <p>{i18n.t('common.screenErrorBody')}</p>
        <button type="button" className="primary-button" onClick={() => window.history.back()}>
          {i18n.t('feature.back')}
        </button>
      </div>
    );
  }
}
