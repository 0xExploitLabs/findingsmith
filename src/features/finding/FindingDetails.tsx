import { Calculator, ExternalLink, Undo2, X } from "lucide-react";
import { Fragment, memo, type RefObject, useEffect, useRef, useState } from "react";
import { formatScore, layoutVector, readCvss } from "../../domain/cvss";
import { rate } from "../../domain/severity";
import { type Finding, SEVERITIES, type Severity, STATUSES } from "../../domain/types";
import { fieldId } from "../../state/focus";
import {
  Button,
  cx,
  Dialog,
  Field,
  IconButton,
  Menu,
  PropertyRow,
  SEVERITY_CLASS,
  SeverityBadge,
  STATUS_ICON,
  StatusLabel,
  TextArea,
} from "../../ui/primitives";
import { PropertyButton, propertyValue, RailSection } from "../../ui/Rail";
import { toast } from "../../ui/toast";
import { InlineText } from "../doc/DocParts";
import { AssetList } from "./AssetList";
import { CvssCalculator } from "./CvssCalculator";

interface Props {
  finding: Finding;
  onChange: (patch: Partial<Finding>) => void;
}

/** Everything of a finding that typing its write-up or notes does not change. */
function sameButText(a: Finding, b: Finding): boolean {
  for (const key of Object.keys(a) as (keyof Finding)[]) {
    if (key !== "body" && key !== "notes" && key !== "updatedAt" && a[key] !== b[key]) return false;
  }
  return true;
}

/**
 * The finding's details tab: its properties as one plain list, in the order a
 * finding is filled in. The rating comes first, then where it is, then how it
 * is classified, and last the status, which only changes at a retest. Every
 * value is changed by clicking it. Drawn again only when one of them changes,
 * never for a keystroke in the write-up.
 */
export const FindingDetails = memo(
  function FindingDetails({ finding, onChange }: Props) {
    // The calculator floats beside the rail, level with the list.
    const list = useRef<HTMLElement>(null);
    return (
      // Its labels are short, which leaves the room to long values: a vector, a URL.
      <RailSection ref={list} className="space-y-1 [--property-label:64px]">
        <SeverityRow finding={finding} onChange={onChange} />
        <CvssRow finding={finding} onChange={onChange} anchor={list} />
        <PropertyRow label="Assets" htmlFor={fieldId("assets")}>
          <AssetList assets={finding.assets} onChange={(assets) => onChange({ assets })} />
        </PropertyRow>
        <WeaknessRow value={finding.cwe} onChange={(cwe) => onChange({ cwe })} />
        <PropertyRow label="CVE" htmlFor="finding-cve">
          <InlineText
            id="finding-cve"
            value={finding.cve}
            onChange={(cve) => onChange({ cve })}
            placeholder="CVE-2021-44228"
            mono
            label="CVE"
          />
        </PropertyRow>
        <PropertyRow label="Status">
          <StatusSelect status={finding.status} onChange={(status) => onChange({ status })} />
        </PropertyRow>
      </RailSection>
    );
  },
  (a, b) => a.onChange === b.onChange && sameButText(a.finding, b.finding),
);

const quietLink =
  "rounded-[4px] text-ink-muted underline decoration-line-strong underline-offset-2 transition-colors duration-(--dur-press) hover:text-ink";

/**
 * The severity, as the badge that changes it. Beside it, where the rating
 * comes from: the CVSS score, or the rating it was adjusted from.
 */
function SeverityRow({ finding, onChange }: Props) {
  const [override, setOverride] = useState<Severity | null>(null);
  const rating = rate(finding);
  const cvssSeverity = rating.cvssSeverity;

  const pickSeverity = (s: Severity) => {
    if (!cvssSeverity) onChange({ manualSeverity: s });
    else if (s === cvssSeverity) onChange({ override: null });
    else setOverride(s);
  };

  return (
    <PropertyRow label="Severity">
      <div className="min-w-0 flex-1">
        <div className="flex h-row min-w-0 items-center gap-2 text-ui">
          <Menu
            heading={cvssSeverity ? `CVSS rates it ${cvssSeverity}` : undefined}
            value={rating.severity}
            width={188}
            items={SEVERITIES.map((s) => ({
              value: s,
              label: (
                <span className="flex items-center gap-2.5">
                  <span className={cx("size-2 rounded-full", SEVERITY_CLASS[s].dot)} />
                  {s}
                </span>
              ),
            }))}
            onSelect={pickSeverity}
            trigger={({ toggle, ref, open }) => (
              <button
                ref={ref}
                type="button"
                onClick={toggle}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Severity: ${rating.severity}`}
                className="shrink-0 rounded-control transition-[opacity,scale] duration-(--dur-press) ease-(--ease-enter) hover:opacity-80 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                <SeverityBadge severity={rating.severity} className="agent-mark-edge" />
              </button>
            )}
          />
          {rating.source === "cvss" && rating.cvss ? (
            <span className="font-mono text-small tabular-nums text-ink-muted">
              <span className="sr-only">CVSS score </span>
              {formatScore(rating.cvss.score)}
            </span>
          ) : rating.source === "manual" && finding.properties.includes("cvss") ? (
            // What a blank finding starts at, until its score rates it.
            <span className="truncate text-ink-faint">until scored</span>
          ) : null}
        </div>
        {rating.source === "override" ? (
          <div className="pb-1 text-small text-ink-muted">
            <p className="mb-1 [overflow-wrap:anywhere]">
              Adjusted from{" "}
              <span className={SEVERITY_CLASS[cvssSeverity ?? "Info"].text}>{cvssSeverity}</span>
              {finding.override?.reason ? `: ${finding.override.reason}` : null}
            </p>
            <button
              type="button"
              id={fieldId("override-reason")}
              onClick={() => setOverride(rating.severity)}
              className={quietLink}
            >
              {finding.override?.reason ? "Edit reason" : "Add reason"}
            </button>
            <button
              type="button"
              onClick={() => onChange({ override: null })}
              className={cx("ml-3", quietLink)}
            >
              Use CVSS
            </button>
          </div>
        ) : null}
      </div>
      <OverrideDialog
        severity={override}
        onClose={() => setOverride(null)}
        finding={finding}
        cvssSeverity={cvssSeverity ?? rating.severity}
        onSave={(o) => onChange({ override: o })}
      />
    </PropertyRow>
  );
}

/**
 * The CVSS vector or score, typed in place or built in the calculator. A
 * finding rated by hand has none: removing it keeps the severity and leaves
 * the score out of the report.
 */
function CvssRow({ finding, onChange, anchor }: Props & { anchor: RefObject<HTMLElement | null> }) {
  const [calculating, setCalculating] = useState(false);
  // The field takes the focus when CVSS has just been added back, to this finding.
  const [addedTo, setAddedTo] = useState<string | null>(null);
  const id = fieldId("cvss");
  const scored = finding.properties.includes("cvss");
  const read = finding.cvss.trim() ? readCvss(finding.cvss) : null;

  if (!scored) {
    return (
      <PropertyRow label="CVSS">
        <button
          type="button"
          id={id}
          aria-label="Add CVSS"
          onClick={() => {
            onChange({ properties: [...finding.properties, "cvss"] });
            setAddedTo(finding.id);
          }}
          className={cx(propertyValue, "text-ink-faint")}
        >
          Not scored
        </button>
      </PropertyRow>
    );
  }
  const remove = () => {
    const { properties, cvss, override, manualSeverity } = finding;
    // The finding keeps the severity it has, now rated by hand.
    onChange({
      properties: properties.filter((k) => k !== "cvss"),
      cvss: "",
      override: null,
      manualSeverity: rate(finding).severity,
    });
    if (cvss.trim()) {
      toast("CVSS removed", "ok", {
        label: "Undo",
        run: () => onChange({ properties, cvss, override, manualSeverity }),
      });
    }
  };
  return (
    <PropertyRow label="CVSS" htmlFor={id}>
      <div className="relative min-w-0 flex-1">
        <VectorField
          id={id}
          value={finding.cvss}
          onChange={(cvss) => onChange({ cvss })}
          score={read?.ok ? read.cvss.score : null}
          invalid={read?.ok === false}
          describedBy={read?.ok === false ? `${id}-error` : undefined}
          autoFocus={addedTo === finding.id}
        />
        {/* The row's own controls, on its first line: the field keeps clear of them. */}
        <div className="absolute -right-2 top-0 flex">
          <IconButton
            label="Calculator"
            onClick={() => setCalculating(true)}
            className="[&_svg]:size-3.5"
          >
            <Calculator />
          </IconButton>
          <IconButton label="Remove CVSS" onClick={remove} className="[&_svg]:size-3.5">
            <X />
          </IconButton>
        </div>
        {read && !read.ok ? (
          <p id={`${id}-error`} className="pb-1 text-small text-danger">
            {read.error}
          </p>
        ) : null}
      </div>
      {calculating ? (
        <CvssCalculator
          vector={finding.cvss}
          anchor={anchor}
          onClose={() => setCalculating(false)}
          onUse={(cvss) => {
            onChange({ cvss });
            setCalculating(false);
          }}
        />
      ) : null}
    </PropertyRow>
  );
}

const VECTOR_EXAMPLE = "Vector or 9.8";
/** On the narrowest phones the rail is narrower too: a size down keeps 4.0's longest group on one line. */
const NARROW_RAIL = "max-[351px]:text-[11px]";
/** The room the row's two controls take on the field's first line. */
const CONTROLS = "pr-[60px]";

/**
 * The vector or score, typed on one line that scrolls. At rest it is shown
 * for reading, which a text field cannot do by itself: the field lies over
 * that text and shows while focused.
 */
function VectorField({
  id,
  value,
  onChange,
  score,
  invalid,
  describedBy,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (cvss: string) => void;
  /** The score the value comes to, when it is one that can be scored. */
  score: number | null;
  invalid: boolean;
  /** The id of the line that says what is wrong with the vector. */
  describedBy: string | undefined;
  autoFocus: boolean;
}) {
  return (
    <div
      className={cx(
        "group relative -mx-2 min-h-row rounded-control font-mono text-[12px] leading-5 transition-colors duration-(--dur-press) hover:bg-hover focus-within:bg-surface-1 focus-within:outline-1 focus-within:-outline-offset-1 focus-within:outline-line-hover has-focus-visible:outline-2 has-focus-visible:outline-accent",
        invalid ? "text-danger" : "text-ink",
      )}
    >
      <div aria-hidden="true" className="overflow-hidden px-2 group-focus-within:invisible">
        <VectorText value={value} score={score} invalid={invalid} />
      </div>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s+/g, ""))}
        aria-label="CVSS vector or score"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={VECTOR_EXAMPLE}
        // biome-ignore lint/a11y/noAutofocus: focuses CVSS when it has just been added back
        autoFocus={autoFocus}
        spellCheck={false}
        autoCorrect="off"
        autoComplete="off"
        className={cx(
          "absolute inset-0 w-full cursor-text bg-transparent pl-2 opacity-0 outline-none placeholder:text-ink-faint focus:h-row focus:opacity-100",
          CONTROLS,
        )}
      />
    </div>
  );
}

/**
 * What the field holds, as it reads best. A vector is its version and its
 * score on the first line, then its metrics, a group to a line. Anything
 * else is shown as typed: a bare score, or a vector not yet begun right.
 */
function VectorText({
  value,
  score,
  invalid,
}: {
  value: string;
  score: number | null;
  invalid: boolean;
}) {
  const layout = layoutVector(value);
  if (!layout) {
    return (
      <p className={cx("py-1", CONTROLS)}>
        {value ? (
          <Metrics metrics={value.split("/")} />
        ) : (
          <span className="text-ink-faint">{VECTOR_EXAMPLE}</span>
        )}
      </p>
    );
  }
  return (
    <>
      <p className={cx("flex h-row items-center gap-2", CONTROLS)}>
        <span className="rounded-[4px] border border-line-strong px-1 text-[11px] leading-4 text-ink-muted">
          {`v${layout.version}`}
        </span>
        {score === null ? null : (
          <span className="font-medium tabular-nums">{formatScore(score)}</span>
        )}
      </p>
      {layout.lines.length ? (
        <div className={cx("pb-1", NARROW_RAIL, !invalid && "text-ink-muted")}>
          {layout.lines.map((line, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the lines of one string, in order
            <p key={i}>
              <Metrics metrics={line} />
            </p>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** Metrics on a line that, when it has to break, breaks between two of them and never inside one. */
function Metrics({ metrics }: { metrics: string[] }) {
  return metrics.map((metric, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string, in order
    <Fragment key={i}>
      <span className="whitespace-nowrap">
        {metric}
        {i < metrics.length - 1 ? "/" : null}
      </span>
      <wbr />
    </Fragment>
  ));
}

/** The weakness, with a link to its page once it names a CWE. */
function WeaknessRow({ value, onChange }: { value: string; onChange: (cwe: string) => void }) {
  const number = /^CWE-(\d+)\b/i.exec(value.trim())?.[1];
  return (
    <PropertyRow label="CWE" htmlFor="finding-cwe">
      <div className="min-w-0 flex-1">
        <InlineText
          id="finding-cwe"
          value={value}
          onChange={onChange}
          placeholder="CWE-79"
          mono
          label="CWE"
        />
      </div>
      {number ? (
        <a
          href={`https://cwe.mitre.org/data/definitions/${number}.html`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open CWE-${number} on cwe.mitre.org`}
          title={`CWE-${number} on cwe.mitre.org`}
          className="-mr-2 ml-2 flex size-row shrink-0 items-center justify-center self-start rounded-control text-ink-faint transition-colors duration-(--dur-press) hover:bg-hover hover:text-ink [&_svg]:size-3.5"
        >
          <ExternalLink />
        </a>
      ) : null}
    </PropertyRow>
  );
}

function StatusSelect({
  status,
  onChange,
}: {
  status: Finding["status"];
  onChange: (status: Finding["status"]) => void;
}) {
  return (
    <Menu
      value={status}
      width={200}
      items={STATUSES.map((s) => {
        const Icon = STATUS_ICON[s];
        return { value: s, label: s, icon: <Icon /> };
      })}
      onSelect={onChange}
      trigger={({ toggle, ref, open }) => (
        <PropertyButton
          ref={ref}
          id={fieldId("status")}
          open={open}
          onClick={toggle}
          aria-label={`Status: ${status}`}
        >
          <StatusLabel status={status} className="text-ink" />
        </PropertyButton>
      )}
    />
  );
}

/**
 * Rating a scored finding differently from its CVSS score needs a reason; the
 * report prints both ratings and the reason.
 */
function OverrideDialog({
  severity,
  onClose,
  finding,
  cvssSeverity,
  onSave,
}: {
  /** The severity being chosen; the dialog is open while this is set. */
  severity: Severity | null;
  onClose: () => void;
  finding: Finding;
  cvssSeverity: Severity;
  onSave: (override: Finding["override"]) => void;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (severity) setReason(finding.override?.reason ?? "");
  }, [severity, finding.override]);
  if (!severity) return null;
  return (
    <Dialog
      open
      onClose={onClose}
      width={480}
      title={`Rate this finding ${severity}?`}
      description={
        <>
          Its CVSS score rates it{" "}
          <span className={SEVERITY_CLASS[cvssSeverity].text}>{cvssSeverity}</span>. Say why the
          context changes that; the report shows both ratings and your reason.
        </>
      }
      footer={
        <>
          {finding.override ? (
            <Button
              variant="ghost"
              icon={<Undo2 />}
              onClick={() => {
                onSave(null);
                onClose();
              }}
              className="mr-auto"
            >
              Use CVSS rating
            </Button>
          ) : null}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={reason.trim().length < 10}
            onClick={() => {
              onSave({ severity, reason: reason.trim() });
              onClose();
            }}
          >
            Rate {severity}
          </Button>
        </>
      }
    >
      <Field label="Reason" hint="At least a sentence. Printed in the report next to the rating.">
        {(id, describedBy) => (
          <TextArea
            id={id}
            aria-describedby={describedBy}
            data-autofocus
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="The service is reachable only from the management network, which requires VPN and MFA."
          />
        )}
      </Field>
    </Dialog>
  );
}
