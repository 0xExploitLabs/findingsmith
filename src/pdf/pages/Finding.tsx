import { Link, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { formatScore } from "../../domain/cvss";
import { SEVERITY_HEX } from "../../domain/severity";
import { splitSections } from "../../markdown/sections";
import { Flow, keepWithStart, MarkdownPdf, type MdContext } from "../markdown";
import { DISPLAY, FAINT, INK, MONO, MUTED, RULE, TYPE, tint, WASH } from "../theme";
import { type Numbered, SeverityPill } from "./parts";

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

export function FindingDetail({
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
