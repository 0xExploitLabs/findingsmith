import { Document, Image, Link, Page, Text, View } from "@react-pdf/renderer";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { formatScore, RATING_SCALE } from "../domain/cvss";
import { findingRef } from "../domain/numbering";
import { compareFindings, type Rating, rate, SEVERITY_HEX } from "../domain/severity";
import { type Finding, type Project, SEVERITIES, type Severity, STATUSES } from "../domain/types";
import { findSection, splitSections } from "../markdown/sections";
import { hasContent } from "../markdown/text";
import { Flow, keepWithStart, MarkdownPdf, type MdContext, type PdfImage } from "./markdown";
import {
  coverPixels,
  DISPLAY,
  FAINT,
  INK,
  isHexColor,
  MEDIUM_TEXT,
  MONO,
  MUTED,
  onColor,
  PAPER,
  RULE,
  SANS,
  TYPE,
  textAccent,
  tint,
  WASH,
} from "./theme";

/** react-pdf turns `bookmark` on any node into a PDF outline entry; its types only allow it on Page. */
const Marked = View as unknown as ComponentType<
  ComponentProps<typeof View> & { bookmark?: string }
>;

export const PAGE = { width: 595.28, height: 841.89, marginX: 56, top: 70, bottom: 64 };
const COLUMN = PAGE.width - PAGE.marginX * 2;

export interface ReportInput {
  project: Project;
  findings: Finding[];
  images: Map<string, PdfImage>;
  logo: PdfImage | null;
}

/** Page numbers of anchors, collected while laying out the first pass. */
export type PageMap = Record<string, number>;

interface Section {
  id: string;
  title: string;
  render: (num: string) => ReactNode;
}

interface Numbered {
  finding: Finding;
  rating: Rating;
  ref: string;
}

function formatDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function period(p: Project): string {
  if (p.startDate && p.endDate && p.startDate !== p.endDate) {
    return `${formatDate(p.startDate)} to ${formatDate(p.endDate)}`;
  }
  return formatDate(p.startDate || p.endDate);
}

export function ReportDocument({
  input,
  pages,
  collect,
}: {
  input: ReportInput;
  pages: PageMap;
  collect: PageMap;
}) {
  const { project } = input;
  const accent = isHexColor(project.accent) ? project.accent : "#036877";
  // Fills keep the colour picked; text in it is darkened as far as it takes to read.
  const ink = textAccent(accent);
  const ctx: MdContext = { accent: ink, images: input.images, columnWidth: COLUMN };
  const numbered: Numbered[] = [...input.findings].sort(compareFindings).map((finding) => ({
    finding,
    rating: rate(finding),
    ref: findingRef(project.idPrefix, finding.number),
  }));
  const retest = isRetest(input.findings);

  // The project document: the confidentiality statement and disclaimer go to
  // the document properties, its "summary" section leads (with the risk
  // overview), a conclusion or strategic recommendations close after the
  // findings, and the rest keep their order between.
  const docSections = splitSections(project.body);
  const intro = docSections.find((d) => d.title === "");
  const front = docSections.filter((d) => FRONT.test(d.title));
  const closingDocs = docSections.filter((d) => !front.includes(d) && CLOSING.test(d.title));
  const body = docSections.filter((d) => !front.includes(d) && !closingDocs.includes(d));
  const summary = findSection(body, /summary|overview/i);
  const middle = body.filter((d) => d !== intro && d !== summary);
  const slug = (title: string, i: number) =>
    `s-${i}-${title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`;

  const sections: Section[] = [];
  const summarySource = [intro?.markdown, summary?.markdown].filter(Boolean).join("\n\n");
  sections.push({
    id: "summary",
    title: summary?.title || "Executive summary",
    render: (n) => (
      <ExecutiveSummary
        num={n}
        title={summary?.title || "Executive summary"}
        source={summarySource}
        items={numbered}
        retest={retest}
        ctx={ctx}
      />
    ),
  });
  middle.forEach((d, i) => {
    sections.push({
      id: slug(d.title, i),
      title: d.title,
      render: (n) => (
        <Prose num={n} id={slug(d.title, i)} title={d.title} source={d.markdown} ctx={ctx} />
      ),
    });
  });
  sections.push({
    id: "overview",
    title: "Findings summary",
    render: (n) => <Overview num={n} items={numbered} retest={retest} ctx={ctx} />,
  });

  const findingsNum = String(sections.length + 1);
  const closing: Section[] = closingDocs.map((d, i) => ({
    id: `closing-${i}`,
    title: d.title,
    render: (n) => (
      <Prose num={n} id={`closing-${i}`} title={d.title} source={d.markdown} ctx={ctx} />
    ),
  }));

  const chrome = <PageChrome project={project} accent={ink} />;
  const anchor = (id: string) => (
    <View
      render={({ pageNumber }) => {
        collect[id] = pageNumber;
        return null;
      }}
    />
  );

  const toc: { id: string; label: string; num: string; level: 0 | 1 }[] = [
    ...sections.map((s, i) => ({
      id: s.id,
      label: s.title,
      num: String(i + 1),
      level: 0 as const,
    })),
  ];
  if (numbered.length > 0) {
    toc.push({ id: "findings", label: "Detailed findings", num: findingsNum, level: 0 });
    for (const item of numbered) {
      toc.push({
        id: `f-${item.finding.id}`,
        label: item.finding.title || "Untitled finding",
        num: item.ref,
        level: 1,
      });
    }
  }
  const closingStart = numbered.length > 0 ? sections.length + 2 : sections.length + 1;
  closing.forEach((s, i) => {
    toc.push({ id: s.id, label: s.title, num: String(closingStart + i), level: 0 });
  });
  toc.push({ id: "appendix", label: "Appendix A. Severity rating", num: "A", level: 0 });

  return (
    <Document
      title={project.name || "Penetration test report"}
      author={project.preparedBy || project.assessors || undefined}
      subject={
        project.client ? `Penetration test report for ${project.client}` : "Penetration test report"
      }
      creator={project.preparedBy || " "}
      producer={project.preparedBy || " "}
      language="en"
      pageMode="useOutlines"
    >
      <Cover project={project} accent={accent} logo={input.logo} items={numbered} />

      <Page size="A4" style={pageStyle} bookmark="Document properties">
        {chrome}
        <DocumentProperties project={project} front={front} ctx={ctx} />
      </Page>

      <Page size="A4" style={pageStyle} bookmark="Contents">
        {chrome}
        <SectionTitle num="" title="Contents" accent={ink} />
        <View style={{ marginTop: 6 }}>
          {toc.map((entry) => (
            <Link
              key={`${entry.id}`}
              src={`#${entry.id}`}
              style={{ textDecoration: "none", color: INK }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-end",
                  paddingVertical: entry.level === 0 ? 5 : 3,
                  paddingLeft: entry.level === 0 ? 0 : 24,
                  marginTop: entry.level === 0 ? 4 : 0,
                }}
              >
                <Text
                  style={{
                    fontFamily: entry.level === 0 ? SANS : MONO,
                    fontSize: entry.level === 0 ? 10.5 : 7.8,
                    fontWeight: 700,
                    color: entry.level === 0 ? ink : MUTED,
                    width: entry.level === 0 ? 24 : 40,
                  }}
                >
                  {entry.num}
                </Text>
                <Text
                  style={{
                    fontFamily: SANS,
                    fontSize: entry.level === 0 ? 10.5 : 9,
                    fontWeight: entry.level === 0 ? 600 : 400,
                    color: entry.level === 0 ? INK : MUTED,
                    maxWidth: COLUMN - 110,
                  }}
                >
                  {entry.label}
                </Text>
                <View
                  style={{
                    flex: 1,
                    borderBottomWidth: 0.6,
                    borderBottomColor: RULE,
                    borderBottomStyle: "dotted",
                    marginHorizontal: 6,
                    marginBottom: 3,
                  }}
                />
                <Text
                  style={{ fontFamily: SANS, fontSize: entry.level === 0 ? 10 : 8.6, color: MUTED }}
                >
                  {pages[entry.id] ?? " "}
                </Text>
              </View>
            </Link>
          ))}
        </View>
      </Page>

      {/* The summary gets its own page; the sections after it flow on, as in a printed report. */}
      {sections.slice(0, 1).map((s) => (
        <Page key={s.id} size="A4" style={pageStyle} bookmark={s.title}>
          {chrome}
          <View id={s.id}>{anchor(s.id)}</View>
          {s.render("1")}
        </Page>
      ))}
      <Page size="A4" style={pageStyle}>
        {chrome}
        {sections.slice(1).map((s, i) => (
          <Marked key={s.id} id={s.id} bookmark={s.title} style={{ marginTop: i === 0 ? 0 : 30 }}>
            {anchor(s.id)}
            {s.render(String(i + 2))}
          </Marked>
        ))}
      </Page>

      {numbered.length > 0 ? (
        <Page size="A4" style={pageStyle} bookmark="Detailed findings">
          {chrome}
          <View id="findings">{anchor("findings")}</View>
          <SectionTitle num={findingsNum} title="Detailed findings" accent={ink} />
          <Text
            style={{
              fontFamily: SANS,
              fontSize: 9.6,
              lineHeight: 1.55,
              color: MUTED,
              marginBottom: 14,
            }}
          >
            Findings are ordered by severity. Each one gives the evidence for the issue, its impact
            and the recommended fix.
          </Text>
          {numbered.map((item, i) => (
            <FindingDetail
              key={item.finding.id}
              item={item}
              ctx={ctx}
              retest={retest}
              breakBefore={i > 0}
              anchor={anchor}
            />
          ))}
        </Page>
      ) : null}

      <Page size="A4" style={pageStyle}>
        {chrome}
        {closing.map((s, i) => (
          <Marked key={s.id} id={s.id} bookmark={s.title} style={{ marginBottom: 30 }}>
            {anchor(s.id)}
            {s.render(String(closingStart + i))}
          </Marked>
        ))}
        <Marked id="appendix" bookmark="Appendix A. Severity rating">
          {anchor("appendix")}
          <Appendix accent={ink} />
        </Marked>
      </Page>
    </Document>
  );
}

const pageStyle = {
  paddingTop: PAGE.top,
  paddingBottom: PAGE.bottom,
  paddingHorizontal: PAGE.marginX,
  fontFamily: SANS,
  fontSize: 9.6,
  color: INK,
  backgroundColor: PAPER,
};

function PageChrome({ project, accent }: { project: Project; accent: string }) {
  return (
    <>
      <View
        fixed
        style={{
          position: "absolute",
          top: 30,
          left: PAGE.marginX,
          right: PAGE.marginX,
          flexDirection: "row",
          justifyContent: "space-between",
          paddingBottom: 7,
          borderBottomWidth: 0.6,
          borderBottomColor: RULE,
        }}
      >
        <Text style={{ fontSize: 7.4, color: MUTED, maxWidth: COLUMN - 120 }}>
          {[project.client, project.name].filter(Boolean).join("  /  ") ||
            "Penetration test report"}
        </Text>
        <Text
          style={{
            fontSize: 7,
            color: accent,
            fontWeight: 700,
            letterSpacing: 1.2,
            textTransform: "uppercase",
          }}
        >
          {project.classification}
        </Text>
      </View>
      <View
        fixed
        style={{
          position: "absolute",
          bottom: 28,
          left: PAGE.marginX,
          right: PAGE.marginX,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ fontSize: 7.4, color: MUTED }}>{project.preparedBy}</Text>
        <Text
          style={{ fontSize: 7.4, color: MUTED }}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
        />
      </View>
    </>
  );
}

/** The side of one pixel of the cover's broken edge: 34 of them span the page. */
const COVER_PIXEL = PAGE.width / 34;
const COVER_ROWS = coverPixels(34, 4);

/**
 * The cover: who made the report and how it is classified on white, then a
 * block of the report's colour carrying its title, whose lower edge breaks up
 * into pixels, then what was found and the report's particulars.
 */
function Cover({
  project,
  accent,
  logo,
  items,
}: {
  project: Project;
  accent: string;
  logo: PdfImage | null;
  items: Numbered[];
}) {
  const meta: [string, string][] = [
    ["Prepared for", project.client],
    ["Prepared by", project.preparedBy],
    ["Assessors", project.assessors],
    ["Assessment period", period(project)],
    ["Report date", formatDate(project.reportDate)],
    ["Version", project.version.trim()],
  ].filter((row): row is [string, string] => !!row[1]);
  const logoHeight = logo ? Math.min(44, (180 / logo.width) * logo.height) : 0;
  const on = onColor(accent);
  const ink = textAccent(accent);
  const counts = SEVERITIES.map((s) => ({
    severity: s,
    count: items.filter((it) => it.rating.severity === s).length,
  })).filter((c) => c.count > 0);
  const label = {
    fontSize: TYPE.label,
    color: FAINT,
    letterSpacing: 1.1,
    textTransform: "uppercase" as const,
    fontWeight: 700,
  };
  return (
    <Page
      size="A4"
      style={{ backgroundColor: PAPER, fontFamily: SANS, color: INK }}
      bookmark="Cover"
    >
      <View
        style={{
          height: 112,
          paddingHorizontal: PAGE.marginX,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        {logo ? (
          <Image
            src={logo.src}
            style={{ height: logoHeight, width: (logoHeight / logo.height) * logo.width }}
          />
        ) : (
          <Text
            style={{
              fontSize: 9.5,
              fontWeight: 700,
              letterSpacing: 1.6,
              textTransform: "uppercase",
              color: INK,
            }}
          >
            {project.preparedBy}
          </Text>
        )}
        <View
          style={{
            borderWidth: 1,
            borderColor: ink,
            borderRadius: 3,
            paddingVertical: 4,
            paddingHorizontal: 9,
          }}
        >
          <Text
            style={{
              fontSize: TYPE.caption,
              fontWeight: 700,
              color: ink,
              letterSpacing: 1.4,
              textTransform: "uppercase",
            }}
          >
            {project.classification}
          </Text>
        </View>
      </View>

      <View
        style={{
          backgroundColor: accent,
          minHeight: 372,
          paddingHorizontal: PAGE.marginX,
          paddingTop: 60,
          paddingBottom: 44,
          justifyContent: "flex-end",
        }}
      >
        <Text
          style={{
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: 2.2,
            color: on,
            opacity: 0.78,
            textTransform: "uppercase",
          }}
        >
          Penetration test report
        </Text>
        <Text
          style={{
            fontFamily: DISPLAY,
            fontSize: TYPE.cover,
            lineHeight: 1.1,
            marginTop: 14,
            color: on,
          }}
        >
          {project.name || "Untitled assessment"}
        </Text>
        {project.client ? (
          <Text style={{ fontSize: 14, color: on, opacity: 0.86, marginTop: 14 }}>
            {project.client}
          </Text>
        ) : null}
      </View>
      {/* The block's edge, broken into pixels that thin out down the page. */}
      <View style={{ height: COVER_PIXEL * COVER_ROWS.length }}>
        {COVER_ROWS.map((row, r) =>
          row.map((inked, c) =>
            inked ? (
              <View
                key={`${r}-${c}`}
                style={{
                  position: "absolute",
                  // Overlapped by a hair, so no seam shows between neighbours.
                  top: r * COVER_PIXEL - 0.3,
                  left: c * COVER_PIXEL - 0.15,
                  width: COVER_PIXEL + 0.3,
                  height: COVER_PIXEL + 0.3,
                  backgroundColor: tint(accent, [0, 0.3, 0.55, 0.72][r] ?? 0.8),
                }}
              />
            ) : null,
          ),
        )}
      </View>

      <View
        style={{
          flex: 1,
          paddingHorizontal: PAGE.marginX,
          paddingBottom: 46,
          justifyContent: "flex-end",
        }}
      >
        {counts.length > 0 ? (
          <View style={{ marginBottom: 20 }}>
            <Text style={label}>
              {items.length} finding{items.length === 1 ? "" : "s"}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 7 }}>
              {counts.map(({ severity, count }) => (
                <View
                  key={severity}
                  style={{ flexDirection: "row", alignItems: "center", marginRight: 18 }}
                >
                  <View
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 1.2,
                      backgroundColor: SEVERITY_HEX[severity],
                      marginRight: 6,
                    }}
                  />
                  <Text style={{ fontSize: 10.5, fontWeight: 700, color: INK }}>{count}</Text>
                  <Text style={{ fontSize: 10.5, color: MUTED, marginLeft: 4 }}>{severity}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            borderTopWidth: 0.75,
            borderTopColor: RULE,
          }}
        >
          {meta.map(([name, value]) => (
            <View
              key={name}
              style={{
                width: "50%",
                paddingTop: 10,
                paddingBottom: 10,
                paddingRight: 12,
                borderBottomWidth: 0.75,
                borderBottomColor: RULE,
              }}
            >
              <Text style={label}>{name}</Text>
              <Text style={{ fontSize: 10, marginTop: 3, color: INK }}>{value}</Text>
            </View>
          ))}
        </View>
        <Text style={{ fontSize: 7, color: FAINT, lineHeight: 1.5, marginTop: 14 }}>
          {project.classification === "Public"
            ? "This report may be shared publicly."
            : `This document is ${project.classification.toLowerCase()}. It contains security-sensitive information about ${project.client || "the assessed organisation"} and must be shared only with authorised recipients.`}
        </Text>
      </View>
    </Page>
  );
}

function SectionTitle({ num, title, accent }: { num: string; title: string; accent: string }) {
  return (
    <View style={{ marginBottom: 16 }} minPresenceAhead={80}>
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        {num ? (
          <Text
            style={{ fontFamily: DISPLAY, fontSize: TYPE.section, color: accent, marginRight: 10 }}
          >
            {num}
          </Text>
        ) : null}
        <Text style={{ fontFamily: DISPLAY, fontSize: TYPE.section, color: INK }}>{title}</Text>
      </View>
      <View style={{ width: 36, height: 2, backgroundColor: accent, marginTop: 9 }} />
    </View>
  );
}

function SubTitle({ children }: { children: ReactNode }) {
  return (
    <Text
      minPresenceAhead={60}
      style={{
        fontSize: TYPE.subsection,
        fontWeight: 700,
        marginTop: 20,
        marginBottom: 8,
        color: INK,
      }}
    >
      {children}
    </Text>
  );
}

export function SeverityPill({ severity, small }: { severity: Severity; small?: boolean }) {
  const color = SEVERITY_HEX[severity];
  return (
    <View
      style={{
        backgroundColor: tint(color, 0.86),
        borderRadius: 2.5,
        paddingVertical: small ? 2 : 3,
        paddingHorizontal: small ? 5 : 7,
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
      }}
    >
      <View
        style={{
          width: small ? 4.5 : 5.5,
          height: small ? 4.5 : 5.5,
          borderRadius: 1,
          backgroundColor: color,
          marginRight: small ? 3.5 : 4.5,
        }}
      />
      <Text
        style={{
          fontSize: small ? 7 : 7.8,
          fontWeight: 700,
          color: severity === "Medium" ? MEDIUM_TEXT : color,
          letterSpacing: 0.4,
          textTransform: "uppercase",
        }}
      >
        {severity}
      </Text>
    </View>
  );
}

function ExecutiveSummary({
  num,
  title,
  source,
  items,
  retest,
  ctx,
}: {
  num: string;
  title: string;
  source: string;
  items: Numbered[];
  retest: boolean;
  ctx: MdContext;
}) {
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0])) as Record<Severity, number>;
  const statuses = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<
    (typeof STATUSES)[number],
    number
  >;
  for (const it of items) {
    counts[it.rating.severity]++;
    statuses[it.finding.status]++;
  }
  const total = items.length;
  return (
    <Flow>
      <SectionTitle num={num} title={title} accent={ctx.accent} />
      {hasContent(source) ? <MarkdownPdf source={source} ctx={ctx} /> : null}

      <SubTitle>Risk overview</SubTitle>
      <View wrap={false}>
        <View style={{ flexDirection: "row", marginHorizontal: -3 }}>
          {SEVERITIES.map((s) => (
            <View
              key={s}
              style={{
                flex: 1,
                marginHorizontal: 3,
                borderTopWidth: 3,
                borderTopColor: SEVERITY_HEX[s],
                backgroundColor: WASH,
                paddingVertical: 10,
                paddingHorizontal: 10,
              }}
            >
              <Text
                style={{ fontFamily: DISPLAY, fontSize: 22, color: counts[s] > 0 ? INK : FAINT }}
              >
                {counts[s]}
              </Text>
              <Text
                style={{
                  fontSize: 7.4,
                  color: MUTED,
                  fontWeight: 700,
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                  marginTop: 2,
                }}
              >
                {s}
              </Text>
            </View>
          ))}
        </View>
        {total > 0 ? (
          <View style={{ flexDirection: "row", height: 8, marginTop: 12, borderRadius: 2 }}>
            {SEVERITIES.filter((s) => counts[s] > 0).map((s) => (
              <View
                key={s}
                style={{ flex: counts[s], backgroundColor: SEVERITY_HEX[s], marginRight: 1.5 }}
              />
            ))}
          </View>
        ) : null}
        <Text style={{ fontSize: 8.6, color: MUTED, marginTop: 10 }}>
          {total === 0
            ? "No findings were recorded during this assessment."
            : `${total} finding${total === 1 ? "" : "s"} in total.${
                retest
                  ? ` ${STATUSES.filter((s) => statuses[s] > 0)
                      .map((s) => `${statuses[s]} ${s.toLowerCase()}`)
                      .join(", ")}.`
                  : ""
              }`}
        </Text>
      </View>
    </Flow>
  );
}

function Prose({
  num,
  title,
  source,
  ctx,
}: {
  num: string;
  id: string;
  title: string;
  source: string;
  ctx: MdContext;
}) {
  return (
    <Flow>
      <SectionTitle num={num} title={title} accent={ctx.accent} />
      <MarkdownPdf source={source} ctx={ctx} />
    </Flow>
  );
}

function Overview({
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
          <Text style={{ fontFamily: MONO, fontSize: 7.8, color: ctx.accent, fontWeight: 700 }}>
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
          <Text style={{ fontSize: 8.8 }}>{it.finding.title || "Untitled finding"}</Text>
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
        <Text style={{ fontFamily: MONO, fontSize: 8, color: it.rating.cvss ? INK : FAINT }}>
          {it.rating.cvss ? formatScore(it.rating.cvss.score) : "n/a"}
        </Text>
      ),
    });
  }
  if (retest) {
    columns.push({
      head: "Status",
      width: 0.16,
      cell: (it) => <Text style={{ fontSize: 8.4, color: MUTED }}>{it.finding.status}</Text>,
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

/**
 * What the report is and who made it, before the contents: its properties,
 * its version history, and the confidentiality statement and disclaimer when
 * the report has them. Empty properties are left out.
 */
function DocumentProperties({
  project,
  front,
  ctx,
}: {
  project: Project;
  front: { title: string; markdown: string }[];
  ctx: MdContext;
}) {
  const rows: [string, string][] = [
    ["Client", project.client],
    ["Title", project.name],
    ["Version", project.version],
    ["Classification", project.classification],
    ["Report date", formatDate(project.reportDate)],
    ["Testing period", period(project)],
    ["Approach", project.approach],
    ["Prepared by", project.preparedBy],
    ["Assessors", project.assessors],
    ["Reviewed by", project.reviewedBy],
  ];
  const history = project.history.filter((h) =>
    [h.version, h.date, h.author, h.description].some((v) => v.trim()),
  );
  return (
    <Flow>
      <SectionTitle num="" title="Document properties" accent={ctx.accent} />
      <View style={{ borderTopWidth: 1.2, borderTopColor: INK }}>
        {rows
          .filter(([, value]) => value.trim())
          .map(([label, value]) => (
            <View
              key={label}
              wrap={false}
              style={{
                flexDirection: "row",
                paddingVertical: 6.5,
                borderBottomWidth: 0.75,
                borderBottomColor: RULE,
              }}
            >
              <Text
                style={{
                  width: "32%",
                  paddingLeft: 6,
                  fontSize: TYPE.label,
                  color: FAINT,
                  fontWeight: 700,
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                  paddingTop: 1.5,
                }}
              >
                {label}
              </Text>
              <Text style={{ flex: 1, fontSize: 9.2, color: INK }}>{value}</Text>
            </View>
          ))}
      </View>
      {history.length > 0 ? (
        <>
          <SubTitle>Version history</SubTitle>
          <Grid
            widths={[0.14, 0.22, 0.24, 0.4]}
            head={["Version", "Date", "Author", "Description"]}
            rows={history.map((h) => [
              <Text key="v" style={{ fontFamily: MONO, fontSize: 8 }}>
                {h.version}
              </Text>,
              <Text key="d" style={{ fontSize: 8.6 }}>
                {formatDate(h.date)}
              </Text>,
              <Text key="a" style={{ fontSize: 8.6 }}>
                {h.author}
              </Text>,
              <Text key="s" style={{ fontSize: 8.6, color: MUTED, lineHeight: 1.45 }}>
                {h.description}
              </Text>,
            ])}
          />
        </>
      ) : null}
      {front.map((d) => (
        <Flow key={d.title}>
          <SubTitle>{d.title}</SubTitle>
          <MarkdownPdf source={d.markdown} ctx={ctx} />
        </Flow>
      ))}
    </Flow>
  );
}

function Grid({ widths, head, rows }: { widths: number[]; head: string[]; rows: ReactNode[][] }) {
  return (
    <View style={{ borderTopWidth: 1.2, borderTopColor: INK }}>
      <View
        style={{
          flexDirection: "row",
          backgroundColor: WASH,
          borderBottomWidth: 0.75,
          borderBottomColor: RULE,
        }}
      >
        {head.map((h, i) => (
          <View
            key={h}
            style={{
              width: `${(widths[i] ?? 0) * 100}%`,
              paddingVertical: 6,
              paddingRight: 8,
              paddingLeft: i === 0 ? 6 : 0,
            }}
          >
            <Text
              style={{
                fontSize: 6.8,
                color: MUTED,
                fontWeight: 700,
                letterSpacing: 0.9,
                textTransform: "uppercase",
              }}
            >
              {h}
            </Text>
          </View>
        ))}
      </View>
      {rows.map((row, r) => (
        <View
          key={r}
          wrap={false}
          style={{
            flexDirection: "row",
            borderBottomWidth: 0.75,
            borderBottomColor: RULE,
            alignItems: "center",
          }}
        >
          {row.map((cell, c) => (
            <View
              key={c}
              style={{
                width: `${(widths[c] ?? 0) * 100}%`,
                paddingVertical: 6.5,
                paddingRight: 8,
                paddingLeft: c === 0 ? 6 : 0,
              }}
            >
              {cell}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        paddingVertical: 5,
        borderBottomWidth: 0.6,
        borderBottomColor: RULE,
      }}
      wrap={false}
    >
      <Text
        style={{
          width: 92,
          fontSize: TYPE.label,
          color: FAINT,
          fontWeight: 700,
          letterSpacing: 0.8,
          textTransform: "uppercase",
          paddingTop: 1.5,
        }}
      >
        {label}
      </Text>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

function FindingDetail({
  item,
  ctx,
  retest,
  breakBefore,
  anchor,
}: {
  item: Numbered;
  ctx: MdContext;
  retest: boolean;
  breakBefore: boolean;
  anchor: (id: string) => ReactNode;
}) {
  const { finding: f, rating, ref } = item;
  const sevColor = SEVERITY_HEX[rating.severity];
  const assets = f.assets.map((a) => a.trim()).filter(Boolean);
  const sections = splitSections(f.body);
  const mono = { fontFamily: MONO, fontSize: 8, color: INK };
  return (
    <View break={breakBefore} id={`f-${f.id}`}>
      {anchor(`f-${f.id}`)}
      <View wrap={false}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
          <Text
            style={{
              fontFamily: MONO,
              fontSize: 8.6,
              fontWeight: 700,
              color: ctx.accent,
              marginRight: 8,
            }}
          >
            {ref}
          </Text>
          <SeverityPill severity={rating.severity} />
        </View>
        <Text style={{ fontFamily: DISPLAY, fontSize: TYPE.finding, lineHeight: 1.22, color: INK }}>
          {f.title || "Untitled finding"}
        </Text>

        <View
          style={{
            flexDirection: "row",
            marginTop: 14,
            borderWidth: 0.75,
            borderColor: RULE,
            borderRadius: 3,
          }}
        >
          <View
            style={{
              width: 96,
              padding: 10,
              backgroundColor: tint(sevColor, 0.9),
              borderRightWidth: 0.75,
              borderRightColor: RULE,
            }}
          >
            <Text
              style={{
                fontSize: 6.8,
                color: MUTED,
                fontWeight: 700,
                letterSpacing: 0.9,
                textTransform: "uppercase",
              }}
            >
              {rating.cvss ? rating.cvss.nomenclature : "Severity"}
            </Text>
            {/* A score is a figure; a severity word is set a step down, so "Critical" fits. */}
            <Text
              style={{
                fontFamily: DISPLAY,
                fontSize: rating.cvss ? 22 : TYPE.subsection,
                lineHeight: rating.cvss ? 1.2 : 1.6,
                color: sevColor,
                marginTop: 3,
              }}
            >
              {rating.cvss ? formatScore(rating.cvss.score) : rating.severity}
            </Text>
          </View>
          <View style={{ flex: 1, padding: 10, justifyContent: "center" }}>
            {rating.cvss?.vector ? (
              <>
                <Text
                  style={{
                    fontSize: 6.8,
                    color: MUTED,
                    fontWeight: 700,
                    letterSpacing: 0.9,
                    textTransform: "uppercase",
                  }}
                >
                  Vector
                </Text>
                <Text style={{ ...mono, fontSize: 7.6, marginTop: 3 }}>{rating.cvss.vector}</Text>
              </>
            ) : (
              <Text style={{ fontSize: 8.4, color: MUTED }}>
                {rating.cvss
                  ? "CVSS base score as reported by the assessor."
                  : "Rated by the assessor without a CVSS score."}
              </Text>
            )}
            {retest ? (
              <Text style={{ fontSize: 8, color: MUTED, marginTop: 6 }}>
                Status: <Text style={{ color: INK, fontWeight: 600 }}>{f.status}</Text>
              </Text>
            ) : null}
          </View>
        </View>
        {rating.source === "override" && rating.cvssSeverity ? (
          <View
            style={{
              marginTop: 8,
              padding: 9,
              backgroundColor: WASH,
              borderLeftWidth: 2.5,
              borderLeftColor: sevColor,
            }}
          >
            <Text style={{ fontSize: 8.4, color: INK, lineHeight: 1.5 }}>
              <Text style={{ fontWeight: 700 }}>Severity adjusted </Text>
              from {rating.cvssSeverity} (CVSS {formatScore(rating.cvss?.score ?? 0)}) to{" "}
              {rating.severity}.{f.override?.reason ? ` ${f.override.reason}` : ""}
            </Text>
          </View>
        ) : null}
      </View>

      {assets.length > 0 || f.cwe || f.cve ? (
        <View style={{ marginTop: 14 }}>
          {assets.length > 0 ? (
            <MetaRow label="Affected assets">
              {assets.map((a) => (
                <Text key={a} style={mono}>
                  {a}
                </Text>
              ))}
            </MetaRow>
          ) : null}
          {f.cwe ? (
            <MetaRow label="Weakness">
              <Link
                src={cweUrl(f.cwe)}
                style={{ ...mono, color: ctx.accent, textDecoration: "none" }}
              >
                {f.cwe}
              </Link>
            </MetaRow>
          ) : null}
          {f.cve ? (
            <MetaRow label="CVE">
              <Text style={mono}>{f.cve}</Text>
            </MetaRow>
          ) : null}
        </View>
      ) : null}

      {sections.map(({ title, markdown: md }, i) => (
        <Flow key={`${i}-${title}`} style={{ marginTop: 20 }}>
          {title ? (
            <Text
              minPresenceAhead={keepWithStart(md, ctx, 50)}
              style={{
                fontSize: TYPE.subsection,
                fontWeight: 700,
                lineHeight: 1.3,
                color: INK,
                marginBottom: 6,
              }}
            >
              {title}
            </Text>
          ) : null}
          <MarkdownPdf source={md} ctx={ctx} />
        </Flow>
      ))}
    </View>
  );
}

function cweUrl(cwe: string): string {
  const id = /(\d+)/.exec(cwe)?.[1];
  return id ? `https://cwe.mitre.org/data/definitions/${id}.html` : "https://cwe.mitre.org/";
}

/** Sections of the report's text that print with the document properties, unnumbered. */
const FRONT = /^(confidentiality|disclaimer)/i;
/** Sections that print after the findings. */
const CLOSING = /conclusion|closing|strategic recommendation/i;

/** A report is a retest once any finding has a status other than Open; only then is status printed. */
function isRetest(findings: Pick<Finding, "status">[]): boolean {
  return findings.some((f) => f.status !== "Open");
}

const GUIDANCE: Record<Severity, string> = {
  Critical: "Easily exploited with severe impact. Fix immediately.",
  High: "Likely to be exploited with significant impact. Fix as a priority.",
  Medium: "Exploitable under some conditions or with moderate impact. Plan a fix.",
  Low: "Limited impact or hard to exploit. Fix as part of normal maintenance.",
  Info: "No direct security impact. Recorded as good-practice advice.",
};

function Appendix({ accent }: { accent: string }) {
  return (
    <Flow>
      <SectionTitle num="A" title="Severity rating" accent={accent} />
      <Text style={{ fontSize: 9.6, lineHeight: 1.55, color: INK }}>
        Each finding’s severity is the qualitative rating of its CVSS base score, using the scale
        defined in the CVSS v3.1 and v4.0 specifications published by FIRST. Where the assessor
        rated a finding differently from its score, for example because of compensating controls or
        business context, the finding says so and gives the reason. Findings without a CVSS vector
        are rated by the assessor.
      </Text>
      <View style={{ marginTop: 16 }}>
        <Grid
          widths={[0.2, 0.2, 0.6]}
          head={["Severity", "CVSS score", "Guidance"]}
          rows={RATING_SCALE.map((r) => [
            <SeverityPill key="s" severity={r.severity} />,
            <Text key="r" style={{ fontFamily: MONO, fontSize: 8.6 }}>
              {r.range}
            </Text>,
            <Text key="e" style={{ fontSize: 8.4, color: MUTED, lineHeight: 1.45 }}>
              {GUIDANCE[r.severity]}
            </Text>,
          ])}
        />
      </View>
      <Text style={{ fontSize: 8.4, lineHeight: 1.55, color: MUTED, marginTop: 14 }}>
        CVSS (Common Vulnerability Scoring System) is maintained by FIRST: first.org/cvss.
      </Text>
    </Flow>
  );
}
