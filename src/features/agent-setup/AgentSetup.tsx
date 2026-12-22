import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SITE_URL } from "../../brand";
import { isLocal } from "../../data/localMode";
import { copyText } from "../../ui/clipboard";
import { cx, Dialog, TextArea } from "../../ui/primitives";
import { useTooltip } from "../../ui/Tooltip";
import { AgentLogos } from "./AgentLogos";
import { setupPrompt } from "./prompt";

/** How long the pill says that the sentence was copied. */
const COPIED_FOR = 4000;

/** On this computer the address would work only while the local server runs, so it is the site's. */
const prompt = () => setupPrompt(isLocal ? SITE_URL : location.origin);

const LABEL = "Copy setup prompt for any MCP agent";
const COPIED = "Copied. Paste it into your agent.";

/**
 * A pill that copies one sentence for the visitor's AI agent, which then sets
 * itself up from a page of this site. Where the browser refuses the
 * clipboard, a dialog shows the sentence to copy by hand.
 */
export function AgentSetup({ className }: { className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "refused">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const { anchor, tooltip } = useTooltip<HTMLButtonElement>(
    "Works with Claude Code, Codex, Cursor, OpenCode, Strix and other agents that start MCP servers",
  );

  const copy = async () => {
    const done = await copyText(prompt());
    // An earlier press's timer would close the dialog, or take this one's word away too soon.
    clearTimeout(timer.current);
    setState(done ? "copied" : "refused");
    if (done) timer.current = setTimeout(() => setState("idle"), COPIED_FOR);
  };

  const copied = state === "copied";
  const Icon = copied ? Check : Copy;
  return (
    <>
      <button
        type="button"
        {...anchor}
        onClick={() => void copy()}
        // Taller to a finger than it looks: 44px, without a gap that a press falls through.
        className={cx(
          "relative inline-flex h-9 select-none items-center justify-center gap-2.5 max-sm:gap-2 whitespace-nowrap rounded-full border border-line-strong bg-surface-1 px-3.5 text-[13px] font-medium text-ink transition-[scale,background-color,border-color] duration-(--dur-press) ease-(--ease-enter) after:absolute after:inset-x-0 after:-inset-y-[5px] hover:border-line-hover hover:bg-surface-2 active:scale-[0.97]",
          className,
        )}
      >
        <AgentLogos />
        {/* Both texts hold their place, so the pill keeps its width when they change. */}
        <span className="grid text-center *:[grid-area:1/1]">
          <span className={cx(copied && "invisible")}>{LABEL}</span>
          <span className={cx(!copied && "invisible")}>{COPIED}</span>
        </span>
        <Icon
          aria-hidden="true"
          className={cx("size-3.5 max-sm:hidden", copied ? "text-ok" : "text-ink-muted")}
        />
      </button>
      {tooltip}
      <span role="status" className="sr-only">
        {copied ? COPIED : ""}
      </span>
      {state === "refused" ? (
        <Dialog
          open
          onClose={() => setState("idle")}
          width={480}
          title="Copy the setup prompt"
          description="Your browser did not let this page use the clipboard. Copy the text below and paste it into your agent."
        >
          <TextArea
            readOnly
            data-autofocus
            aria-label="Setup prompt"
            rows={4}
            value={prompt()}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-px resize-none! text-[16px] leading-6 sm:text-[14px]"
          />
        </Dialog>
      ) : null}
    </>
  );
}
