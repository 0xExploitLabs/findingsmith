import { createHash } from "node:crypto";
import type { Finding } from "../src/domain/types";

/**
 * Names a finding's contents as an agent sees them: it changes with anything
 * an agent can read and write, and not with the tester's private notes or the
 * finding's place in the sidebar.
 */
export function revisionOf(f: Finding): string {
  const seen = [
    f.number,
    f.title,
    f.status,
    f.cvss,
    f.manualSeverity,
    f.override && [f.override.severity, f.override.reason],
    f.cwe,
    f.cve,
    f.assets,
    f.properties,
    f.body,
  ];
  return createHash("sha256").update(JSON.stringify(seen)).digest("hex").slice(0, 12);
}
