import { Menu as MenuIcon, PanelRight } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import { href } from "../../state/router";
import { IconButton } from "../../ui/primitives";
import { useRail } from "../../ui/Rail";
import { SHORTCUTS } from "./shortcuts";

/** What every screen's top bar needs from the project around it. */
export interface Shell {
  projectId: string;
  projectName: string;
  /** On a phone, the sidebar is a drawer the top bar opens. */
  navOpen: boolean;
  openNav: () => void;
  /** Shown at the end of the bar on a phone, where the sidebar's footer is out of sight. */
  saveState: ReactNode;
}

export const ShellContext = createContext<Shell | null>(null);

/**
 * The 44px bar at the top of every screen in a project: where you are, then
 * the screen's own actions, then the rail's toggle when the screen has a rail.
 *
 * ```tsx
 * <TopBar
 *   page="Preview and export"
 *   actions={<Button size="sm" variant="primary">Download PDF</Button>}
 *   rail
 * />
 * ```
 */
export function TopBar({
  page,
  after,
  note,
  actions,
  rail,
}: {
  /** The last step of the breadcrumb: "Overview", "Report details", "F-001". */
  page: ReactNode;
  /** What follows the breadcrumb, such as a finding's previous and next arrows. */
  after?: ReactNode;
  /** A quiet word before the actions, such as a file's name: cut short before the breadcrumb is. */
  note?: string;
  /** The screen's own actions, at the end of the bar. */
  actions?: ReactNode;
  /**
   * Whether the screen has a details rail, which adds its toggle. A picture of
   * the app says where its rail stands, instead of following the visitor's own.
   */
  rail?: boolean | { open: boolean };
}) {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("TopBar is rendered inside a project's ShellContext");
  return (
    <header className="flex h-topbar shrink-0 items-center gap-1 border-b border-line bg-surface-1 px-2 sm:px-3">
      <IconButton
        label="Open project menu"
        aria-expanded={shell.navOpen}
        aria-controls="project-nav"
        onClick={shell.openNav}
        className="md:hidden"
      >
        <MenuIcon />
      </IconButton>
      <nav aria-label="Breadcrumb" className="min-w-0 shrink">
        <ol className="flex min-w-0 items-center gap-1 text-ui">
          <li className="min-w-0 max-sm:hidden">
            <a
              href={href({ name: "project", projectId: shell.projectId, view: "overview" })}
              className="block truncate rounded-[4px] px-1 text-ink-muted transition-colors duration-(--dur-press) hover:text-ink"
            >
              {shell.projectName || "Untitled project"}
            </a>
          </li>
          <li aria-hidden="true" className="text-ink-faint max-sm:hidden">
            /
          </li>
          {/* The name of the project gives way first. On a phone, where it is not shown, this does. */}
          <li
            aria-current="page"
            className="min-w-0 truncate px-1 font-medium text-ink sm:shrink-0"
          >
            {page}
          </li>
        </ol>
      </nav>
      {after}
      <div className="flex-1" />
      {note ? (
        <span
          title={note}
          className="mr-0.5 min-w-0 shrink-[999] truncate font-mono text-small text-ink-faint max-xl:hidden"
        >
          {note}
        </span>
      ) : null}
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      <span className="md:hidden">{shell.saveState}</span>
      {rail === true ? <RailToggle /> : rail ? <RailButton open={rail.open} /> : null}
    </header>
  );
}

function RailToggle() {
  const { open, toggle } = useRail();
  return <RailButton open={open} onToggle={toggle} />;
}

function RailButton({ open, onToggle }: { open: boolean; onToggle?: () => void }) {
  return (
    <IconButton
      label={open ? "Hide side panel" : "Show side panel"}
      shortcut={SHORTCUTS.rail.keys}
      aria-pressed={open}
      onClick={onToggle}
      className={open ? "text-ink" : undefined}
    >
      <PanelRight />
    </IconButton>
  );
}
