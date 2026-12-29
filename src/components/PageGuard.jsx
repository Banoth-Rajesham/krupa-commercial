import { Component } from 'react';
import { Button, Empty } from './ui';

// When something on a page breaks, this shows a message instead of a blank screen. The menu keeps working.
export default class PageGuard extends Component {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error) {
    console.error('The page stopped working:', error);
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <section className="card" role="alert">
        <Empty title="This page stopped working">
          <p>Your saved records are safe. Load the page again to continue.</p>
          <Button variant="primary" onClick={() => window.location.reload()}>Load again</Button>
        </Empty>
      </section>
    );
  }
}
