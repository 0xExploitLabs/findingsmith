import { Fragment, type ReactNode } from "react";
import { cx } from "../../ui/primitives";
import { reveal } from "./motion";

/** The width every landing section is laid out in. */
export const PAGE = "mx-auto w-full max-w-[1240px] px-6";

/** A section's heading and the sentence under it. */
export function SectionHead({
  id,
  title,
  children,
  center,
  className,
}: {
  /** The id of the heading, which the section is labelled by. */
  id: string;
  title: ReactNode;
  children?: ReactNode;
  center?: boolean;
  className?: string;
}) {
  return (
    <div
      {...reveal("head")}
      className={cx("max-w-[680px]", center && "mx-auto text-center", className)}
    >
      <h2
        id={id}
        className="text-balance text-[30px] font-medium leading-[1.1] tracking-[-0.025em] sm:text-[40px] lg:text-[46px]"
      >
        {title}
      </h2>
      {children ? (
        <p
          className={cx(
            "mt-4 max-w-[54ch] text-pretty text-[16px] leading-[1.6] text-ink-muted sm:text-[17px]",
            center && "mx-auto",
          )}
        >
          {children}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A display headline set line by line. Each line is its own window, so on
 * arriving it can rise out from under its baseline; at rest it is plain text.
 */
export function Lines({ lines }: { lines: string[] }) {
  return lines.map((line, i) => (
    <Fragment key={line}>
      {/* Read as text, without the layout, the lines are still words apart. */}
      {i > 0 ? " " : null}
      <span data-line="" className="headline-line">
        <span className="block">{line}</span>
      </span>
    </Fragment>
  ));
}
