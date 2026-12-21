import { Text, View } from "@react-pdf/renderer";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { type Rating, SEVERITY_HEX } from "../../domain/severity";
import type { Finding, Project, Severity } from "../../domain/types";
import { Flow, MarkdownPdf, type MdContext } from "../markdown";
import { DISPLAY, INK, MEDIUM_TEXT, MUTED, PAPER, RULE, SANS, TYPE, tint, WASH } from "../theme";

/* What the report's pages share: the page and its running header and footer, titles, tables and the severity pill. */

/** react-pdf turns `bookmark` on any node into a PDF outline entry; its types only allow it on Page. */
export const Marked = View as unknown as ComponentType<
  ComponentProps<typeof View> & { bookmark?: string }
>;

/** The least height of a table row, in points: a line of a cell and its padding. */
const GRID_ROW = 24;

export const PAGE = { width: 595.28, height: 841.89, marginX: 56, top: 70, bottom: 64 };
export const COLUMN = PAGE.width - PAGE.marginX * 2;

export interface Numbered {
  finding: Finding;
  rating: Rating;
  ref: string;
}

export function formatDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function period(p: Project): string {
  if (p.startDate && p.endDate && p.startDate !== p.endDate) {
    return `${formatDate(p.startDate)} to ${formatDate(p.endDate)}`;
  }
  return formatDate(p.startDate || p.endDate);
}

export const pageStyle = {
  paddingTop: PAGE.top,
  paddingBottom: PAGE.bottom,
  paddingHorizontal: PAGE.marginX,
  fontFamily: SANS,
  fontSize: 9.6,
  color: INK,
  backgroundColor: PAPER,
};

export function PageChrome({ project, accent }: { project: Project; accent: string }) {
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
          render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
        />
      </View>
    </>
  );
}

export function SectionTitle({
  num,
  title,
  accent,
}: {
  num: string;
  title: string;
  accent: string;
}) {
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

export function SubTitle({ children }: { children: ReactNode }) {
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

export function Prose({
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

/**
 * A table of the report's own: a ruled head, repeated at the top of every
 * page the table runs onto and kept with at least its first two rows, and
 * rows that never break, their cells centred on one line.
 */
export function Grid({
  widths,
  head,
  rows,
}: {
  widths: number[];
  head: string[];
  rows: ReactNode[][];
}) {
  return (
    <View>
      <View
        fixed
        minPresenceAhead={GRID_ROW * 2}
        style={{
          flexDirection: "row",
          borderTopWidth: 1.2,
          borderTopColor: INK,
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
                minHeight: GRID_ROW,
                justifyContent: "center",
                paddingVertical: 5,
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

/** The width of the label column of a property table, in points: "Affected assets" fits. */
const LABEL_COLUMN = 96;

/**
 * A table of properties, each a label in its own column and a value beside
 * it, ruled like the report's other tables: the document properties and the
 * rows under a finding's score.
 */
export function PropertyTable({ children }: { children: ReactNode }) {
  return <View style={{ borderTopWidth: 1.2, borderTopColor: INK }}>{children}</View>;
}

export function PropertyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View
      wrap={false}
      style={{
        flexDirection: "row",
        paddingVertical: 6,
        borderBottomWidth: 0.75,
        borderBottomColor: RULE,
      }}
    >
      <Text
        style={{
          width: LABEL_COLUMN,
          flexShrink: 0,
          paddingLeft: 6,
          paddingRight: 8,
          paddingTop: 1.6,
          fontSize: TYPE.label,
          color: MUTED,
          fontWeight: 700,
          letterSpacing: 0.8,
          textTransform: "uppercase",
        }}
      >
        {label}
      </Text>
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? (
          <Text style={{ fontSize: TYPE.small, color: INK }}>{children}</Text>
        ) : (
          children
        )}
      </View>
    </View>
  );
}
