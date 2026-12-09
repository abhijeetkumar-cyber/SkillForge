// Component is the base class for class components. Only a class component can catch render errors.
import { Component } from 'react';

/**
 * Catches errors from the 3D scene, for example a browser or device without WebGL.
 * On error it shows the optional "fallback" prop, or nothing, and the page works as before.
 */
export default class SceneErrorBoundary extends Component {
  // At first there is no error.
  state = { hasError: false };

  // React calls this when a child throws during render. The returned object becomes the new state.
  static getDerivedStateFromError() {
    return { hasError: true };
  }

  // Tell the parent once, so it can change its layout (for example show a plain list).
  componentDidCatch() {
    this.props.onError?.();
  }

  // After an error show the fallback (nothing by default), else show the scene.
  // The game page passes a fallback message; the home page decoration shows nothing.
  render() {
    return this.state.hasError ? (this.props.fallback ?? null) : this.props.children;
  }
}
