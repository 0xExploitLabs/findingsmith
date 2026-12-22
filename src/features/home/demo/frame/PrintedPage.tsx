import { X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { cvssOf } from "../../../../domain/severity";
import type { Finding, Project } from "../../../../domain/types";
import { splitSections } from "../../../../markdown/sections";
import { Button, cx, IconButton } from "../../../../ui/primitives";
import { ReportSheet } from "../../ReportSheet";
import { SAMPLE_CONTENTS } from "../../sample";

/**
 * A finding's page as the PDF prints it, laid over the app. It stands in for
 * the preview screen, whose PDF renderer and fonts are too heavy for a demo:
 * the page is the landing page's own drawing of the report, from the finding
 * as it is now.
 */
export function PrintedPage({
  project,
  finding,
  reference,
  leaving,
  onClose,
  onNewProject,
}: {
  project: Project;
  finding: Finding;
  reference: string;
  leaving: boolean;
  onClose: () => void;
  onNewProject: () => void;
}) {
  const sections = useMemo(() => splitSections(finding.body), [finding.body]);
  const assets = finding.assets.filter((a) => a.trim());
  const folio = SAMPLE_CONTENTS.find((entry) => entry.num === reference)?.page;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${reference} as the PDF prints it`}
      data-leaving={leaving || undefined}
      className="demo-sheet fixed inset-0 z-[120] flex flex-col bg-surface-2"
    >
      <header className="flex h-topbar shrink-0 items-center gap-2 border-b border-line bg-surface-1 pl-4 pr-2">
        <h2 className="text-ui font-medium text-ink">Preview</h2>
        <span className="font-mono text-small text-ink-faint">{reference}</span>
        <p className="ml-auto truncate text-small text-ink-muted">
          One page of the report. A project of your own downloads all of it as a PDF.
        </p>
        <Button size="sm" variant="primary" onClick={onNewProject} className="ml-2 shrink-0">
          New project
        </Button>
        <IconButton label="Close preview" onClick={onClose} data-autofocus>
          <X />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-8">
        <div className={cx("demo-sheet-page mx-auto w-[560px] max-w-full pb-8")}>
          <ReportSheet
            title={finding.title}
            score={cvssOf(finding)}
            sections={sections}
            parties={{
              client: project.client,
              name: project.name,
              preparedBy: project.preparedBy,
              classification: project.classification,
            }}
            properties={[
              ...(assets.length > 0
                ? [{ label: "Affected assets", value: assets.join(", ") }]
                : []),
              ...(finding.cwe ? [{ label: "Weakness", value: finding.cwe }] : []),
            ]}
            reference={reference}
            folio={folio ? `${folio} / 12` : ""}
            size="a4"
          />
        </div>
      </div>
    </div>
  );
}
