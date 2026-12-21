import type { ReactNode } from "react";
import { Rise } from "../../ui/motion";
import { cx } from "../../ui/primitives";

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
    <Rise className={cx("max-w-[680px]", center && "mx-auto text-center", className)}>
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
    </Rise>
  );
}
