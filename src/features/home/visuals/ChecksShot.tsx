import { Badge } from "../../../ui/primitives";
import { Tabs } from "../../../ui/Tabs";
import { ChecksPanel } from "../../report/ChecksPanel";
import type { Check } from "../../report/checks";

const noop = () => {};

/** What the checks say of the sample report: three open, the rest passed. */
const CHECKS: Check[] = [
  { id: "gaps", ok: false, label: "F-003 needs remediation" },
  {
    id: "marker",
    ok: false,
    label: "“TODO” left in F-002",
    quote: "TODO: add the second request",
  },
  { id: "startDate", ok: false, label: "Testing period is not set" },
  ...[
    "Client is set",
    "Prepared by is set",
    "Report date is set",
    "Executive summary is written",
    "Scope is written",
    "No example text left",
  ].map((label) => ({ id: label, ok: true, label })),
];

/** The preview's rail, drawn with the app's own checks panel. */
export function ChecksShot() {
  return (
    <div className="bg-bg">
      <div className="flex h-topbar items-center border-b border-line pl-4 pr-2">
        <Tabs
          id="sample-rail"
          label="Checks and design"
          value="checks"
          onChange={noop}
          className="flex-1"
          tabs={[
            { value: "checks", label: "Checks", badge: <Badge tone="warn">3</Badge> },
            { value: "design", label: "Design" },
          ]}
        />
      </div>
      <ChecksPanel checks={CHECKS} showPassed />
    </div>
  );
}
