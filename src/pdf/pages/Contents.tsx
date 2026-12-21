import { Link, Page, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import type { Severity } from "../../domain/types";
import { INK, MONO, MUTED, RULE, SANS, TYPE } from "../theme";
import { COLUMN, pageStyle, SectionTitle, SeverityPill } from "./parts";

/** A line of the contents: a numbered section, or a finding under "Detailed findings". */
export interface ContentsEntry {
  id: string;
  label: string;
  num: string;
  level: 0 | 1;
  /** A finding's severity, printed beside it. */
  severity?: Severity;
}

/** The contents, each line linked to its section, with the page numbers of the first pass. */
export function Contents({
  toc,
  pages,
  ink,
  chrome,
}: {
  toc: ContentsEntry[];
  pages: Record<string, number>;
  ink: string;
  chrome: ReactNode;
}) {
  return (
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
              wrap={false}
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
              {entry.severity ? (
                <View style={{ width: 62, marginBottom: -0.5 }}>
                  <SeverityPill severity={entry.severity} small />
                </View>
              ) : null}
              <Text
                style={{
                  width: 24,
                  textAlign: "right",
                  fontFamily: SANS,
                  fontSize: entry.level === 0 ? 10 : TYPE.small,
                  color: MUTED,
                }}
              >
                {pages[entry.id] ?? " "}
              </Text>
            </View>
          </Link>
        ))}
      </View>
    </Page>
  );
}
