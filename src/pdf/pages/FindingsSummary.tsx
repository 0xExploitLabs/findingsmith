import { Link, Text } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { formatScore } from "../../domain/cvss";
import { Flow, type MdContext } from "../markdown";
import { FAINT, INK, MONO, MUTED, TYPE } from "../theme";
import { Grid, type Numbered, SectionTitle, SeverityPill } from "./parts";

export function FindingsSummary({
  num,
  items,
  retest,
  ctx,
}: {
  num: string;
  items: Numbered[];
  retest: boolean;
  ctx: MdContext;
}) {
  const scored = items.some((it) => it.rating.cvss);
  const columns: { head: string; width: number; cell: (it: Numbered) => ReactNode }[] = [
    {
      head: "ID",
      width: 0.12,
      cell: (it) => (
        <Link src={`#f-${it.finding.id}`} style={{ textDecoration: "none" }}>
          <Text
            style={{ fontFamily: MONO, fontSize: TYPE.code, color: ctx.accent, fontWeight: 700 }}
          >
            {it.ref}
          </Text>
        </Link>
      ),
    },
    {
      head: "Finding",
      width: 0,
      cell: (it) => (
        <Link src={`#f-${it.finding.id}`} style={{ textDecoration: "none", color: INK }}>
          <Text style={{ fontSize: TYPE.small }}>{it.finding.title || "Untitled finding"}</Text>
        </Link>
      ),
    },
    {
      head: "Severity",
      width: 0.15,
      cell: (it) => <SeverityPill severity={it.rating.severity} small />,
    },
  ];
  if (scored) {
    columns.push({
      head: "CVSS",
      width: 0.09,
      cell: (it) => (
        <Text
          style={{ fontFamily: MONO, fontSize: TYPE.code, color: it.rating.cvss ? INK : FAINT }}
        >
          {it.rating.cvss ? formatScore(it.rating.cvss.score) : "n/a"}
        </Text>
      ),
    });
  }
  if (retest) {
    columns.push({
      head: "Status",
      width: 0.16,
      cell: (it) => <Text style={{ fontSize: TYPE.small, color: MUTED }}>{it.finding.status}</Text>,
    });
  }
  const rest = 1 - columns.reduce((sum, c) => sum + c.width, 0);
  return (
    <Flow>
      <SectionTitle num={num} title="Findings summary" accent={ctx.accent} />
      {items.length === 0 ? (
        <Text style={{ fontSize: 9.6, color: MUTED }}>
          No findings were recorded during this assessment.
        </Text>
      ) : (
        <Grid
          widths={columns.map((c) => c.width || rest)}
          head={columns.map((c) => c.head)}
          rows={items.map((it) => columns.map((c) => c.cell(it)))}
        />
      )}
    </Flow>
  );
}
