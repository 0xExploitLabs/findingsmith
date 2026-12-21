import { Text, View } from "@react-pdf/renderer";
import { SEVERITY_HEX } from "../../domain/severity";
import { SEVERITIES, type Severity, STATUSES } from "../../domain/types";
import { hasContent } from "../../markdown/text";
import { Flow, MarkdownPdf, type MdContext } from "../markdown";
import { DISPLAY, FAINT, INK, MUTED, WASH } from "../theme";
import { type Numbered, SectionTitle, SubTitle } from "./parts";

export function ExecutiveSummary({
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
