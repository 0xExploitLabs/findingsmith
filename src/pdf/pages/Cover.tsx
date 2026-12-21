import { Image, Page, Text, View } from "@react-pdf/renderer";
import { SEVERITY_HEX } from "../../domain/severity";
import { type Project, SEVERITIES } from "../../domain/types";
import type { PdfImage } from "../markdown";
import {
  coverPixels,
  DISPLAY,
  FAINT,
  INK,
  MUTED,
  onColor,
  PAPER,
  RULE,
  SANS,
  TYPE,
  textAccent,
  tint,
} from "../theme";
import { formatDate, type Numbered, PAGE, period } from "./parts";

/** The side of one pixel of the cover's broken edge: 34 of them span the page. */
const COVER_PIXEL = PAGE.width / 34;
const COVER_ROWS = coverPixels(34, 4);

/**
 * The cover: who made the report and how it is classified on white, then a
 * block of the report's colour carrying its title, whose lower edge breaks up
 * into pixels, then what was found and the report's particulars.
 */
export function Cover({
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
