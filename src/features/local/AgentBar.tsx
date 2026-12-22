import { useEffect } from "react";
import type { AgentStep } from "../../data/localApi";
import { type AgentAtWork, follow, useAgents } from "../../state/agents";
import { currentRoute, navigate, useRoute } from "../../state/router";
import { Button, cx } from "../../ui/primitives";

/** What an agent does, in words that follow its name. */
function wordsOf(step: AgentStep | null): string {
  switch (step?.kind) {
    case undefined:
      return "is connected";
    case "project":
      return "has started the report";
    case "finding":
      return `is adding ${step.ref}`;
    case "section":
      return `is writing ${step.title} in ${step.ref}`;
  }
}

const sentence = (a: AgentAtWork) => `${a.name} ${wordsOf(a.doing)}`;

/**
 * The line at the foot of the app that says which agent works and on what,
 * and takes the tab to it. In the project an agent works in it stays while the
 * agent is connected, elsewhere only while it does something.
 */
export function AgentBar() {
  const { agents, lead, following, place } = useAgents();
  const route = useRoute();
  const projectId = "projectId" in route ? route.projectId : null;

  // The first half of following: into the project. The workspace goes on to the finding.
  useEffect(() => {
    if (!place) return;
    const now = currentRoute();
    if ("projectId" in now && now.projectId === place.projectId) return;
    navigate({ name: "project", projectId: place.projectId, view: "overview" });
  }, [place]);

  const others = agents.filter((a) => a.id !== lead?.id);
  const here = lead?.last.projectId === projectId;
  if (!lead || !(here || lead.atWork)) return null;
  // The agent may work in another report than the one on screen.
  const doing = `${wordsOf(lead.doing)}${here ? "" : `, ${lead.last.project}`}`;
  const rest = others.map((a) => ` · ${sentence(a)}`).join("");
  return (
    <section
      aria-label="AI agent"
      data-agent-bar=""
      className="flex min-h-9 shrink-0 animate-fade items-center gap-2.5 border-t border-line bg-bg py-1 pl-4 pr-2 text-small"
    >
      <span
        aria-hidden="true"
        className={cx(
          "h-3.5 w-0.5 shrink-0 rounded-full transition-colors duration-(--dur-menu)",
          lead.doing ? "bg-accent" : "bg-line-strong",
        )}
      />
      <p
        title={`${lead.name} ${doing}${rest}`}
        className="line-clamp-4 min-w-0 flex-1 text-ink-muted"
      >
        <span className="font-medium text-ink">{lead.name}</span> {doing}
        {rest}
      </p>
      {/* Of each step, once: what is said between two is on screen only. */}
      <p role="status" className="sr-only">
        {[lead, ...others]
          .filter((a) => a.doing)
          .map(sentence)
          .join(". ")}
      </p>
      {following ? null : (
        <Button size="sm" variant="ghost" onClick={follow} className="shrink-0">
          Follow
        </Button>
      )}
    </section>
  );
}
