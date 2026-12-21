import { Text, View } from "@react-pdf/renderer";
import { RATING_SCALE } from "../../domain/cvss";
import type { Severity } from "../../domain/types";
import { Flow } from "../markdown";
import { INK, MONO, MUTED, TYPE } from "../theme";
import { Grid, SectionTitle, SeverityPill } from "./parts";

const GUIDANCE: Record<Severity, string> = {
  Critical: "Easily exploited with severe impact. Fix immediately.",
  High: "Likely to be exploited with significant impact. Fix as a priority.",
  Medium: "Exploitable under some conditions or with moderate impact. Plan a fix.",
  Low: "Limited impact or hard to exploit. Fix as part of normal maintenance.",
  Info: "No direct security impact. Recorded as good-practice advice.",
};

export function Appendix({ accent }: { accent: string }) {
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
            <Text key="r" style={{ fontFamily: MONO, fontSize: TYPE.code }}>
              {r.range}
            </Text>,
            <Text key="e" style={{ fontSize: TYPE.small, color: MUTED, lineHeight: 1.45 }}>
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
