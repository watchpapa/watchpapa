import { Component } from "react";
import { useLocation } from "react-router-dom";
import Button from "./ui/Button.jsx";

// Without this a page that fails to load or to draw leaves a black screen.
class Boundary extends Component {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  // Going elsewhere is a fresh try.
  componentDidUpdate({ path }) {
    if (path !== this.props.path && this.state.hasFailed) this.setState({ hasFailed: false });
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex max-w-sm flex-col items-center gap-4 px-4 py-24 text-center">
        <p className="text-lg font-bold text-white">This page did not load</p>
        <p className="text-sm text-text-muted">The site may have been updated while it was open. Reloading usually fixes it.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <a href="/" className="text-sm text-text-muted underline underline-offset-4 hover:text-white">Go to the home page</a>
      </div>
    );
  }
}

export default function RouteError({ children }) {
  return <Boundary path={useLocation().pathname}>{children}</Boundary>;
}
