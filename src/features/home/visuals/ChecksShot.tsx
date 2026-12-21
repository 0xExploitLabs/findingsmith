import { ChevronDown, Circle, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Tabs } from "../../../ui/Tabs";

const noop = () => {};
const PASSED = [
  "Client is set",
  "Prepared by is set",
  "Report date is set",
  "Executive summary is written",
  "Scope is written",
];

/** One open check: what is missing, and where. */
function Open({ where, children }: { where: string; children: ReactNode }) {
  return (
    <li className="flex gap-2.5 rounded-control px-2 py-2">
      <Circle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warn" />
      <span className="min-w-0">
        <span className="block text-ink">{children}</span>
        <span className="block text-small text-ink-faint">{where}</span>
      </span>
    </li>
  );
}

/** The checks in the preview's rail, catching what a report should not be sent with. */
export function ChecksShot() {
  return (
    <div className="bg-bg">
      <div className="flex h-11 items-center border-b border-line px-3">
        <Tabs
          id="sample-rail"
          label="Rail"
          value="checks"
          onChange={noop}
          tabs={[
            { value: "checks", label: "Checks" },
            { value: "design", label: "Design" },
          ]}
        />
      </div>
      <div className="px-2 pb-3 pt-4">
        <p className="px-2 text-[15px] font-semibold">3 to review</p>
        <ul className="mt-2">
          <Open where="F-004 Invoices of other customers can be read">Needs remediation</Open>
          <Open where="F-006, Steps to reproduce">
            Still says <q className="font-mono text-small">TODO: add the second request</q>
          </Open>
          <Open where="Report details">Testing period is not set</Open>
        </ul>
        <p className="mt-2 flex items-center gap-1.5 border-t border-line px-2 pt-3 text-ink-faint">
          <ChevronDown aria-hidden="true" className="size-4" />5 passed
        </p>
        <ul className="mt-1 text-ink-faint">
          {PASSED.map((text) => (
            <li key={text} className="flex items-center gap-2.5 px-2 py-1.5">
              <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-ok" />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
