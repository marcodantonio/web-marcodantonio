import { Component, type ReactNode } from "react";
import Crash from "@/components/crash";

/** Shows the error page when a page breaks. The header and the footer stay. */
export default class CrashBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    return this.state.broken ? <Crash reset={() => this.setState({ broken: false })} /> : this.props.children;
  }
}
