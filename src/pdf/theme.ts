import { Font } from "@react-pdf/renderer";

let registered = false;

/**
 * The report is set in the brand faces. react-pdf cannot read variable fonts,
 * so these are static instances cut from the variable files (see README,
 * "Fonts"). Noto Sans is the fallback for Greek and Cyrillic, which 0x Sans
 * does not draw. 0x Sans has no italic master and react-pdf cannot slant
 * text, so its italics are slanted copies (scripts/slant-fonts.py).
 */
export function registerFonts(root = ""): void {
  if (registered) return;
  registered = true;
  // The site serves the fonts from /fonts; a test reads them from disk.
  const face = (file: string, fontWeight: number, italic = file) => [
    { src: `${root}/fonts/${file}.ttf`, fontWeight },
    { src: `${root}/fonts/${italic}.ttf`, fontWeight, fontStyle: "italic" as const },
  ];
  Font.register({
    family: "Sans",
    fonts: [
      ...face("pdf-sans-400", 400, "pdf-sans-400-italic"),
      ...face("pdf-sans-600", 600, "pdf-sans-600-italic"),
      ...face("pdf-sans-700", 700, "pdf-sans-700-italic"),
    ],
  });
  Font.register({ family: "Display", fonts: face("pdf-sans-display", 700) });
  Font.register({
    family: "Mono",
    fonts: [...face("pdf-mono-400", 400, "pdf-mono-400-italic"), ...face("pdf-mono-700", 700)],
  });
  // The fallback has no 600: the semibold of a Greek or Cyrillic word is its bold.
  Font.register({
    family: "Fallback",
    fonts: [
      ...face("pdf-fallback-400", 400),
      ...face("pdf-fallback-700", 600),
      ...face("pdf-fallback-700", 700),
    ],
  });
  Font.registerHyphenationCallback(breakLongWords);
}

/**
 * Prose is never hyphenated. Long unbroken tokens (URLs, hashes, CVSS
 * vectors, tokens in evidence) are given break points after punctuation, so
 * a URL wraps at its slashes; a run of more than 24 characters with no
 * punctuation in it, such as a hash, is broken every 16 as well, so it wraps
 * instead of running off the page.
 */
export function breakLongWords(word: string): string[] {
  if (word.length <= 22) return [word];
  const pieces = word.split(/(?<=[/&?=.:_,;-])/);
  const out: string[] = [];
  for (const piece of pieces) {
    if (piece.length <= 24) out.push(piece);
    else for (let i = 0; i < piece.length; i += 16) out.push(piece.slice(i, i + 16));
  }
  return out;
}

export * from "./palette";

/**
 * The report's type scale, in points: one step is about 1.2 times the next,
 * from the cover down to captions. Inside a write-up, headings take half
 * steps between a section's title and the body, so that every level differs
 * in size and none outranks the title above it.
 */
export const TYPE = {
  cover: 36,
  /** A numbered section: "2 Scope", "5 Detailed findings". */
  section: 20,
  /** A finding's title. */
  finding: 17,
  /** A finding's own sections (Summary, Impact) and a section's subheads (Risk overview). */
  subsection: 13.8,
  /** `#` and `##` inside a section's text. */
  h1: 11.5,
  /** `###`. */
  h2: 10.5,
  /** `####`: body size, set apart by weight. */
  h3: 9.6,
  /** `#####` and `######`: a small letter-spaced label. */
  h4: 7.8,
  body: 9.6,
  /** Table cells and the finding's details beside its score. */
  small: 8.6,
  /** Captions, notes and the page's header and footer. */
  caption: 7.4,
  /** Letter-spaced labels over values. */
  label: 6.8,
  /** Code blocks. */
  code: 8,
} as const;

/** Inline code in mono reads as the size of the text around it at this fraction of it. */
export const MONO_SCALE = 0.88;

export const SANS = ["Sans", "Fallback"];
export const MONO = ["Mono", "Fallback"];
export const DISPLAY = ["Display", "Fallback"];
