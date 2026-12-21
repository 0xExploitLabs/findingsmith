import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { findingRef } from "../domain/numbering";
import { compareFindings, rate } from "../domain/severity";
import type { Finding, Project } from "../domain/types";
import { findSection, splitSections } from "../markdown/sections";
import type { MdContext, PdfImage } from "./markdown";
import { Appendix } from "./pages/Appendix";
import { Contents, type ContentsEntry } from "./pages/Contents";
import { Cover } from "./pages/Cover";
import { DocumentProperties } from "./pages/DocumentProperties";
import { FindingDetail } from "./pages/Finding";
import { FindingsSummary } from "./pages/FindingsSummary";
import {
  COLUMN,
  Marked,
  type Numbered,
  PageChrome,
  Prose,
  pageStyle,
  SectionTitle,
} from "./pages/parts";
import { ExecutiveSummary } from "./pages/Summary";
import { isHexColor, MUTED, SANS, textAccent } from "./theme";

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
    render: (n) => <FindingsSummary num={n} items={numbered} retest={retest} ctx={ctx} />,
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

  const toc: ContentsEntry[] = [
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

      <Contents toc={toc} pages={pages} ink={ink} chrome={chrome} />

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

/** Sections of the report's text that print with the document properties, unnumbered. */
const FRONT = /^(confidentiality|disclaimer)/i;
/** Sections that print after the findings. */
const CLOSING = /conclusion|closing|strategic recommendation/i;

/** A report is a retest once any finding has a status other than Open; only then is status printed. */
function isRetest(findings: Pick<Finding, "status">[]): boolean {
  return findings.some((f) => f.status !== "Open");
}
