import type { FindingName } from "../src/data/localApi";

const quoted = ({ ref, title }: FindingName) => `${ref} "${title}"`;

/**
 * Which finding each printed ID stood for when an agent was given it. The
 * tester can renumber a report at any moment, and an agent goes on with the
 * IDs it knows: its text must not land in the finding that has one of them now.
 */
export function givenIds() {
  /** By report, then by the printed ID in lower case. */
  const reports = new Map<string, Map<string, string>>();
  const inReport = (projectId: string) => reports.get(projectId) ?? new Map<string, string>();
  const give = (projectId: string, { ref, id }: Pick<FindingName, "ref" | "id">) => {
    reports.set(projectId, inReport(projectId).set(ref.toLowerCase(), id));
  };

  return {
    give,

    /** The finding an ID stood for; undefined when this agent was never given it. */
    meantBy: (projectId: string, ref: string) => inReport(projectId).get(ref.toLowerCase()),

    /**
     * Why nothing was written: `ref` is not the ID of the finding the agent
     * means, which is `meant`. `findings` are the IDs as they are now, which it
     * learns by this.
     */
    learn(
      projectId: string,
      ref: string,
      meant: string | undefined,
      findings: FindingName[],
    ): string {
      if (!meant) {
        const now = findings.find((f) => f.ref.toLowerCase() === ref.toLowerCase());
        if (!now) {
          return `There is no finding ${ref} in this report. Use the ID that add_finding returned, or call add_finding first.`;
        }
        give(projectId, now);
        return `Nothing was written: you have not worked on ${ref} in this session. It is ${quoted(now)}. If that is the finding you mean, make the same call again.`;
      }
      // All of its own at once, so that no ID stands for two findings.
      const own = new Set(inReport(projectId).values());
      const still = findings.filter((f) => own.has(f.id));
      reports.delete(projectId);
      for (const f of still) give(projectId, f);
      const target = still.find((f) => f.id === meant);
      return [
        `Nothing was written: the findings' IDs have changed since you were given ${ref}.`,
        target
          ? `The finding you know as ${ref} is ${quoted(target)} now. Make the call again with ${target.ref}.`
          : `The finding you know as ${ref} has been deleted. Do not write it again unless the user asks.`,
        ...(still.length ? [`Your findings are now: ${still.map(quoted).join(", ")}.`] : []),
      ].join(" ");
    },
  };
}
