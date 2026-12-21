import { CircleAlert, CircleCheck, Download, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APP_NAME } from "../../brand";
import { download, safeFilename } from "../../data/transfer";
import type { Finding, Project } from "../../domain/types";
import { SheetMark } from "../../ui/Plot";
import { Badge, Button } from "../../ui/primitives";
import { Rail, RailSection } from "../../ui/Rail";
import { toast } from "../../ui/toast";
import { TopBar } from "../workspace/TopBar";
import { reportChecks } from "./checks";
import { ReportSettings } from "./ReportSettings";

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
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const generation = useRef(0);
  const snapshot = useRef({ project, findings });
  snapshot.current = { project, findings };

  const build = useCallback(async () => {
    const id = ++generation.current;
    setBusy(true);
    setError(null);
    try {
      const { renderReport } = await import("../../pdf/render");
      const out = await renderReport(snapshot.current.project, snapshot.current.findings);
      if (id !== generation.current) return null;
      setBlob(out);
      setUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(out);
      });
      setStale(false);
      return out;
    } catch (err) {
      if (id === generation.current) {
        const message = err instanceof Error ? err.message : String(err);
        // A deploy replaced the lazily loaded PDF engine while this tab was open.
        setError(
          /dynamically imported module|Importing a module script failed/i.test(message)
            ? "stale"
            : message,
        );
      }
      return null;
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: build once on open; later edits are handled below
  useEffect(() => {
    void build();
  }, []);

  // Edits made while the report is open (design settings) re-render it after a pause.
  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: any change to the inputs schedules a rebuild
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setStale(true);
    const timer = setTimeout(() => void build(), 700);
    return () => clearTimeout(timer);
  }, [project, findings]);

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  const filename = `${safeFilename([project.client, project.name].filter(Boolean).join(" ") || "report")}.pdf`;
  const list = useMemo(() => reportChecks(project, findings, refs), [project, findings, refs]);
  const issues = list.filter((c) => !c.ok).length;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          page="Preview and export"
          rail
          actions={
            <>
              <span className="truncate font-mono text-small text-ink-faint max-lg:hidden">
                {filename}
              </span>
              <Button
                size="sm"
                variant="primary"
                icon={<Download />}
                disabled={busy && !blob}
                onClick={async () => {
                  const out = stale || !blob ? await build() : blob;
                  if (out) {
                    download(out, filename);
                    toast("PDF downloaded");
                  }
                }}
              >
                Download PDF
              </Button>
            </>
          }
        />
        <div className="relative min-h-0 flex-1 bg-surface-2">
          {error ? (
            <div className="m-auto flex h-full max-w-md flex-col items-center justify-center gap-3 text-center">
              <CircleAlert className="size-6 text-danger" />
              {error === "stale" ? (
                <>
                  <p className="text-[13.5px] text-ink-muted">
                    {APP_NAME} was updated since this tab opened. Reload to load the new version.
                    Your work is saved.
                  </p>
                  <Button size="sm" variant="primary" onClick={() => location.reload()}>
                    Reload
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-[13.5px] text-ink-muted">
                    The report could not be rendered: {error}
                  </p>
                  <Button size="sm" onClick={() => void build()}>
                    Try again
                  </Button>
                </>
              )}
            </div>
          ) : url ? (
            <iframe
              title="Report preview"
              src={`${url}#toolbar=0&navpanes=0&view=FitH`}
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-[13px] text-ink-muted">
              <SheetMark loop className="size-20" />
              Typesetting your report
            </div>
          )}
          {busy && url ? (
            <div className="absolute right-4 top-4 flex items-center gap-2 rounded-lg border border-line-strong bg-surface-1 px-3 py-1.5 text-[12px] text-ink-muted shadow-pop">
              <LoaderCircle className="size-3.5 animate-spin text-accent" /> Updating
            </div>
          ) : null}
        </div>
      </div>

      <Rail label="Design and checks">
        <RailSection title="Design">
          <ReportSettings project={project} onChange={onChange} />
        </RailSection>
        <RailSection
          title="Checks"
          action={
            <Badge tone={issues ? "warn" : "ok"}>{issues ? `${issues} to review` : "Ready"}</Badge>
          }
        >
          <ul className="-mx-2 space-y-0.5">
            {list.map((c) => {
              const body = (
                <>
                  {c.ok ? (
                    <CircleCheck className="mt-px size-4 shrink-0 text-ok" />
                  ) : (
                    <CircleAlert className="mt-px size-4 shrink-0 text-warn" />
                  )}
                  <span className={c.ok ? "text-ink-muted" : "text-ink"}>{c.label}</span>
                </>
              );
              return (
                <li key={c.label}>
                  {c.link && !c.ok ? (
                    <a
                      href={c.link}
                      className="flex gap-2 rounded-control px-2 py-1.5 text-ui transition-colors hover:bg-hover"
                    >
                      {body}
                    </a>
                  ) : (
                    <div className="flex gap-2 px-2 py-1.5 text-ui">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </RailSection>
        <p className="px-4 py-3 text-small text-ink-faint">
          The PDF is made in your browser. Private notes are never included.
        </p>
      </Rail>
    </div>
  );
}
