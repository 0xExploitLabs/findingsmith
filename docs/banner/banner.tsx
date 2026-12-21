/* The banner at the top of README.md, drawn from the app's own parts: the mark,
   the pixel cloud and a page of the sample report. It is not part of the build.

   To redraw docs/banner-light.png and docs/banner-dark.png, run `pnpm dev` and
   open /docs/banner/ and /docs/banner/?scheme=dark. Capture the #banner node at
   a device pixel ratio of 2, which gives 2880 by 1200. `?seed=` lays the cloud
   out differently. */

import { useRef } from "react";
import { createRoot } from "react-dom/client";
import "../../src/app.css";
import "./banner.css";
import { APP_NAME } from "../../src/brand";
import { ReportSheet } from "../../src/features/home/ReportSheet";
import {
  SAMPLE_ASSETS,
  SAMPLE_PARTIES,
  SAMPLE_SCORE,
  SAMPLE_SECTIONS,
  SAMPLE_TITLE,
  SAMPLE_WEAKNESS,
} from "../../src/features/home/sample";
import { PixelField } from "../../src/ui/PixelField";
import { Cicada } from "../../src/ui/Wordmark";

const query = new URLSearchParams(location.search);
document.documentElement.dataset.scheme = query.get("scheme") === "dark" ? "dark" : "light";
window.__fieldSeed = Number(query.get("seed") ?? 5);

const FACTS = ["No account", "Nothing leaves your browser", "Free and open source"];

const properties = [
  { label: "Affected assets", value: SAMPLE_ASSETS.join(", ") },
  { label: "Weakness", value: <span className="text-accent">{SAMPLE_WEAKNESS}</span> },
];

function Banner() {
  const words = useRef<HTMLDivElement>(null);
  return (
    <main id="banner">
      <PixelField shape="cloud" clear={words} still className="banner-field" />
      <div ref={words} className="banner-words">
        <p className="banner-mark">
          <Cicada className="banner-cicada" />
          {APP_NAME}
        </p>
        <h1 className="banner-title">
          Pentest reports,
          <br />
          written like notes
        </h1>
        <ul className="banner-facts">
          {FACTS.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
      <div className="banner-page">
        <ReportSheet
          title={SAMPLE_TITLE}
          score={SAMPLE_SCORE}
          sections={SAMPLE_SECTIONS}
          parties={SAMPLE_PARTIES}
          properties={properties}
          size="a4"
        />
      </div>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(<Banner />);
