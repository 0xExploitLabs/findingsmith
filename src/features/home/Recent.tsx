import { ArrowUpRight } from "lucide-react";
import { useRef } from "react";
import { href } from "../../state/router";
import { PixelCorner } from "../../ui/motion";
import { countSeverities, SeverityMix } from "../../ui/SeverityMix";
import { type ProjectRow, relative } from "../projects/shared";
import { reveal, useReveals } from "./motion";
import { PAGE } from "./Section";

/** The three projects edited last, for a visitor who already writes here. */
export function Recent({ rows }: { rows: ProjectRow[] }) {
  const root = useRef<HTMLElement>(null);
  useReveals(root);
  return (
    <section ref={root} aria-labelledby="recent-title" className={`${PAGE} pt-24 sm:pt-32`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id="recent-title"
          className="text-[26px] font-medium leading-tight tracking-[-0.02em] sm:text-[32px]"
        >
          Pick up where you left off
        </h2>
        <a
          href={href({ name: "projects" })}
          className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm text-[14px] text-ink-muted transition-colors duration-(--dur-press) hover:text-ink [&_svg]:size-4"
        >
          {rows.length === 1 ? "Your project" : `All ${rows.length} projects`}
          <ArrowUpRight aria-hidden="true" />
        </a>
      </div>
      <ul {...reveal("deal")} className="mt-6 grid gap-3 md:grid-cols-3">
        {rows.slice(0, 3).map(({ project, findings }) => (
          <li
            key={project.id}
            className="tilt-card group relative overflow-hidden rounded-[14px] border border-line bg-surface-1 p-5 hover:border-line-hover"
          >
            <PixelCorner />
            <a
              href={href({ name: "project", projectId: project.id, view: "overview" })}
              className="line-clamp-2 rounded-sm text-[16px] font-semibold leading-snug tracking-[-0.01em] after:absolute after:inset-0 after:rounded-[14px]"
            >
              {project.name || "Untitled project"}
            </a>
            <p className="mt-0.5 truncate text-[13px] text-ink-faint">
              {project.client ? `${project.client}, edited ` : "Edited "}
              {relative(project.updatedAt)}
            </p>
            <div className="mt-5 min-h-9">
              {findings.length === 0 ? (
                <span className="text-[13px] text-ink-faint">No findings yet</span>
              ) : (
                <SeverityMix counts={countSeverities(findings)} />
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
