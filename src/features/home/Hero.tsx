import { FileUp, Plus } from "lucide-react";
import { useRef } from "react";
import { PixelField } from "../../ui/PixelField";
import { siteButton } from "../projects/SiteShell";
import { PAGE } from "./Section";
import { AppShot } from "./visuals/EditorShot";
import { Shot } from "./visuals/Shot";

/** Over how many pixels the cloud thins out, behind the app and beside it. */
const CLOUD_TAIL = 320;

const ALT =
  "The finding editor: the findings in a sidebar, the SQL injection write-up under its title, and its severity, status and affected assets in the details rail.";

const FACTS = ["No account", "Nothing leaves this browser", "Free and open source"];

/**
 * The first screen: the headline in the cloud, the two ways in, and under
 * them the app itself, rising over the cloud's tail.
 */
export function Hero({
  onNewProject,
  onImport,
}: {
  onNewProject: () => void;
  onImport: () => void;
}) {
  const words = useRef<HTMLDivElement>(null);
  return (
    <section aria-labelledby="hero-title" className="relative -mt-[68px] overflow-x-clip">
      {/* The cloud ends behind the app, so the page below it starts on a clear ground. */}
      <div className="absolute inset-x-0 top-0 bottom-[28%] max-sm:bottom-[12%]">
        <PixelField shape="cloud" clear={words} tail={CLOUD_TAIL} />
      </div>
      <div
        ref={words}
        className="hero-words relative mx-auto flex max-w-[1240px] flex-col items-center px-6 pt-[120px] text-center sm:pt-[132px]"
      >
        <h1
          id="hero-title"
          className="text-balance font-display text-[52px] italic leading-[1.02] tracking-[-0.03em] min-[360px]:text-[56px] sm:text-[84px] lg:text-[104px]"
        >
          Pentest reports,
          <br />
          written like notes
        </h1>
        <p className="mt-5 max-w-[46ch] text-pretty text-[16px] leading-relaxed text-ink sm:text-[17px]">
          Write each finding in Markdown, start from a library of write-ups, and download a typeset
          PDF your client can read.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={onNewProject} className={siteButton("solid")}>
            <Plus aria-hidden="true" />
            New project
          </button>
          <button type="button" onClick={onImport} className={siteButton("soft")}>
            <FileUp aria-hidden="true" />
            Import project file
          </button>
        </div>
        <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[13px] text-ink-muted">
          {FACTS.map((fact) => (
            <li key={fact} className="flex items-center gap-2">
              <span aria-hidden="true" className="size-1 bg-accent" />
              {fact}
            </li>
          ))}
        </ul>
      </div>
      <div className={`${PAGE} relative mt-12 sm:mt-14`}>
        <Shot width={1200} alt={ALT} className="mx-auto max-w-[1100px] max-sm:hidden">
          <AppShot />
        </Shot>
        <Shot width={390} alt={ALT} className="sm:hidden">
          <AppShot compact />
        </Shot>
      </div>
    </section>
  );
}
