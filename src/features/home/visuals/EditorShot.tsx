import {
  ChevronDown,
  ChevronUp,
  Code,
  Heading,
  ListOrdered,
  MoreHorizontal,
  Table,
  TableOfContents,
} from "lucide-react";
import { Fragment, type ReactNode, useMemo } from "react";
import { findingGaps } from "../../../domain/completeness";
import { formatScore } from "../../../domain/cvss";
import { findingRef } from "../../../domain/numbering";
import { cvssOf, rate } from "../../../domain/severity";
import { cx, IconButton, SEVERITY_CLASS, SeverityBadge, StatusLabel } from "../../../ui/primitives";
import { TabPanel, Tabs } from "../../../ui/Tabs";
import { FindingDetails } from "../../finding/FindingDetails";
import { SaveState } from "../../workspace/SaveState";
import { Sidebar } from "../../workspace/Sidebar";
import { ShellContext, TopBar } from "../../workspace/TopBar";
import { DEMO_FIRST, DEMO_PROJECT_ID, sampleProject } from "../demo/sampleProject";

/*
 * Pictures of the finding editor. The window around the write-up is the app's
 * own sidebar, top bar and details, given the sample project. The write-up is
 * drawn with the class names the real editor puts on its lines, so the live
 * preview's stylesheet sets it the same way: the real editor is too heavy for
 * the first screen, where the hero's demo loads it later.
 */

function H2({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="cm-line cm-lp-h2">{children}</div>
      <div className="cm-line cm-lp-gap">
        <br />
      </div>
    </>
  );
}

function P({ children }: { children: ReactNode }) {
  return <div className="cm-line">{children}</div>;
}

function Gap() {
  return (
    <div className="cm-line cm-lp-gap">
      <br />
    </div>
  );
}

function Blank() {
  return (
    <div className="cm-line">
      <br />
    </div>
  );
}

function Num({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="cm-line">
      <span className="cm-lp-num">
        <span className="text-ink-faint">{n}.</span>
      </span>{" "}
      {children}
    </div>
  );
}

const Inline = ({ children }: { children: ReactNode }) => (
  <span className="cm-lp-code">{children}</span>
);

/* Colours of the request, as the editor's highlighting gives them. */
const Key = ({ children }: { children: ReactNode }) => (
  <span className="text-warn">{children}</span>
);
const Str = ({ children }: { children: ReactNode }) => <span className="text-ok">{children}</span>;
const Name = ({ children }: { children: ReactNode }) => (
  <span className="text-danger">{children}</span>
);

/** The request that proves the injection, as a fenced HTTP block. */
function Request() {
  return (
    <>
      <div className="cm-line cm-lp-codeline cm-lp-open">
        <span className="cm-lp-lang">
          <span>HTTP</span>
          <ChevronDown />
        </span>
        <br />
      </div>
      <div className="cm-line cm-lp-codeline">
        <Key>POST</Key> <Str>/login</Str> <Key>HTTP/1.1</Key>
      </div>
      <div className="cm-line cm-lp-codeline">
        <Name>Host:</Name>
        <Str> app.example.com</Str>
      </div>
      <div className="cm-line cm-lp-codeline">
        <Name>Content-Type:</Name>
        <Str> application/x-www-form-urlencoded</Str>
      </div>
      <div className="cm-line cm-lp-codeline">
        <br />
      </div>
      <div className="cm-line cm-lp-codeline">username=admin'--&amp;password=x</div>
      <div className="cm-line cm-lp-codeline cm-lp-close cm-lp-collapsed" />
    </>
  );
}

/** A screenshot pasted into the write-up: the admin dashboard the injection opened. */
function Screenshot() {
  return (
    <div className="cm-line">
      <span className="cm-lp-image w-full">
        {/* A picture of a web page, so it keeps a web page's own colours in both themes. */}
        <span className="block overflow-hidden rounded-card border border-line bg-sheet font-sans text-[11px] leading-[16px] text-sheet-ink">
          <span className="flex items-center gap-2 border-b border-sheet-rule bg-sheet-wash px-2.5 py-1.5">
            <span className="flex gap-1">
              <i className="size-1.5 rounded-full bg-sheet-rule" />
              <i className="size-1.5 rounded-full bg-sheet-rule" />
              <i className="size-1.5 rounded-full bg-sheet-rule" />
            </span>
            <span className="flex-1 truncate rounded-[4px] bg-sheet px-2 text-sheet-muted">
              app.example.com/admin
            </span>
          </span>
          <span className="flex items-baseline justify-between px-3 pt-2.5">
            <b className="text-[12.5px]">Admin dashboard</b>
            <span className="text-sheet-muted">Signed in as admin</span>
          </span>
          <span className="mx-3 mb-3 mt-2 grid grid-cols-[1fr_1fr_auto] gap-x-4 border-t border-sheet-rule pt-1.5 text-sheet-muted">
            {[
              ["j.doe", "Customer", "Active"],
              ["m.ito", "Support", "Active"],
              ["root", "Administrator", "Active"],
            ].map(([user, role, state]) => (
              <Fragment key={user}>
                <span className="text-sheet-ink">{user}</span>
                <span>{role}</span>
                <span>{state}</span>
              </Fragment>
            ))}
          </span>
        </span>
        <span className="cm-lp-caption">Signed in as admin without a password</span>
      </span>
    </div>
  );
}

/** The editor's frame: its stylesheet and line layout. */
function Doc({ children }: { children: ReactNode }) {
  return (
    <div className="doc-editor">
      <div className="cm-editor relative">
        <div className="cm-scroller">
          {/* Wrapped as the editor wraps: a space at a line's end needs room too. */}
          <div className="cm-content whitespace-break-spaces pb-0! [overflow-wrap:anywhere] [word-break:break-word]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <p className="text-title text-pretty text-ink">{children}</p>;
}

/** The sample finding's write-up, as far as the window shows it: the top of SAMPLE_BODY. */
function Writeup() {
  return (
    <>
      <H2>Description</H2>
      <P>
        The login form builds its SQL query by joining user input into the query text, so anything
        typed into <Inline>username</Inline> runs as SQL. No account is needed to reach it.
      </P>
      <Gap />
      <H2>Steps to reproduce</H2>
      <Num n={1}>Open the login page.</Num>
      <Num n={2}>
        Enter <Inline>admin'--</Inline> as the username, and any password.
      </Num>
      <Num n={3}>Submit the form. The response is the admin dashboard.</Num>
      <Gap />
      <H2>Evidence</H2>
      <Request />
      <Blank />
      <P>
        The server answers <Inline>302 Found</Inline> and sets a session cookie for the{" "}
        <Inline>admin</Inline> account.
      </P>
      <Gap />
      <H2>Impact</H2>
      <P>
        Anyone on the internet can sign in as any user, read and change every record in the
        database, and take over the administrator account.
      </P>
    </>
  );
}

/* ── The whole window ─────────────────────────────────────────────── */

const noop = () => {};

/** The sample project as the app's parts take it, opened on its first finding. */
function useSample() {
  return useMemo(() => {
    const { project, findings } = sampleProject();
    const finding = findings.find((f) => f.id === DEMO_FIRST);
    if (!finding) throw new Error("The sample project has no first finding");
    const gaps = new Map(findings.map((f) => [f.id, findingGaps(f)]));
    return {
      project,
      findings,
      finding,
      gaps,
      refs: new Map(findings.map((f) => [f.id, findingRef(project.idPrefix, f.number)])),
      // What the preview asks to review: here, what the findings still lack.
      issues: [...gaps.values()].reduce((sum, list) => sum + list.length, 0),
    };
  }, []);
}

/**
 * The app as it opens on a finding: the sidebar, the write-up and the details
 * rail, at the size the hero's demo runs at, which takes this picture's place
 * once it has loaded. `compact` is the same finding on a phone, where the
 * sidebar and the rail fold away and a summary line under the title stands in
 * for the rail.
 */
export function AppShot({ compact = false }: { compact?: boolean }) {
  const { project, findings, finding, gaps, refs, issues } = useSample();
  const route = { name: "finding", projectId: DEMO_PROJECT_ID, findingId: finding.id } as const;
  const score = cvssOf(finding);
  const shell = useMemo(
    () => ({
      projectId: project.id,
      projectName: project.name,
      navOpen: false,
      openNav: noop,
      saveState: <SaveState state="saved" onRetry={noop} compact />,
    }),
    [project],
  );
  return (
    <ShellContext.Provider value={shell}>
      <div className="flex h-full bg-surface-1 text-left">
        {compact ? null : (
          <Sidebar
            projectId={project.id}
            projectName={project.name}
            client={project.client}
            findings={findings}
            refs={refs}
            gaps={gaps}
            sections={["Executive summary", "Scope", "Methodology"]}
            issues={issues}
            route={route}
            onNewFinding={noop}
            onOpenLibrary={noop}
            onReorder={noop}
            onOpenSwitcher={noop}
            onOpenSection={noop}
            saveState="saved"
            onRetrySave={noop}
            open={false}
            onClose={noop}
            collapsed={false}
            onToggle={noop}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            page={refs.get(finding.id)}
            // Out beside the write-up, folded away on a phone: as the picture shows it.
            rail={{ open: !compact }}
            after={
              <div className="ml-1 flex items-center">
                <IconButton label="Previous finding" disabled>
                  <ChevronUp />
                </IconButton>
                <IconButton label="Next finding">
                  <ChevronDown />
                </IconButton>
              </div>
            }
            actions={
              <>
                <IconButton label="On this page">
                  <TableOfContents />
                </IconButton>
                <IconButton label="Finding actions">
                  <MoreHorizontal />
                </IconButton>
              </>
            }
          />
          <div
            className={cx(
              "min-h-0 flex-1",
              compact
                ? // On a phone the write-up runs on under the picture's foot.
                  "overflow-hidden [mask-image:linear-gradient(to_bottom,#000_calc(100%-72px),transparent)]"
                : // It scrolls in the app, so it keeps the scrollbar's room here.
                  "overflow-y-auto",
            )}
          >
            <div className="mx-auto w-full max-w-[calc(var(--container-column)+3rem)] px-6 pb-16 pt-8 sm:pt-10">
              <Title>{finding.title}</Title>
              {compact ? (
                <p className="-mx-2 mt-2 flex h-8 min-w-0 items-center gap-2.5 px-2 text-ui">
                  <SeverityBadge severity={rate(finding).severity} className="shrink-0" />
                  {score ? (
                    <span
                      className={cx(
                        "shrink-0 font-mono font-semibold tabular-nums",
                        SEVERITY_CLASS[score.severity].text,
                      )}
                    >
                      {formatScore(score.score)}
                    </span>
                  ) : null}
                  <StatusLabel status={finding.status} className="shrink-0" />
                  <span className="truncate font-mono text-small text-ink-muted">
                    {finding.assets[0]}
                  </span>
                </p>
              ) : null}
              <div className="mt-5">
                <Doc>
                  <Writeup />
                </Doc>
              </div>
            </div>
          </div>
        </div>
        {compact ? null : (
          // The rail's own frame: `Rail` itself follows the window's width, which a picture must not.
          <aside className="flex min-h-0 w-rail shrink-0 flex-col border-l border-line bg-bg">
            <div className="flex h-topbar shrink-0 items-center gap-2 border-b border-line pl-4 pr-2">
              <Tabs
                id="shot-rail"
                label="Finding details"
                value="details"
                onChange={noop}
                className="flex-1"
                tabs={[
                  { value: "details", label: "Details" },
                  { value: "notes", label: "Notes" },
                ]}
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <TabPanel id="shot-rail" value="details" current="details">
                <FindingDetails finding={finding} onChange={noop} />
              </TabPanel>
            </div>
          </aside>
        )}
      </div>
    </ShellContext.Provider>
  );
}

/* ── Crops for the tour ───────────────────────────────────────────── */

const SLASH: [ReactNode, string, string][] = [
  [<Table key="t" />, "Table", "2 by 2"],
  [<Code key="c" />, "Code block", "```"],
  [<Heading key="h" />, "Heading 2", "##"],
  [<ListOrdered key="l" />, "Ordered list", "1."],
];

/** Writing a section, with the slash menu open under the cursor. */
export function WriteShot() {
  return (
    <div className="px-8 pb-8 pt-7 text-left">
      <Title>SQL injection in the login form</Title>
      <div className="mt-5">
        <Doc>
          <H2>Steps to reproduce</H2>
          <Num n={1}>Open the login page.</Num>
          <Num n={2}>
            Enter <Inline>admin'--</Inline> as the username, and any password.
          </Num>
          <Num n={3}>Submit the form. The response is the admin dashboard.</Num>
          <Blank />
          <div className="cm-line">
            /tab
            <span className="ml-px inline-block h-5 w-0.5 translate-y-1 bg-accent" />
          </div>
          <div className="cm-tooltip cm-tooltip-autocomplete absolute left-0 z-10 mt-1 w-[290px]">
            <ul>
              {SLASH.map(([icon, label, detail], i) => (
                <li key={label} className={cx(i === 0 && "bg-surface-3")}>
                  {/* The first entry is the highlighted one, as the real menu draws it. */}
                  <span className={cx("cm-slash-icon", i === 0 && "text-accent!")}>{icon}</span>
                  <span className="cm-completionLabel">{label}</span>
                  <span className="cm-completionDetail">{detail}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="h-44" />
        </Doc>
      </div>
    </div>
  );
}

/** Steps to reproduce with the request and a pasted screenshot under them. */
export function EvidenceShot() {
  return (
    <div className="px-6 pt-5 text-left">
      <Doc>
        <H2>Steps to reproduce</H2>
        <Num n={1}>Open the login page.</Num>
        <Num n={2}>
          Enter <Inline>admin'--</Inline> as the username.
        </Num>
        <Blank />
        <Request />
        <Blank />
        <Screenshot />
      </Doc>
    </div>
  );
}
