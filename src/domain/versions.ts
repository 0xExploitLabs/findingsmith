import { today } from "./factories";
import type { Project } from "./types";

/** The version after this one: "1.0" gives "1.1", "2" gives "3". Anything else is kept. */
function bump(version: string): string {
  const dotted = /^(\d+)\.(\d+)$/.exec(version.trim());
  if (dotted) return `${dotted[1]}.${Number(dotted[2]) + 1}`;
  const whole = /^(\d+)$/.exec(version.trim());
  return whole ? String(Number(whole[1]) + 1) : version;
}

/**
 * A new row at the end of the version history, dated today and written by
 * the report's author. The first row records the document's version as it
 * stands; each later one is the next version, which the document takes on.
 */
export function addVersion(project: Pick<Project, "version" | "history" | "preparedBy">) {
  const last = project.history.at(-1);
  const version = last ? bump(last.version) : project.version.trim() || "1.0";
  return {
    version,
    history: [
      ...project.history,
      { version, date: today(), author: project.preparedBy, description: "" },
    ],
  };
}
