import { Text } from "@react-pdf/renderer";
import type { Project } from "../../domain/types";
import { Flow, MarkdownPdf, type MdContext } from "../markdown";
import { MONO, MUTED, TYPE } from "../theme";
import {
  formatDate,
  Grid,
  PropertyRow,
  PropertyTable,
  period,
  SectionTitle,
  SubTitle,
} from "./parts";

/**
 * What the report is and who made it, before the contents: its properties,
 * its version history, and the confidentiality statement and disclaimer when
 * the report has them. Empty properties are left out.
 */
export function DocumentProperties({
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
      <PropertyTable>
        {rows
          .filter(([, value]) => value.trim())
          .map(([label, value]) => (
            <PropertyRow key={label} label={label}>
              {value}
            </PropertyRow>
          ))}
      </PropertyTable>
      {history.length > 0 ? (
        <>
          <SubTitle>Version history</SubTitle>
          <Grid
            widths={[0.14, 0.22, 0.24, 0.4]}
            head={["Version", "Date", "Author", "Description"]}
            rows={history.map((h) => [
              <Text key="v" style={{ fontFamily: MONO, fontSize: TYPE.code }}>
                {h.version}
              </Text>,
              <Text key="d" style={{ fontSize: TYPE.small }}>
                {formatDate(h.date)}
              </Text>,
              <Text key="a" style={{ fontSize: TYPE.small }}>
                {h.author}
              </Text>,
              <Text key="s" style={{ fontSize: TYPE.small, color: MUTED, lineHeight: 1.45 }}>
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
