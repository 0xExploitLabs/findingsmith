import { APP_NAME, ORG_EMAIL, ORG_LINKS, ORG_NAME, ORG_URL, REPO_URL } from "../../brand";
import { isLocal } from "../../data/localMode";
import { SITE_PAGES } from "../../pages/links";
import { href } from "../../state/router";
import { Cicada } from "../../ui/Wordmark";

const FOOT_LINK =
  "rounded-sm text-ink underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-(--dur-press) hover:decoration-current";

/**
 * The footer of every page of the site. Its links start from the site's root,
 * so they lead to the same place from the app and from a page of its own.
 */
export function SiteFooter({
  inert,
  onNewProject,
}: {
  inert?: boolean;
  /** Where the app runs: on a plain page there is no script to start a project. */
  onNewProject?: () => void;
}) {
  return (
    // data-live: the big cicada at its foot rests its wings slowly.
    <footer
      data-live=""
      inert={inert}
      className="site-footer shrink-0 overflow-hidden pt-20 sm:pt-28"
    >
      <div className="mx-auto max-w-[1240px] px-6">
        <div className="grid gap-x-16 gap-y-12 md:grid-cols-[minmax(0,1fr)_auto_auto_auto] md:max-lg:gap-x-10">
          <div>
            <p className="font-display text-[64px] italic leading-[0.9] tracking-[-0.02em] sm:text-[88px]">
              {APP_NAME}
            </p>
            <a
              href={ORG_URL}
              target="_blank"
              rel="noreferrer"
              className="group/org mt-4 inline-flex items-center gap-2.5 rounded-md text-[15px] text-ink-muted transition-colors duration-(--dur-press) hover:text-ink"
            >
              <Cicada flap="greet" className="h-[15px] text-ink" />
              <span>
                by{" "}
                <span className="font-medium text-ink [font-feature-settings:'zero']">
                  {ORG_NAME}
                </span>
              </span>
            </a>
            <p className="mt-5 max-w-[40ch] text-[14.5px] leading-relaxed text-ink-muted">
              Pentest reports, written like notes. Everything is stored{" "}
              {isLocal ? "on this computer" : "in this browser’s IndexedDB"} and never leaves this
              device.
            </p>
            <ul
              aria-label={`${ORG_NAME} elsewhere`}
              className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[14.5px]"
            >
              {ORG_LINKS.map(({ label, url }) => (
                <li key={label}>
                  <a href={url} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    {label}
                  </a>
                </li>
              ))}
              <li>
                <a href={`mailto:${ORG_EMAIL}`} className={FOOT_LINK}>
                  {ORG_EMAIL}
                </a>
              </li>
            </ul>
          </div>
          <nav aria-label="Footer" className="contents">
            <div>
              <h2 className="text-[13px] text-ink-faint">Product</h2>
              <ul className="mt-3 space-y-2 text-[14.5px]">
                <li>
                  <a href={`/${href({ name: "home" })}`} className={FOOT_LINK}>
                    Overview
                  </a>
                </li>
                <li>
                  <a href={`/${href({ name: "projects" })}`} className={FOOT_LINK}>
                    Projects
                  </a>
                </li>
                {onNewProject ? (
                  <li>
                    <button type="button" onClick={onNewProject} className={FOOT_LINK}>
                      New project
                    </button>
                  </li>
                ) : null}
                <li>
                  <a href={REPO_URL} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    Source on GitHub
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="text-[13px] text-ink-faint">Read</h2>
              <ul className="mt-3 space-y-2 text-[14.5px]">
                {Object.values(SITE_PAGES).map(({ path, label }) => (
                  <li key={path}>
                    <a href={path} className={FOOT_LINK}>
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-[13px] text-ink-faint">Made by</h2>
              <ul className="mt-3 space-y-2 text-[14.5px]">
                <li>
                  <a href={ORG_URL} target="_blank" rel="noreferrer" className={FOOT_LINK}>
                    <span className="[font-feature-settings:'zero']">{ORG_NAME}</span>
                  </a>
                </li>
                <li className="text-ink-muted">No account, no server</li>
                <li className="text-ink-muted">MIT or Apache-2.0</li>
              </ul>
            </div>
          </nav>
        </div>
      </div>
      <Cicada
        hatch
        flap="idle"
        className="footer-cicada mx-auto mt-14 block! w-[min(1100px,92%)] translate-y-[18%] text-field sm:mt-20"
      />
    </footer>
  );
}
