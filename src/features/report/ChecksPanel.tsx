import { ChevronDown, CircleAlert, FileCheck, Info, Check as Tick } from "lucide-react";
import { useState } from "react";
import { cx } from "../../ui/primitives";
import { type Check, followCheck } from "./checks";

/**
 * What stands between the tester and sending: how many checks are open, then
 * each open one as a link to its fix, then notices, then the passed ones,
 * folded away.
 */
export function ChecksPanel({
  checks,
  showPassed: passedAtFirst = false,
}: {
  checks: Check[];
  /** Opens with the passed checks unfolded. */
  showPassed?: boolean;
}) {
  const [showPassed, setShowPassed] = useState(passedAtFirst);
  const open = checks.filter((c) => !c.ok);
  const notices = checks.filter((c) => c.notice);
  const passed = checks.filter((c) => c.ok && !c.notice);
  return (
    <div className="px-4 py-3">
      {open.length > 0 ? (
        <p className="text-ui font-medium text-ink">{open.length} to review</p>
      ) : (
        <p className="flex items-center gap-1.5 text-ui font-medium text-ok">
          <FileCheck aria-hidden="true" className="size-4 shrink-0" />
          Ready to send
        </p>
      )}
      {open.length > 0 || notices.length > 0 ? (
        <ul className="-mx-2 mt-2" aria-label="To review">
          {open.map((c) => (
            <Row key={c.id} check={c} icon={<CircleAlert className="text-warn" />} />
          ))}
          {notices.map((c) => (
            <Row key={c.id} check={c} icon={<Info className="text-ink-faint" />} />
          ))}
        </ul>
      ) : null}
      {passed.length > 0 ? (
        <div className="mt-3 border-t border-line pt-2">
          <button
            type="button"
            aria-expanded={showPassed}
            aria-controls="checks-passed"
            onClick={() => setShowPassed((s) => !s)}
            className="-ml-1 flex h-6 items-center gap-1 rounded-[4px] px-1 text-small font-medium text-ink-muted transition-colors duration-(--dur-press) hover:text-ink"
          >
            {passed.length} passed
            <ChevronDown
              aria-hidden="true"
              className={cx(
                "size-3.5 text-ink-faint transition-transform duration-(--dur-menu) ease-(--ease-enter)",
                !showPassed && "-rotate-90",
              )}
            />
          </button>
          {showPassed ? (
            <ul id="checks-passed" className="-mx-2 mt-1">
              {passed.map((c) => (
                <li key={c.id} className="flex gap-2 px-2 py-1 text-ui text-ink-muted">
                  <Tick aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-faint" />
                  {c.label}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ check, icon }: { check: Check; icon: React.ReactNode }) {
  const body = (
    <>
      <span className="mt-0.5 flex shrink-0 [&_svg]:size-4">{icon}</span>
      <span className="min-w-0">
        <span className={check.notice ? "text-ink-muted" : "text-ink"}>{check.label}</span>
        {check.quote ? (
          <span className="mt-0.5 block truncate text-small text-ink-faint">“{check.quote}”</span>
        ) : null}
      </span>
    </>
  );
  return (
    <li>
      {check.link ? (
        <a
          href={check.link}
          onClick={() => followCheck(check)}
          className="flex gap-2 rounded-control px-2 py-1 text-ui transition-colors duration-(--dur-press) hover:bg-hover"
        >
          {body}
        </a>
      ) : (
        <div className="flex gap-2 px-2 py-1 text-ui">{body}</div>
      )}
    </li>
  );
}
