import { Component, type ReactNode } from "react";

interface Props {
  /** The address on screen: another one is tried afresh. */
  at: string;
  children: ReactNode;
}

/**
 * Says that a screen could not be drawn, in its place. Without it the whole
 * app goes blank, and the other projects cannot be reached.
 */
export class ErrorBoundary extends Component<Props, { problem: string | null }> {
  override state = { problem: null };

  static getDerivedStateFromError(error: unknown) {
    return { problem: error instanceof Error ? error.message : String(error) };
  }

  override componentDidUpdate(before: Props) {
    if (before.at !== this.props.at && this.state.problem !== null)
      this.setState({ problem: null });
  }

  override render() {
    if (this.state.problem === null) return this.props.children;
    return (
      <div
        role="alert"
        className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center"
      >
        <p className="text-[15px] font-medium">This page could not be shown.</p>
        <p className="max-w-[60ch] text-ui text-ink-muted [overflow-wrap:anywhere]">
          What you wrote is still stored. {this.state.problem}
        </p>
        <a href="#/projects" className="text-ui text-accent hover:underline">
          Back to projects
        </a>
      </div>
    );
  }
}
