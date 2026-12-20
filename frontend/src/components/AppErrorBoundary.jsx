import { Component } from 'react';
import styles from '../features/posts/Posts.module.css';

// Catch render/chunk-loading failures instead of leaving a blank application.
export class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main
        id="main-content"
        className={styles.stateCard}
        role="alert"
        style={{ maxWidth: '640px', margin: '32px auto' }}
      >
        <h1>Fragment couldn't load.</h1>
        <p>Reload to recover the page. Your locally saved draft should remain available.</p>
        <button
          className={styles.primaryButton}
          type="button"
          onClick={() => window.location.reload()}
        >
          Reload page
        </button>
      </main>
    );
  }
}
