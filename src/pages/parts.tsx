import type { ReactNode } from "react";
import { APP_NAME } from "../brand";
import { cx } from "../ui/primitives";
import { PageShell } from "./PageShell";

/* What the plain pages are written with. */

const LINK =
  "rounded-sm font-medium text-accent underline decoration-line-strong underline-offset-4 transition-[text-decoration-color] duration-(--dur-press) hover:decoration-current";

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={LINK}>
      {children}
    </a>
  );
}

/** A page with an address of its own: where it sits, its title, what it answers, and the rest under that. */
export function Article({
  label,
  title,
  lead,
  children,
}: {
  /** What links to the page call it. */
  label: string;
  title: string;
  lead: ReactNode;
  children: ReactNode;
}) {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-[1040px] px-6 pt-10 sm:pt-16">
        <nav aria-label="Breadcrumb" className="text-[13.5px] text-ink-muted">
          <ol className="flex gap-2">
            <li>
              <a href="/" className="rounded-sm underline-offset-4 hover:underline">
                {APP_NAME}
              </a>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-ink">
              {label}
            </li>
          </ol>
        </nav>
        <h1 className="mt-6 max-w-[16ch] font-display text-[46px] italic leading-[1.02] tracking-[-0.02em] sm:text-[72px]">
          {title}
        </h1>
        <p className="mt-6 max-w-[62ch] text-[17px] leading-[1.6] text-ink-muted sm:text-[18px]">
          {lead}
        </p>
        {children}
      </div>
    </PageShell>
  );
}

/** The id a part of a page goes by, from its name. */
export const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mt-16 scroll-mt-[calc(var(--site-bar)+16px)] sm:mt-20"
    >
      <h2
        id={`${id}-title`}
        className="text-[26px] font-medium leading-[1.15] tracking-[-0.02em] sm:text-[32px]"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Text({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cx("mt-4 max-w-[68ch] text-[16px] leading-[1.65] text-ink-muted", className)}>
      {children}
    </p>
  );
}

export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mt-4 max-w-[68ch] list-disc space-y-2 pl-5 text-[16px] leading-[1.6] text-ink-muted marker:text-ink-faint">
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: written once, when the site is built
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/** A command, or text to copy, on lines of its own. A long line wraps, so nothing is cut off. */
export function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="mt-4 max-w-[68ch] whitespace-pre-wrap rounded-[14px] border border-line bg-surface-1 px-4 py-3 font-mono text-[13.5px] leading-[1.6] [overflow-wrap:anywhere]">
      <code>{children}</code>
    </pre>
  );
}

/** Text with its `code` marked, as the library's write-ups are written. */
export function Marked({ children }: { children: string }) {
  return children.split("`").map((part, i) =>
    i % 2 === 1 ? (
      <code
        // biome-ignore lint/suspicious/noArrayIndexKey: written once, when the site is built
        key={i}
        className="rounded-[4px] bg-code px-1 py-0.5 font-mono text-[0.88em] [overflow-wrap:anywhere]"
      >
        {part}
      </code>
    ) : (
      part
    ),
  );
}

/** A table that scrolls sideways by itself where it does not fit, so the page never does. */
export function Table({
  label,
  head,
  rows,
  width,
}: {
  label: string;
  head: string[];
  /** The first cell of a row names it. */
  rows: [string, ...ReactNode[]][];
  /** The narrowest the table is still easy to read. */
  width: "narrow" | "wide";
}) {
  return (
    <section
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: what scrolls has to be in the keyboard's reach
      tabIndex={0}
      className="mt-6 overflow-x-auto rounded-[14px] border border-line bg-surface-1"
    >
      <table
        className={cx(
          "w-full border-collapse text-left text-[14.5px] leading-[1.5] [&_:is(td,th)]:px-4 [&_:is(td,th)]:py-3 [&_:is(td,th)]:align-top",
          width === "wide" && "min-w-[860px]",
        )}
      >
        <thead>
          <tr className="border-b border-line text-[13px] text-ink-muted">
            {head.map((name) => (
              <th key={name} scope="col" className="font-medium">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, ...cells]) => (
            <tr key={name} className="border-b border-line last:border-b-0">
              <th scope="row" className="font-medium">
                {name}
              </th>
              {cells.map((cell, i) => (
                <td key={head[i + 1]} className="text-ink-muted">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
