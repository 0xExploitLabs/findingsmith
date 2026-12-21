import type { Finding } from "./types";

/** A report is a retest once any finding has a status other than Open; only then is status printed. */
export function isRetest(findings: Pick<Finding, "status">[]): boolean {
  return findings.some((f) => f.status !== "Open");
}
