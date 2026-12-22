import { APP_NAME, REPO_URL } from "../brand";
import { href } from "../state/router";
import { PageShell } from "./PageShell";
import { TextLink } from "./parts";

/** What an address with no page answers with: where the visitor can go from here. */
export function NotFound() {
  return (
    <PageShell>
      <div className="mx-auto max-w-[1040px] px-6 pt-16 pb-8 sm:pt-28">
        <h1 className="font-display text-[52px] italic leading-[1.02] tracking-[-0.03em] sm:text-[72px]">
          No page here
        </h1>
        <p className="mt-5 max-w-[52ch] text-[16px] leading-relaxed text-ink-muted sm:text-[17px]">
          There is no page at this address. Your projects are still in this browser, where{" "}
          {APP_NAME} keeps them.
        </p>
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
          <li>
            <TextLink href="/">{APP_NAME}</TextLink>
          </li>
          <li>
            <TextLink href={`/${href({ name: "projects" })}`}>Your projects</TextLink>
          </li>
          <li>
            <TextLink href={REPO_URL}>Source on GitHub</TextLink>
          </li>
        </ul>
      </div>
    </PageShell>
  );
}
