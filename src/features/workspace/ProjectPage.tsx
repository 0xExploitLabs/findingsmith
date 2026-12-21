import { useEffect, useRef } from "react";
import { STANDARD_SECTIONS } from "../../domain/factories";
import type { Project } from "../../domain/types";
import { Rail } from "../../ui/Rail";
import { DocLayout } from "../doc/DocLayout";
import { AddSections, Title } from "../doc/DocParts";
import { ReportProperties } from "../doc/ReportProperties";
import { useDocFocus } from "../doc/useDocFocus";
import { type DocController, DocEditor } from "../editor/DocEditor";
import { TopBar } from "./TopBar";

/**
 * Sections offered under the report text until present. The confidentiality
 * statement and disclaimer start from standard wording.
 */
const PROJECT_SECTIONS = [
  "Executive summary",
  "Scope",
  "Methodology",
  "Limitations",
  "Strategic recommendations",
  "Conclusion",
  "Confidentiality statement",
  "Disclaimer",
];

/** What to write under each of the report's usual sections. */
const PROJECT_HINTS = {
  "executive summary":
    "What was tested, how it held up and what to do first, for a reader who is not technical.",
  scope: "The targets that were tested, and what was left out.",
  methodology: "How the testing was done: the standards followed, the approach, the tools.",
  limitations: "What restricted the testing: time, access, environments, exclusions.",
  "strategic recommendations": "The changes that would prevent whole classes of findings.",
  conclusion: "The overall result, and the next steps you recommend.",
};

/**
 * Report details: the report's title and the text that comes before the
 * findings (summary, scope, methodology) in the centre, and all of its
 * metadata in the rail.
 */
export function ProjectPage({
  project,
  onChange,
  reveal,
}: {
  project: Project;
  onChange: (patch: Partial<Project>) => void;
  /** A section to scroll to, asked for from the sidebar or search; `n` asks again for the same one. */
  reveal?: { title: string; n: number } | null;
}) {
  const editor = useRef<DocController | null>(null);
  // After the editor has laid out its first lines, so the section is where it will stay.
  useEffect(() => {
    if (!reveal) return;
    const frame = requestAnimationFrame(() => editor.current?.revealSection(reveal.title));
    return () => cancelAnimationFrame(frame);
  }, [reveal]);
  useDocFocus(`details:${project.id}`, editor);

  return (
    <DocLayout
      bar={<TopBar page="Report details" rail />}
      rail={
        <Rail label="Report details">
          <ReportProperties project={project} onChange={onChange} />
        </Rail>
      }
      docKey={project.id}
      body={project.body}
      editor={editor}
    >
      <Title
        value={project.name}
        onChange={(name) => onChange({ name })}
        onEnter={() => editor.current?.focusFirstSection()}
        placeholder="Untitled project"
      />
      <div className="mt-5">
        <DocEditor
          key={project.id}
          controller={editor}
          label="Report text"
          projectId={project.id}
          value={project.body}
          onChange={(body) => onChange({ body })}
          placeholder="Write the executive summary, scope and methodology. Each ## heading becomes a section of the report."
          hints={PROJECT_HINTS}
        />
        <AddSections
          body={project.body}
          sections={PROJECT_SECTIONS}
          onAdd={(t) => editor.current?.addSection(t, STANDARD_SECTIONS[t])}
        />
      </div>
    </DocLayout>
  );
}
