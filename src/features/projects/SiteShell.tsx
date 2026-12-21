import { type ReactNode, useState } from "react";
import { APP_NAME, ORG_EMAIL, ORG_LINKS, ORG_NAME, ORG_URL, REPO_URL } from "../../brand";
import { href, type Route } from "../../state/router";
import { GitHubMark } from "../../ui/GitHubMark";
import { cx } from "../../ui/primitives";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { Cicada, Wordmark } from "../../ui/Wordmark";
import { importFile } from "./shared";

/**
 * The pill buttons of the two site pages: "solid" is the one main action,
 * "soft" sits beside it, "field" stands on the sky blue field.
 */
export function siteButton(kind: "solid" | "soft" | "field", className?: string): string {
  return cx(
    "inline-flex h-11 select-none items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[14px] font-medium transition-[translate,background-color,box-shadow] duration-(--dur-press) ease-(--ease-enter) hover:-translate-y-px active:translate-y-0 [&_svg]:size-4 [&_svg]:shrink-0",
    kind === "solid" && "bg-ink text-bg shadow-page",
    kind === "soft" && "bg-surface-1 text-ink shadow-page hover:bg-surface-2",
    kind === "field" && "bg-on-field text-sheet",
    className,
  );
}

/** The parts of the landing page the header links to, by the id of their section. */
export const PAGE_PARTS = [
  ["features", "Features"],
  ["library", "Library"],
  ["report", "Report"],
  ["faq", "FAQ"],
] as const;

/**
 * The frame both site pages share: the floating header, the footer, and a
 * page-wide drop target for project files. The page scrolls natively.
 */
export function SiteShell({
  current,
  projectCount,
  onNewProject,
  children,
}: {
  current: Extract<Route, { name: "home" | "projects" }>["name"];
  projectCount: number | null;
  onNewProject: () => void;
  children: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a file drop target; "Import project file" is the accessible route to the same action
    <div
      // The header floats over the page: keep focused and linked-to targets clear of it.
      data-scroller=""
      className="relative h-full scroll-pt-[76px] overflow-y-auto"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        // Only when the pointer leaves the window, not when it crosses into a child.
        if (!e.relatedTarget) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files[0];
        if (file) void importFile(file);
      }}
    >
      <div className="flex min-h-full flex-col">
        <SiteHeader current={current} projectCount={projectCount} onNewProject={onNewProject} />
        <main className="flex-1">{children}</main>
        <SiteFooter onNewProject={onNewProject} />
      </div>
      {dragging ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-3 z-30 flex items-center justify-center rounded-dialog border-2 border-dashed border-accent bg-scrim animate-fade"
        >
          <p className="rounded-full bg-surface-1 px-5 py-2.5 text-[14px] font-medium shadow-page">
            Drop the project file to import it
          </p>
        </div>
      ) : null}
    </div>
  );
}

const PILL = "flex h-11 items-center rounded-full bg-surface-1 shadow-page";
const PILL_LINK =
  "flex h-8 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium text-ink-muted transition-colors duration-(--dur-press) ease-(--ease-enter) hover:bg-hover hover:text-ink max-sm:px-2.5";

function SiteHeader({
  current,
  projectCount,
  onNewProject,
}: {
  current: "home" | "projects";
  projectCount: number | null;
  onNewProject: () => void;
}) {
  return (
    <header className="pointer-events-none sticky top-0 z-20 h-[68px] shrink-0">
      <div className="mx-auto flex h-full max-w-[1240px] items-center gap-2 px-6 [&>*]:pointer-events-auto">
        <nav aria-label="Main" className={cx(PILL, "gap-0.5 pl-4 pr-1.5 max-sm:pl-3")}>
          <a
            href={href({ name: "home" })}
            aria-label={`${APP_NAME}, home`}
            className="mr-2 rounded-md max-sm:mr-1"
          >
            {/* A phone has room for the mark alone; the link's label still names it. */}
            <Wordmark compact flap className="max-sm:[&>span:not(.cicada)]:hidden" />
          </a>
          {current === "home"
            ? PAGE_PARTS.map(([id, label]) => (
                <a key={id} href={`#${id}`} className={cx(PILL_LINK, "max-lg:hidden")}>
                  {label}
                </a>
              ))
            : null}
          <a
            href={href({ name: "projects" })}
            aria-current={current === "projects" ? "page" : undefined}
            className={cx(PILL_LINK, current === "projects" && "bg-surface-3 text-ink")}
          >
            Projects
            {projectCount ? (
              <span className="text-[12.5px] tabular-nums text-ink-faint">{projectCount}</span>
            ) : null}
          </a>
        </nav>
        <span className={cx(PILL, "ml-auto gap-0.5 px-2")}>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={`${APP_NAME} on GitHub`}
            title={`${APP_NAME} on GitHub`}
            // The narrowest phones have no room for it; the footer links there too.
            className="inline-flex size-7 items-center justify-center rounded-lg text-ink-muted transition-[background-color,color,scale] duration-(--dur-press) ease-(--ease-enter) hover:bg-hover hover:text-ink active:scale-90 active:bg-press max-[359px]:hidden"
          >
            <GitHubMark className="size-4" />
          </a>
          <ThemeToggle />
        </span>
        {/* The projects page has its own "New project" beside its title. */}
        {current === "home" ? (
          projectCount ? (
            <a href={href({ name: "projects" })} className={siteButton("solid", "max-sm:hidden")}>
              Open projects
            </a>
          ) : (
            <button
              type="button"
              onClick={onNewProject}
              className={siteButton("solid", "max-sm:hidden")}
            >
              New project
            </button>
          )
        ) : null}
      </div>
    </header>
  );
}

const FOOT_LINK =
  "rounded-sm text-ink underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-(--dur-press) hover:decoration-current";

function SiteFooter({ onNewProject }: { onNewProject: () => void }) {
  return (
    // data-live: the big cicada at its foot rests its wings slowly.
    <footer data-live="" className="site-footer shrink-0 overflow-hidden pt-20 sm:pt-28">
      <div className="mx-auto max-w-[1240px] px-6">
        <div className="grid gap-x-16 gap-y-12 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div>
            <p className="font-display text-[64px] italic leading-[0.9] tracking-[-0.02em] sm:text-[88px]">
              {APP_NAME}
            </p>
            <a
              href={ORG_URL}
              target="_blank"
              rel="noreferrer"
              className="group/org mt-4 inline-flex items-center gap-2.5 rounded-md text-[15px] text-ink-muted transition-colors duration-(--dur-press) hover:text-ink"
            >
              <Cicada flap="greet" className="h-[15px] text-ink" />
              <span>
                by{" "}
                <span className="font-medium text-ink [font-feature-settings:'zero']">
                  {ORG_NAME}
                </span>
              </span>
            </a>
            <p className="mt-5 max-w-[40ch] text-[14.5px] leading-relaxed text-ink-muted">
              Pentest reports, written like notes. Everything is stored in this browser’s IndexedDB
              and never leaves this device.
            </p>
            <ul
              aria-label={`${ORG_NAME} elsewhere`}
              className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[14.5px]"
            >
              {ORG_LINKS.map(({ label, url }) => (
                <li key={label}>
                  <a href={url} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    {label}
                  </a>
                </li>
              ))}
              <li>
                <a href={`mailto:${ORG_EMAIL}`} className={FOOT_LINK}>
                  {ORG_EMAIL}
                </a>
              </li>
            </ul>
          </div>
          <nav aria-label="Footer" className="contents">
            <div>
              <h2 className="text-[13px] text-ink-faint">Product</h2>
              <ul className="mt-3 space-y-2 text-[14.5px]">
                <li>
                  <a href={href({ name: "home" })} className={FOOT_LINK}>
                    Overview
                  </a>
                </li>
                <li>
                  <a href={href({ name: "projects" })} className={FOOT_LINK}>
                    Projects
                  </a>
                </li>
                <li>
                  <button type="button" onClick={onNewProject} className={FOOT_LINK}>
                    New project
                  </button>
                </li>
                <li>
                  <a href={REPO_URL} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    Source on GitHub
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="text-[13px] text-ink-faint">Made by</h2>
              <ul className="mt-3 space-y-2 text-[14.5px]">
                <li>
                  <a href={ORG_URL} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    <span className="[font-feature-settings:'zero']">{ORG_NAME}</span>
                  </a>
                </li>
                <li className="text-ink-muted">No account, no server</li>
                <li className="text-ink-muted">MIT or Apache-2.0</li>
              </ul>
            </div>
          </nav>
        </div>
      </div>
      <Cicada
        hatch
        flap="idle"
        className="footer-cicada mx-auto mt-14 block! w-[min(1100px,92%)] translate-y-[18%] text-field sm:mt-20"
      />
    </footer>
  );
}
