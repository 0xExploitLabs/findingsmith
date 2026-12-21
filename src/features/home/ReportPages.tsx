import type { ReactNode } from "react";
import { formatScore } from "../../domain/cvss";
import { SEVERITY_HEX } from "../../domain/severity";
import { SEVERITIES, type Severity } from "../../domain/types";
import { cx } from "../../ui/primitives";
import { Chrome, type Fit, Pill, type ReportParties, Sheet } from "./ReportSheet";

/* The pages that sit between the cover and the findings, drawn as
   src/pdf/Report.tsx draws them. */

const HEAD = "text-[6.8px] font-bold uppercase leading-[1.2] tracking-[0.9px] text-ink-muted";

/** A section's heading: its number in the report's colour, the title, a short bar. */
function SectionTitle({ num, title }: { num?: string; title: string }) {
  return (
    <div className="mb-[16px]">
      <div className="flex items-baseline font-report text-[20px] font-extrabold leading-[1.2]">
        {num ? <span className="mr-[10px] text-accent">{num}</span> : null}
        <span className="text-ink">{title}</span>
      </div>
      <div className="mt-[9px] h-[2px] w-[36px] bg-accent" />
    </div>
  );
}

function SubTitle({ children }: { children: ReactNode }) {
  return (
    <h4 className="mt-[20px] mb-[8px] text-[13.8px] font-bold leading-[1.3] text-ink">
      {children}
    </h4>
  );
}

/** The PDF's table: a heavy rule on top, a washed header, hairlines between rows. */
function Grid({ widths, head, rows }: { widths: number[]; head: string[]; rows: ReactNode[][] }) {
  const cell = (i: number) => cx("py-[6.5px] pr-[8px]", i === 0 && "pl-[6px]");
  return (
    <div className="border-t-[1.2px] border-ink">
      <div className="flex border-b-[0.75px] border-line bg-sheet-wash">
        {head.map((h, i) => (
          <div
            key={h}
            className={cx("py-[6px] pr-[8px]", i === 0 && "pl-[6px]")}
            style={{ width: `${(widths[i] ?? 0) * 100}%` }}
          >
            <span className={HEAD}>{h}</span>
          </div>
        ))}
      </div>
      {rows.map((row, r) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: rows are a fixed picture, never reordered
          key={r}
          className="flex items-center border-b-[0.75px] border-line"
        >
          {row.map((content, c) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: columns are fixed
              key={c}
              className={cell(c)}
              style={{ width: `${(widths[c] ?? 0) * 100}%` }}
            >
              {content}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** One line of the version history. */
export interface VersionEntry {
  version: string;
  date: string;
  author: string;
  description: string;
}

/** The properties page: who the report is for and by, then its version history. */
export function ReportProperties({
  parties,
  rows,
  history,
  folio = "2 / 12",
  page,
  size = "fit",
  className,
}: {
  parties: ReportParties;
  /** Label and value, in the order the PDF prints them; an empty value is left out. */
  rows: [string, string][];
  history: VersionEntry[];
  folio?: string;
  /** Names the page for styling, as `data-page`. */
  page?: string;
  size?: Fit;
  className?: string;
}) {
  return (
    <Sheet size={size} name={page} className={className} sheetClassName="pb-[64px] pt-[70px]">
      {(sheet) => (
        <div style={{ paddingInline: sheet.margin }}>
          <Chrome page={sheet} parties={parties} folio={folio} />
          <SectionTitle title="Document properties" />
          <div className="border-t-[1.2px] border-ink">
            {rows
              .filter(([, value]) => value.trim())
              .map(([label, value]) => (
                <div key={label} className="flex border-b-[0.75px] border-line py-[6.5px]">
                  <span className="w-[32%] shrink-0 pt-[1.5px] pl-[6px] text-[7px] font-bold uppercase leading-[1.2] tracking-[0.8px] text-ink-muted">
                    {label}
                  </span>
                  <span className="min-w-0 flex-1 text-[9.2px] leading-[1.4] text-ink">
                    {value}
                  </span>
                </div>
              ))}
          </div>
          {history.length > 0 ? (
            <>
              <SubTitle>Version history</SubTitle>
              <Grid
                widths={[0.14, 0.22, 0.24, 0.4]}
                head={["Version", "Date", "Author", "Description"]}
                rows={history.map((h) => [
                  <span key="v" className="font-mono text-[8px]">
                    {h.version}
                  </span>,
                  <span key="d" className="text-[8.6px]">
                    {h.date}
                  </span>,
                  <span key="a" className="text-[8.6px]">
                    {h.author}
                  </span>,
                  <span key="s" className="text-[8.6px] leading-[1.45] text-ink-muted">
                    {h.description}
                  </span>,
                ])}
              />
            </>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}

/** The executive summary: the assessor's text, then the risk overview. */
export function ReportSummary({
  parties,
  paragraphs,
  counts,
  folio = "4 / 12",
  page,
  size = "fit",
  className,
}: {
  parties: ReportParties;
  paragraphs: string[];
  counts: Partial<Record<Severity, number>>;
  folio?: string;
  /** Names the page for styling, as `data-page`. */
  page?: string;
  size?: Fit;
  className?: string;
}) {
  const total = SEVERITIES.reduce((sum, s) => sum + (counts[s] ?? 0), 0);
  return (
    <Sheet size={size} name={page} className={className} sheetClassName="pb-[64px] pt-[70px]">
      {(sheet) => (
        <div style={{ paddingInline: sheet.margin }}>
          <Chrome page={sheet} parties={parties} folio={folio} />
          <SectionTitle num="1" title="Executive summary" />
          <div className="space-y-[7px] text-[9.6px] leading-[1.55] text-ink">
            {paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
          <SubTitle>Risk overview</SubTitle>
          <div className="-mx-[3px] flex">
            {SEVERITIES.map((severity) => {
              const count = counts[severity] ?? 0;
              return (
                <div
                  key={severity}
                  className="mx-[3px] min-w-0 flex-1 border-t-[3px] bg-sheet-wash px-[10px] py-[10px]"
                  style={{ borderTopColor: SEVERITY_HEX[severity] }}
                >
                  <div
                    className={cx(
                      "font-report text-[22px] font-extrabold leading-[1.2] tabular-nums",
                      count > 0 ? "text-ink" : "text-ink-faint",
                    )}
                  >
                    {count}
                  </div>
                  <div className="mt-[2px] text-[7.4px] font-bold uppercase leading-[1.2] tracking-[0.8px] text-ink-muted">
                    {severity}
                  </div>
                </div>
              );
            })}
          </div>
          {total > 0 ? (
            <div className="mt-[12px] flex h-[8px] overflow-hidden rounded-[2px]">
              {SEVERITIES.filter((s) => (counts[s] ?? 0) > 0).map((s) => (
                <span
                  key={s}
                  className="mr-[1.5px] last:mr-0"
                  style={{ flex: counts[s], backgroundColor: SEVERITY_HEX[s] }}
                />
              ))}
            </div>
          ) : null}
          <p className="mt-[10px] text-[8.6px] leading-[1.4] text-ink-muted">
            {total} finding{total === 1 ? "" : "s"} in total.
          </p>
        </div>
      )}
    </Sheet>
  );
}

/** One row of the findings summary. */
export interface SummaryFinding {
  ref: string;
  title: string;
  severity: Severity;
  /** The CVSS base score. */
  score: number;
}

/** The findings summary: every finding with its severity and score. */
export function ReportFindingsTable({
  parties,
  findings,
  folio = "5 / 12",
  page,
  size = "fit",
  className,
}: {
  parties: ReportParties;
  findings: SummaryFinding[];
  folio?: string;
  /** Names the page for styling, as `data-page`. */
  page?: string;
  size?: Fit;
  className?: string;
}) {
  return (
    <Sheet size={size} name={page} className={className} sheetClassName="pb-[64px] pt-[70px]">
      {(sheet) => (
        <div style={{ paddingInline: sheet.margin }}>
          <Chrome page={sheet} parties={parties} folio={folio} />
          <SectionTitle num="3" title="Findings summary" />
          <Grid
            widths={[0.12, 0.64, 0.15, 0.09]}
            head={["ID", "Title", "Severity", "CVSS"]}
            rows={findings.map((f) => [
              <span key="id" className="font-mono text-[7.8px] font-bold text-accent">
                {f.ref}
              </span>,
              <span key="t" className="text-[8.8px] leading-[1.35] text-ink">
                {f.title}
              </span>,
              <Pill key="s" severity={f.severity} small />,
              <span key="c" className="font-mono text-[8px] text-ink">
                {formatScore(f.score)}
              </span>,
            ])}
          />
        </div>
      )}
    </Sheet>
  );
}
