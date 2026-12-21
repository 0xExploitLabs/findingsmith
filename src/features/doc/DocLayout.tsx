import type { ReactNode } from "react";

/**
 * The layout both writing screens share: the top bar, the document in a
 * column of at most 720px centred in the space left of the rail, and the rail.
 * The document area is drawn anew for each `docKey`, so another finding opens
 * at its top; the rail is kept, with its tab.
 */
export function DocLayout({
  bar,
  rail,
  docKey,
  children,
}: {
  bar: ReactNode;
  rail: ReactNode;
  docKey: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {bar}
        <div key={docKey} className="min-h-0 flex-1 overflow-y-auto">
          <article className="mx-auto w-full max-w-[calc(var(--container-column)+3rem)] px-6 pb-16 pt-8 sm:pt-10">
            {children}
          </article>
        </div>
      </div>
      {rail}
    </div>
  );
}
