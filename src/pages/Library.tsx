import { APP_NAME } from "../brand";
import { LIBRARY } from "../data/library";
import { LIBRARY_KINDS } from "../data/libraryEntry";
import { formatScore } from "../domain/cvss";
import { builtInItem, bySeverity } from "../features/library/items";
import { SeverityBadge } from "../ui/primitives";
import { SITE_PAGES } from "./links";
import { Article, Marked, Section, slug, Text, TextLink } from "./parts";

const ITEMS = bySeverity(LIBRARY.map(builtInItem));
const GROUPS = LIBRARY_KINDS.map((kind) => ({
  kind,
  id: slug(kind),
  items: ITEMS.filter((item) => item.kind === kind),
}));

/** What a write-up is about, in its own first sentence. */
const firstSentence = (text: string) => text.split(/(?<=[.!?])\s+(?=[A-Z`])/, 1)[0] ?? text;

const cweUrl = (cwe: string) =>
  `https://cwe.mitre.org/data/definitions/${cwe.replace("CWE-", "")}.html`;

export function Library() {
  return (
    <Article
      label={SITE_PAGES.library.label}
      title="The finding library"
      lead={`${APP_NAME} comes with ${ITEMS.length} write-ups of common pentest findings. Each one has a description, impact, remediation, references, a CWE and a CVSS 3.1 vector, ready to add to a report and edit. This page lists them all, most severe first in each kind of test.`}
    >
      <nav aria-label="Kinds of test" className="mt-10">
        <ul className="flex flex-wrap gap-x-6 gap-y-3 text-[15px]">
          {GROUPS.map(({ kind, id, items }) => (
            <li key={id}>
              <TextLink href={`#${id}`}>{kind}</TextLink>{" "}
              <span className="text-ink-faint">{items.length}</span>
            </li>
          ))}
        </ul>
      </nav>
      {GROUPS.map(({ kind, id, items }) => (
        <Section key={id} id={id} title={kind}>
          <ul className="mt-6 border-t border-line">
            {items.map((item) => (
              <li
                key={item.id}
                className="grid gap-x-8 gap-y-2 border-b border-line py-5 md:grid-cols-[minmax(0,1fr)_auto]"
              >
                <div className="min-w-0">
                  <h3 className="text-[16px] font-medium leading-[1.45]">{item.title}</h3>
                  <p className="mt-1 max-w-[72ch] text-[15px] leading-[1.6] text-ink-muted">
                    <Marked>{firstSentence(item.entry.description)}</Marked>
                  </p>
                </div>
                <p className="flex items-center gap-3 self-start text-[13px] md:w-[190px] md:justify-end">
                  <a
                    href={cweUrl(item.cwe)}
                    className="rounded-sm font-mono text-ink-muted underline decoration-line-strong underline-offset-4 hover:decoration-current"
                  >
                    {item.cwe}
                  </a>
                  {item.score ? (
                    <>
                      <span className="font-mono font-medium">{formatScore(item.score.score)}</span>
                      <SeverityBadge severity={item.score.severity} />
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <Section id="scores" title="About the scores">
        <Text>
          A score here is a starting point, worked out from the entry's CVSS 3.1 base vector. The
          same flaw can be worse or milder on the system you test, so check the vector before the
          report goes out. <TextLink href={SITE_PAGES.cvss.path}>How to score a finding</TextLink>{" "}
          explains the metrics.
        </Text>
      </Section>
    </Article>
  );
}
