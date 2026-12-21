import { Text, View } from "@react-pdf/renderer";
import type { Project } from "../../domain/types";
import { Flow, MarkdownPdf, type MdContext } from "../markdown";
import { FAINT, INK, MONO, MUTED, RULE, TYPE } from "../theme";
import { formatDate, Grid, period, SectionTitle, SubTitle } from "./parts";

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
