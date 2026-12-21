import { CircleAlert, Download, LoaderCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { APP_NAME } from "../../brand";
import { download, safeFilename } from "../../data/transfer";
import type { Finding, Project } from "../../domain/types";
import { useFocusRequest } from "../../state/focus";
import { Badge, Button } from "../../ui/primitives";
import { Rail } from "../../ui/Rail";
import { TabPanel, Tabs } from "../../ui/Tabs";
import { toast } from "../../ui/toast";
import { TopBar } from "../workspace/TopBar";
import { ChecksPanel } from "./ChecksPanel";
import { reportChecks } from "./checks";
import { PdfPreview } from "./PdfPreview";
import { ReportSettings } from "./ReportSettings";
import { usePreview } from "./usePreview";

/**
 * Preview and export: the PDF page by page in the centre, the checks and the
 * design in the rail, and the one primary action, Download PDF, in the top bar.
 */
export function ReportView({
  project,
  findings,
  refs,
  onChange,
}: {
  project: Project;
  findings: Finding[];
  refs: Map<string, string>;
  onChange: (patch: Partial<Project>) => void;
}) {
  const { render, busy, error, stale, build } = usePreview(project, findings);
  const [tab, setTab] = useState<"checks" | "design">("checks");
  const [downloading, setDownloading] = useState(false);
  // A finding's "Preview" opens the page it starts on, once the pages are known.
  const [anchor, setAnchor] = useState<{ id: string; n: number } | null>(null);
  useFocusRequest(`report:${project.id}`, (target) => {
    if ("anchor" in target) setAnchor((a) => ({ id: target.anchor, n: (a?.n ?? 0) + 1 }));
  });
  const anchorPage = anchor && render ? render.report.pages[anchor.id] : undefined;
  const jump = useMemo(
    () => (anchorPage && anchor ? { page: anchorPage, n: anchor.n } : null),
    [anchorPage, anchor],
  );

  const filename = `${safeFilename([project.client, project.name].filter(Boolean).join(" ") || "report")}.pdf`;
  const checks = useMemo(
    () => reportChecks(project, findings, refs, render?.report.missing),
    [project, findings, refs, render],
  );
  const issues = checks.filter((c) => !c.ok).length;

  const onDownload = async () => {
    setDownloading(true);
    try {
      const report = stale || !render ? await build() : render.report;
      if (report) {
        download(report.blob, filename);
        toast("PDF downloaded");
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          page="Preview and export"
          rail
          actions={
            <>
              <span className="truncate font-mono text-small text-ink-faint max-xl:hidden">
                {filename}
              </span>
              <Button
                size="sm"
                variant="primary"
                icon={downloading ? <LoaderCircle className="animate-spin" /> : <Download />}
                disabled={downloading}
                aria-busy={downloading}
                onClick={onDownload}
              >
                Download PDF
              </Button>
            </>
          }
        />
        <div className="relative min-h-0 flex-1 bg-surface-2">
          {render ? (
            <PdfPreview doc={render.pdf.doc} projectId={project.id} jump={jump} />
          ) : error ? null : (
            <div className="flex h-full items-start justify-center overflow-hidden px-6 pt-6">
              <div
                role="img"
                aria-label="Typesetting the report"
                className="aspect-[595/842] w-full max-w-[794px] bg-sheet shadow-page"
              />
            </div>
          )}
          {busy ? (
            <div
              role="progressbar"
              aria-label="Typesetting the report"
              className="progress-line absolute inset-x-0 top-0 h-0.5"
            />
          ) : null}
          {error ? (
            <RenderError
              error={error}
              onRetry={() => void build()}
              over={!!render}
              className={render ? "absolute inset-x-0 top-0" : "h-full"}
            />
          ) : null}
        </div>
      </div>

      <Rail
        label="Checks and design"
        header={
          <Tabs
            id="report-rail"
            label="Checks and design"
            value={tab}
            onChange={setTab}
            className="flex-1"
            tabs={[
              {
                value: "checks",
                label: "Checks",
                badge: issues ? <Badge tone="warn">{issues}</Badge> : undefined,
              },
              { value: "design", label: "Design" },
            ]}
          />
        }
      >
        <TabPanel id="report-rail" value="checks" current={tab}>
          <ChecksPanel checks={checks} />
        </TabPanel>
        <TabPanel id="report-rail" value="design" current={tab}>
          <div className="px-4 py-3">
            <ReportSettings project={project} onChange={onChange} />
          </div>
          <p className="border-t border-line px-4 py-3 text-small text-ink-faint">
            The PDF is made in this browser. Private notes are never included.
          </p>
        </TabPanel>
      </Rail>
    </div>
  );
}

/**
 * A render that failed: over the last good one as a bar, or in its place when
 * there is none yet.
 */
function RenderError({
  error,
  onRetry,
  over,
  className,
}: {
  error: string;
  onRetry: () => void;
  over: boolean;
  className: string;
}) {
  const stale = error === "stale";
  const message = stale
    ? `${APP_NAME} was updated since this tab opened. Reload to load the new version. Your work is saved.`
    : `The report could not be rendered: ${error}`;
  const action = stale ? (
    <Button size="sm" variant="primary" onClick={() => location.reload()}>
      Reload
    </Button>
  ) : (
    <Button size="sm" onClick={onRetry}>
      Try again
    </Button>
  );
  return over ? (
    <div
      role="alert"
      className={`${className} flex items-center gap-3 border-b border-line bg-surface-1 px-4 py-2 text-ui text-ink-muted`}
    >
      <CircleAlert className="size-4 shrink-0 text-danger" />
      <p className="min-w-0 flex-1">{message}</p>
      {action}
    </div>
  ) : (
    <div
      role="alert"
      className={`${className} mx-auto flex max-w-md flex-col items-center justify-center gap-3 px-6 text-center`}
    >
      <CircleAlert className="size-6 text-danger" />
      <p className="text-ui text-ink-muted">{message}</p>
      {action}
    </div>
  );
}
