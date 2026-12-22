import { CircleAlert, RefreshCw } from "lucide-react";
import { type ReactNode, useSyncExternalStore } from "react";
import { APP_NAME, LOCAL_COMMAND } from "../../brand";
import { linkState, onLinkState } from "../../data/localServer";
import { Button } from "../../ui/primitives";
import { AgentBar } from "./AgentBar";

/**
 * Around the whole app where the local server keeps the projects. It says what
 * the tester has to know of that server, over the screen they are on: that it
 * has stopped, that a file could not be read, that a newer version runs, or
 * that this tab has not been let in.
 */
export function LocalFrame({ children }: { children: ReactNode }) {
  const { link, outdated, unreadable } = useSyncExternalStore(onLinkState, linkState);
  const locked = link === "locked";
  return (
    <div className="flex h-full flex-col">
      <div aria-live="polite" className="shrink-0">
        {link === "gone" ? (
          <Strip>
            {APP_NAME} has stopped. What you write stays in this tab, and is saved once it runs
            again: <Command />
          </Strip>
        ) : null}
        {outdated && link === "ok" ? (
          <Strip
            action={
              <Button size="sm" icon={<RefreshCw />} onClick={() => window.location.reload()}>
                Reload
              </Button>
            }
          >
            A newer version of {APP_NAME} is running. Reload this tab to use it.
          </Strip>
        ) : null}
        {unreadable.length > 0 ? (
          <Strip>
            {unreadable.length === 1
              ? "A file could not be read, and was left as it is:"
              : `${unreadable.length} files could not be read, and were left as they are:`}
            <ul className="max-h-20 overflow-y-auto font-mono text-small text-ink-muted">
              {unreadable.map((path) => (
                <li key={path} className="[overflow-wrap:anywhere]">
                  {path}
                </li>
              ))}
            </ul>
          </Strip>
        ) : null}
      </div>
      {/* Kept as it is under the screen below: it may hold edits that are not saved yet. */}
      <div inert={locked} className="min-h-0 flex-1">
        {children}
      </div>
      {link === "ok" ? <AgentBar /> : null}
      {locked ? <Locked /> : null}
    </div>
  );
}

function Strip({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-line bg-warn-soft px-4 py-2 text-ui text-ink">
      <CircleAlert aria-hidden="true" className="size-4 shrink-0 self-start text-warn mt-0.5" />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

function Command() {
  return (
    <code className="select-all whitespace-nowrap rounded-[4px] bg-code px-1.5 py-0.5 text-small text-ink">
      {LOCAL_COMMAND}
    </code>
  );
}

function Locked() {
  return (
    <main className="fixed inset-0 z-[250] flex flex-col items-center justify-center bg-bg px-6 text-center">
      <h1 className="text-title">This tab has no access yet</h1>
      <p className="mt-2 max-w-[52ch] text-[14px] text-ink-muted">
        {APP_NAME} opens from an address that works once. Run this in a terminal to get a new one:
      </p>
      <p className="mt-5 text-[14px]">
        <Command />
      </p>
      <p className="mt-5 max-w-[52ch] text-[14px] text-ink-muted">
        This tab carries on by itself after that.
      </p>
    </main>
  );
}
