import { APP_NAME, REPO_URL } from "../brand";
import { FAQ } from "../data/faq";
import { SITE_PAGES } from "./links";
import { Article, Section, slug, Text, TextLink } from "./parts";

export function Faq() {
  return (
    <Article
      label={SITE_PAGES.faq.label}
      title="Questions and answers"
      lead={`${APP_NAME} is a pentest report generator that runs in your browser. These are the questions testers ask before they use it on an engagement.`}
    >
      {FAQ.map(({ topic, questions }) => (
        <Section key={topic} id={slug(topic)} title={topic}>
          <div className="mt-6 border-t border-line">
            {questions.map(({ question, answer, more }) => (
              <div
                key={question}
                className="grid gap-x-12 gap-y-2 border-b border-line py-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
              >
                <h3 className="text-[16px] font-medium leading-[1.5]">{question}</h3>
                <div className="text-[16px] leading-[1.6] text-ink-muted">
                  <p>{answer}</p>
                  {more ? (
                    <p className="mt-2 text-[14.5px]">
                      <TextLink href={more.path}>{more.label}</TextLink>
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Section>
      ))}
      <Text className="mt-12">
        Something missing? <TextLink href={`${REPO_URL}/issues`}>Open an issue on GitHub</TextLink>.
      </Text>
    </Article>
  );
}
