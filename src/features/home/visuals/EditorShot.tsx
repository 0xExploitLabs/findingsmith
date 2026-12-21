import {
  ArrowDownWideNarrow,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CircleCheck,
  Code,
  FileDown,
  FileText,
  Heading,
  LayoutDashboard,
  ListOrdered,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelRight,
  Plus,
  Search,
  Table,
} from "lucide-react";
import { Fragment, type ReactNode } from "react";
import {
  cx,
  Kbd,
  SEVERITY_CLASS,
  SeverityBadge,
  SeverityLabel,
  StatusLabel,
} from "../../../ui/primitives";
import { RailSection } from "../../../ui/Rail";
import { Tabs } from "../../../ui/Tabs";
import { SAMPLE_FINDINGS, SAMPLE_PARTIES, SAMPLE_VECTOR } from "../sample";

/*
 * The finding editor, drawn with the class names the real editor puts on its
 * lines, so the live preview's stylesheet sets these pictures the same way.
 * The real editor is not loaded here: it is too heavy for the first screen.
 */

const noop = () => {};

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
          <div className="cm-content whitespace-pre-wrap pb-0!">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <p className="text-title text-pretty text-ink">{children}</p>;
}

/** The sample finding's write-up, from its first section to its evidence. */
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
      <Blank />
      <Request />
      <Blank />
      <Screenshot />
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

const ITEM = "relative flex h-row items-center gap-2 px-4 text-ui [&>svg]:size-4 [&>svg]:shrink-0";
const CURRENT =
  "bg-surface-1 text-ink before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-accent";

function Sidebar() {
  const counts = SAMPLE_FINDINGS.reduce<Record<string, number>>((all, f) => {
    all[f.severity] = (all[f.severity] ?? 0) + 1;
    return all;
  }, {});
  return (
    <div className="flex w-sidebar shrink-0 flex-col border-r border-line bg-bg">
      <div className="flex h-topbar shrink-0 items-center gap-1 px-2">
        <span className="flex h-control-sm items-center gap-0.5 pl-1 pr-2 text-ui text-ink-muted">
          <ChevronLeft className="size-4" />
          Projects
        </span>
        <span className="flex-1" />
        <span className="flex size-control-sm items-center justify-center text-ink-muted">
          <PanelLeftClose className="size-4" />
        </span>
      </div>
      <div className="px-4 pb-3">
        <p className="text-ui font-semibold text-ink">{SAMPLE_PARTIES.name}</p>
        <p className="text-small text-ink-muted">{SAMPLE_PARTIES.client}</p>
      </div>
      <div className="px-3">
        <span className="flex h-control-sm items-center gap-2 rounded-control border border-line bg-surface-1 pl-2 pr-1 text-ui text-ink-faint">
          <Search className="size-3.5" />
          <span className="flex-1">Search</span>
          <Kbd>Ctrl K</Kbd>
        </span>
      </div>
      <div className="mt-3">
        <p className={cx(ITEM, "text-ink-muted")}>
          <LayoutDashboard />
          Overview
        </p>
        <p className="mt-3 flex h-row items-center pl-4 text-small font-medium text-ink-faint">
          Report
        </p>
        <p className={cx(ITEM, "text-ink-muted")}>
          <FileText />
          Report details
        </p>
        {["Executive summary", "Scope", "Methodology"].map((section) => (
          <p key={section} className="flex h-row items-center pl-10 text-ui text-ink-muted">
            {section}
          </p>
        ))}
      </div>
      <div className="mt-3 flex h-row items-center gap-1 pl-4 pr-2">
        <span className="text-small font-medium text-ink-faint">Findings</span>
        <span className="text-small tabular-nums text-ink-faint">{SAMPLE_FINDINGS.length}</span>
        <span className="flex-1" />
        <ArrowDownWideNarrow className="mx-1 size-4 text-ink-muted" />
        <Plus className="mx-1 size-4 text-ink-muted" />
      </div>
      <div className="mx-3 mb-1 mt-1 flex h-6 overflow-hidden rounded-control border border-line">
        {(["Critical", "High", "Medium", "Low", "Info"] as const).map((s) => (
          <span
            key={s}
            className="flex flex-1 items-center justify-center gap-1 border-l border-line text-small tabular-nums text-ink-muted first:border-l-0"
          >
            <span className={cx("size-1.5 rounded-full", SEVERITY_CLASS[s].dot)} />
            {counts[s] ?? 0}
          </span>
        ))}
      </div>
      <ul className="flex-1">
        {SAMPLE_FINDINGS.map((f, i) => (
          <li key={f.ref} className={cx(ITEM, i === 0 ? CURRENT : "text-ink")}>
            <SeverityLabel severity={f.severity} bare />
            <span className="shrink-0 font-mono text-small text-ink-faint">{f.ref}</span>
            <span className="min-w-0 flex-1 truncate">{f.title}</span>
          </li>
        ))}
      </ul>
      <div className="border-t border-line py-1.5">
        <p className={cx(ITEM, "text-ink-muted")}>
          <BookOpen />
          Library
        </p>
        <p className={cx(ITEM, "text-ink-muted")}>
          <FileDown />
          <span className="flex-1">Preview and export</span>
        </p>
      </div>
      <div className="flex h-11 items-center gap-2 border-t border-line pl-4 text-small text-ink-muted">
        <Check className="size-3.5" />
        Saved
      </div>
    </div>
  );
}

function TopBar({ compact }: { compact: boolean }) {
  return (
    <div className="flex h-topbar shrink-0 items-center gap-1 border-b border-line bg-surface-1 px-3">
      {compact ? (
        <span className="flex size-control-sm items-center justify-center text-ink-muted">
          <Menu className="size-4" />
        </span>
      ) : (
        <>
          <span className="px-1 text-ui text-ink-muted">{SAMPLE_PARTIES.name}</span>
          <span className="text-ui text-ink-faint">/</span>
        </>
      )}
      <span className="px-1 text-ui font-medium text-ink">F-001</span>
      <CircleCheck aria-hidden="true" className="mx-1 size-3.5 text-ok" />
      <span className="ml-1 flex text-ink-muted">
        <span className="flex size-control-sm items-center justify-center opacity-40">
          <ChevronUp className="size-4" />
        </span>
        <span className="flex size-control-sm items-center justify-center">
          <ChevronDown className="size-4" />
        </span>
      </span>
      <span className="flex-1" />
      <span className="flex size-control-sm items-center justify-center text-ink-muted">
        <MoreHorizontal className="size-4" />
      </span>
      <span className="flex size-control-sm items-center justify-center text-ink-muted">
        <PanelRight className="size-4" />
      </span>
    </div>
  );
}

function DetailsRail() {
  const [first] = SAMPLE_FINDINGS;
  return (
    <div className="flex w-rail shrink-0 flex-col border-l border-line bg-bg">
      <div className="flex h-topbar shrink-0 items-center border-b border-line px-4">
        <Tabs
          id="sample-details"
          label="Finding"
          value="details"
          onChange={noop}
          tabs={[
            { value: "details", label: "Details" },
            { value: "notes", label: "Notes" },
          ]}
        />
      </div>
      <RailSection title="Severity" foldKey="landing-sample-severity">
        <div className="flex items-center gap-2">
          <SeverityBadge severity="Critical" />
          <span className="text-ui text-ink-faint">from CVSS</span>
        </div>
        <div className="mt-2 flex items-start gap-2">
          <span className="flex h-row w-10 shrink-0 items-center text-ui text-ink-muted">CVSS</span>
          <span className="min-w-0 flex-1 break-all py-1 font-mono text-small leading-5">
            {SAMPLE_VECTOR}
          </span>
          <span
            className={cx("py-1 font-mono text-small font-semibold", SEVERITY_CLASS.Critical.text)}
          >
            9.8
          </span>
        </div>
        <span className="ml-12 mt-1 inline-flex h-control-sm items-center gap-1.5 rounded-control border border-line-strong bg-surface-1 px-2.5 text-ui font-medium">
          <Calculator className="size-4" />
          Calculator
        </span>
      </RailSection>
      <RailSection title="Status" foldKey="landing-sample-status">
        <span className="inline-flex h-control-sm items-center gap-1 px-1 text-ui">
          <StatusLabel status="Open" className="text-ink" />
          <ChevronDown className="size-3.5 text-ink-faint" />
        </span>
      </RailSection>
      <RailSection title="Affected assets" foldKey="landing-sample-assets">
        <p className="break-all font-mono text-small leading-6 text-ink">{first?.asset}</p>
      </RailSection>
      <RailSection title="Classification" foldKey="landing-sample-classification">
        <p className="flex h-row items-center gap-4 text-ui">
          <span className="w-8 text-ink-muted">CWE</span>
          <span className="font-mono text-small text-accent">CWE-89</span>
        </p>
      </RailSection>
      <RailSection title="Readiness" foldKey="landing-sample-readiness">
        <p className="flex items-center gap-2 text-ui text-ok">
          <CircleCheck className="size-4 shrink-0" />
          Ready for the report
        </p>
      </RailSection>
    </div>
  );
}

/**
 * The app as it opens on a finding: the sidebar, the write-up and the details
 * rail. `compact` is the same finding on a phone, where the sidebar and the
 * rail fold away and a summary line under the title stands in for the rail.
 */
export function AppShot({ compact = false }: { compact?: boolean }) {
  const [first] = SAMPLE_FINDINGS;
  return (
    <div className={cx("flex bg-bg text-left", compact ? "h-[620px]" : "h-[760px]")}>
      {compact ? null : <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col bg-surface-1">
        <TopBar compact={compact} />
        <div className="min-h-0 flex-1 overflow-hidden">
          <div
            className={cx(
              "mx-auto max-w-[calc(var(--container-column)+3rem)]",
              compact ? "px-4 pt-6" : "px-6 pt-10",
            )}
          >
            <Title>SQL injection in the login form</Title>
            {compact && first ? (
              <p className="mt-2 flex items-center gap-2 text-small text-ink-muted">
                <SeverityLabel severity="Critical" className="shrink-0" />
                <span className="font-mono">9.8</span>
                <span className="text-ink-faint">·</span>
                <StatusLabel status="Open" className="shrink-0" />
                <span className="text-ink-faint">·</span>
                <span className="truncate font-mono">{first.asset}</span>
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
      {compact ? null : <DetailsRail />}
    </div>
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
