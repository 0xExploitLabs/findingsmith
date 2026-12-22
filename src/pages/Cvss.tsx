import { APP_NAME } from "../brand";
import { formatScore, RATING_SCALE, scoreVector } from "../domain/cvss";
import { CVSS31_METRICS } from "../domain/cvssMetrics";
import { SeverityBadge } from "../ui/primitives";
import { SITE_PAGES } from "./links";
import { Article, List, Section, Table, Text, TextLink } from "./parts";

const SPEC_31 = "https://www.first.org/cvss/v3.1/specification-document";
const SPEC_40 = "https://www.first.org/cvss/v4.0/specification-document";
const GUIDE_40 = "https://www.first.org/cvss/v4.0/user-guide";
const CALCULATOR_40 = "https://www.first.org/cvss/calculator/4.0";

/** One flaw in both versions, scored by the app's own code as the page is built. */
const EXAMPLES = [
  {
    finding: "SQL injection, no login needed, full control of the data",
    vectors: [
      "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
      "CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N",
    ],
  },
  {
    finding: "Reflected cross-site scripting, the victim opens a link",
    vectors: [
      "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N",
      "CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:A/VC:N/VI:N/VA:N/SC:L/SI:L/SA:N",
    ],
  },
];

function Scored({ vector }: { vector: string }) {
  const cvss = scoreVector(vector);
  if (!cvss) throw new Error(`An example on the CVSS page cannot be scored: ${vector}`);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <code className="min-w-0 flex-1 basis-[280px] font-mono text-[13px] text-ink-muted [overflow-wrap:anywhere]">
        {vector}
      </code>
      <span className="flex items-center gap-3">
        <span className="font-mono text-[15px] font-semibold">{formatScore(cvss.score)}</span>
        <SeverityBadge severity={cvss.severity} />
      </span>
    </li>
  );
}

export function Cvss() {
  return (
    <Article
      label={SITE_PAGES.cvss.label}
      title="CVSS in a pentest report"
      lead="How to score a finding with CVSS 3.1 or 4.0, what to print beside the score, and exactly what the app does with a vector."
    >
      <Section id="meaning" title="What the score tells the reader">
        <Text>
          A CVSS base score says how severe a vulnerability is, from 0 to 10. It assumes the{" "}
          <TextLink href={SPEC_31}>reasonable worst case</TextLink> and leaves out the client's own
          environment. It is not a measure of risk: the 4.0 user guide says the base score{" "}
          <TextLink href={GUIDE_40}>measures severity and should not be used alone</TextLink> to
          assess risk. Use the write-up to say what the flaw means for this client.
        </Text>
        <Text>Versions 3.1 and 4.0 share one scale from score to rating.</Text>
        <Table
          label="CVSS scores and ratings"
          width="narrow"
          head={["Score", "Rating"]}
          rows={RATING_SCALE.map(({ severity, range }) => [
            range.replace(" - ", " to "),
            <SeverityBadge key={severity} severity={severity} />,
          ])}
        />
        <Text>The specification calls a score of 0.0 "None". {APP_NAME} prints it as Info.</Text>
      </Section>
      <Section id="cvss-3-1" title="Scoring with CVSS 3.1">
        <Text>
          The base score comes from eight answers. All eight must be in the vector. Answer for the
          flaw as you proved it, and write down why when an answer could be argued.
        </Text>
        <Table
          label="The CVSS 3.1 base metrics"
          width="narrow"
          head={["Metric", "What it asks", "Answers"]}
          rows={CVSS31_METRICS.map(({ key, name, hint, values }) => [
            `${name} (${key})`,
            hint,
            values.map(([value, label]) => `${label} (${value})`).join(", "),
          ])}
        />
      </Section>
      <Section id="cvss-4-0" title="What changes in CVSS 4.0">
        <List
          items={[
            <>
              Scope is gone. You rate the impact on{" "}
              <TextLink href={GUIDE_40}>the vulnerable system and on the systems after it</TextLink>{" "}
              separately: VC, VI and VA, then SC, SI and SA.
            </>,
            "Attack Requirements (AT) is new. It records conditions the target must be in for the attack to work, such as a race the attacker has to win.",
            "User Interaction has three answers: None, Passive and Active.",
            "The Temporal metrics became the Threat metrics, with one left: Exploit Maturity (E).",
            <>
              A score is <TextLink href={SPEC_40}>labelled with the metrics behind it</TextLink>:
              CVSS-B for base only, CVSS-BT with threat, CVSS-BE with environmental and CVSS-BTE
              with all three.
            </>,
          ]}
        />
        <Text>
          The formulas differ, so a 3.1 score and a 4.0 score for the same flaw are rarely the same
          number. These two were scored by {APP_NAME}.
        </Text>
        <div className="mt-6 space-y-8">
          {EXAMPLES.map(({ finding, vectors }) => (
            <div key={finding}>
              <h3 className="text-[16px] font-medium">{finding}</h3>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {vectors.map((vector) => (
                  <Scored key={vector} vector={vector} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      <Section id="report" title="What to print in the report">
        <List
          items={[
            <>
              Print the vector with the score. FIRST{" "}
              <TextLink href={SPEC_40}>requires both</TextLink> from anyone who publishes CVSS data,
              so others can see how the score was reached.
            </>,
            "Use one version for the whole report. Two findings scored with different versions cannot be ranked by their numbers.",
            "Name the version. The vector does it for you, a bare score does not.",
            "If you rate a finding above or below its score, print both ratings and the reason.",
            "Leave the score out when CVSS does not fit, for example for a missing policy. A severity and a reason are more honest than a forced vector.",
          ]}
        />
      </Section>
      <Section id="app" title={`What ${APP_NAME} does`}>
        <List
          items={[
            "The calculator builds CVSS 3.1 vectors from the eight base metrics.",
            <>
              There is no 4.0 calculator. Build a 4.0 vector in{" "}
              <TextLink href={CALCULATOR_40}>FIRST's calculator</TextLink> and paste it: the app
              scores it with the lookup table FIRST publishes.
            </>,
            "A 3.1 vector may hold base metrics only. A 4.0 vector may also hold Exploit Maturity. Other optional metrics are refused with a message that names the metric.",
            "A vector with a missing, repeated or invalid metric is refused, not scored.",
            "A bare score such as 5.3 works too, without a vector.",
            "The severity follows the score. A 5.3 is always Medium.",
            "You can rate a finding differently. The report then prints your rating, the CVSS rating and your reason.",
            "You can remove CVSS from a finding and set its severity by hand.",
          ]}
        />
        <Text>
          Every entry in the <TextLink href={SITE_PAGES.library.path}>finding library</TextLink>{" "}
          starts with a CVSS 3.1 vector you can change.
        </Text>
      </Section>
      <Section id="sources" title="Sources">
        <List
          items={[
            <TextLink key="31" href={SPEC_31}>
              CVSS v3.1 specification, FIRST
            </TextLink>,
            <TextLink key="40" href={SPEC_40}>
              CVSS v4.0 specification, FIRST
            </TextLink>,
            <TextLink key="guide" href={GUIDE_40}>
              CVSS v4.0 user guide, FIRST
            </TextLink>,
          ]}
        />
        <Text>CVSS is owned by FIRST and used by permission.</Text>
      </Section>
    </Article>
  );
}
