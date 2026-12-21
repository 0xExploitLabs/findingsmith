import {
  Calculator,
  Check,
  Circle,
  ExternalLink,
  FileCheck,
  MoreHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import type { FindingCheck } from "../../domain/completeness";
import { formatScore, readCvss } from "../../domain/cvss";
import { rate } from "../../domain/severity";
import {
  type Finding,
  type PropertyKey,
  SEVERITIES,
  type Severity,
  STATUSES,
} from "../../domain/types";
import { fieldId } from "../../state/focus";
import {
  Button,
  cx,
  Dialog,
  Field,
  IconButton,
  Menu,
  SEVERITY_CLASS,
  SelectButton,
  SeverityBadge,
  STATUS_ICON,
  StatusLabel,
  TextArea,
} from "../../ui/primitives";
import { RailSection } from "../../ui/Rail";
import { AddButton, InlineText } from "../doc/DocParts";
import { AssetList } from "./AssetList";
import { CvssCalculator } from "./CvssCalculator";

interface Props {
  finding: Finding;
  checks: FindingCheck[];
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
 * The finding's details tab: severity and CVSS, status, affected assets,
 * classification and readiness, one rail group each. Drawn again only when
 * one of them changes, never for a keystroke in the write-up.
 */
export const FindingDetails = memo(
  function FindingDetails({ finding, checks, onChange }: Props) {
    // A property just added from its "+" button takes the focus.
    const [justAdded, setJustAdded] = useState<PropertyKey | null>(null);
    const add = (key: PropertyKey) => {
      onChange({ properties: [...finding.properties, key] });
      setJustAdded(key);
    };
    return (
      <>
        <SeverityGroup finding={finding} onChange={onChange} onAdd={add} justAdded={justAdded} />
        <RailSection title="Status" foldKey="finding-status">
          <StatusSelect status={finding.status} onChange={(status) => onChange({ status })} />
        </RailSection>
        <RailSection title="Affected assets" foldKey="finding-assets">
          <AssetList assets={finding.assets} onChange={(assets) => onChange({ assets })} />
        </RailSection>
        <ClassificationGroup
          finding={finding}
          onChange={onChange}
          onAdd={add}
          justAdded={justAdded}
        />
        <Readiness checks={checks} />
      </>
    );
  },
  (a, b) => a.checks === b.checks && a.onChange === b.onChange && sameButText(a.finding, b.finding),
);

function SeverityGroup({
  finding,
  onChange,
  onAdd,
  justAdded,
}: {
  finding: Finding;
  onChange: (patch: Partial<Finding>) => void;
  onAdd: (key: PropertyKey) => void;
  justAdded: PropertyKey | null;
}) {
  const [override, setOverride] = useState<Severity | null>(null);
  const [calculating, setCalculating] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const cvssId = fieldId("cvss");
  const rating = rate(finding);
  const scored = finding.properties.includes("cvss");
  const cvssRead = finding.cvss.trim() ? readCvss(finding.cvss) : null;
  const cvssSeverity = rating.cvssSeverity;

  const pickSeverity = (s: Severity) => {
    if (!cvssSeverity) onChange({ manualSeverity: s });
    else if (s === cvssSeverity) onChange({ override: null });
    else setOverride(s);
  };

  /** Without CVSS the finding keeps the severity it has, now rated by hand, and the report leaves the score out. */
  const removeCvss = () =>
    onChange({
      properties: finding.properties.filter((k) => k !== "cvss"),
      cvss: "",
      override: null,
      manualSeverity: rating.severity,
    });

  const link = "text-ink-muted underline decoration-line-strong underline-offset-2 hover:text-ink";

  return (
    <RailSection
      title="Severity"
      foldKey="finding-severity"
      action={
        scored ? (
          <Menu
            align="end"
            width={180}
            items={[{ value: "remove", label: "Remove CVSS", icon: <X /> }]}
            onSelect={removeCvss}
            trigger={({ toggle, ref, open }) => (
              <IconButton
                ref={ref}
                label="Severity options"
                onClick={toggle}
                aria-expanded={open}
                className="-my-1 -mr-1.5 size-6"
              >
                <MoreHorizontal />
              </IconButton>
            )}
          />
        ) : null
      }
    >
      {/* Full width, so the calculator floats beside the rail's edge, level with the group. */}
      <div ref={group} className="-mx-4 space-y-2 px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-ui">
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
                aria-expanded={open}
                aria-label={`Severity: ${rating.severity}`}
                className="rounded-control transition-opacity duration-(--dur-press) hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                <SeverityBadge severity={rating.severity} />
              </button>
            )}
          />
          <span className="text-ink-faint">
            {rating.source === "cvss" ? (
              "from CVSS"
            ) : rating.source === "override" ? (
              <>
                adjusted from{" "}
                <span className={SEVERITY_CLASS[rating.cvssSeverity ?? "Info"].text}>
                  {rating.cvssSeverity}
                </span>
              </>
            ) : finding.properties.includes("cvss") ? (
              // The default a blank finding starts at, until its score rates it.
              "until scored"
            ) : (
              "set by you"
            )}
          </span>
        </div>
        {rating.source === "override" ? (
          <div className="text-small text-ink-muted">
            {finding.override?.reason ? (
              <p className="mb-1">
                <span className="font-medium text-ink">Why {rating.severity}:</span>{" "}
                {finding.override.reason}
              </p>
            ) : null}
            <button
              type="button"
              id={fieldId("override-reason")}
              onClick={() => setOverride(rating.severity)}
              className={link}
            >
              Reason
            </button>
            <button
              type="button"
              onClick={() => onChange({ override: null })}
              className={cx("ml-3", link)}
            >
              Use CVSS
            </button>
          </div>
        ) : null}

        {scored ? (
          <div>
            <div className="flex items-start gap-2">
              <label
                htmlFor={cvssId}
                className="flex h-row w-10 shrink-0 items-center text-ui text-ink-muted"
              >
                CVSS
              </label>
              <div className="min-w-0 flex-1">
                <InlineText
                  id={cvssId}
                  value={finding.cvss}
                  onChange={(cvss) => onChange({ cvss: cvss.replace(/\s+/g, "") })}
                  placeholder="CVSS:3.1/AV:N/… or 9.8"
                  mono
                  multiline
                  label="CVSS vector or score"
                  className="break-all"
                  invalid={cvssRead?.ok === false}
                  autoFocus={justAdded === "cvss"}
                />
              </div>
              {/* A vector shows the score it works out to; a bare score is already shown. */}
              {cvssRead?.ok && cvssRead.cvss.vector ? (
                <span
                  className={cx(
                    "flex h-row shrink-0 items-center font-mono text-ui font-semibold tabular-nums",
                    SEVERITY_CLASS[cvssRead.cvss.severity].text,
                  )}
                  title={cvssRead.cvss.nomenclature}
                >
                  {formatScore(cvssRead.cvss.score)}
                </span>
              ) : null}
            </div>
            {cvssRead && !cvssRead.ok ? (
              <p className="ml-12 text-small text-danger" title={cvssRead.error}>
                Not a valid vector or score
              </p>
            ) : null}
            <Button
              size="sm"
              icon={<Calculator />}
              onClick={() => setCalculating(true)}
              className="ml-12 mt-1"
            >
              Calculator
            </Button>
          </div>
        ) : (
          <AddButton label="CVSS" onClick={() => onAdd("cvss")} />
        )}
      </div>

      {calculating ? (
        <CvssCalculator
          vector={finding.cvss}
          anchor={group}
          onClose={() => setCalculating(false)}
          onUse={(cvss) => {
            onChange({ cvss });
            setCalculating(false);
          }}
        />
      ) : null}
      <OverrideDialog
        severity={override}
        onClose={() => setOverride(null)}
        finding={finding}
        cvssSeverity={cvssSeverity ?? rating.severity}
        onSave={(o) => onChange({ override: o })}
      />
    </RailSection>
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
        <SelectButton
          ref={ref}
          id={fieldId("status")}
          open={open}
          onClick={toggle}
          aria-label={`Status: ${status}`}
          label={<StatusLabel status={status} className="text-ink" />}
          className="-ml-2"
        />
      )}
    />
  );
}

/** The weakness and the advisory, as rows when set; a CWE links to its page. */
function ClassificationGroup({
  finding,
  onChange,
  onAdd,
  justAdded,
}: {
  finding: Finding;
  onChange: (patch: Partial<Finding>) => void;
  onAdd: (key: PropertyKey) => void;
  justAdded: PropertyKey | null;
}) {
  const shown = (["cwe", "cve"] as const).filter((k) => finding.properties.includes(k));
  const hidden = (["cwe", "cve"] as const).filter((k) => !finding.properties.includes(k));
  const cweNumber = /^CWE-(\d+)$/i.exec(finding.cwe.trim())?.[1];
  return (
    <RailSection title="Classification" foldKey="finding-classification">
      {shown.map((key) => {
        const label = key.toUpperCase();
        return (
          <div key={key} className="group/row flex items-start gap-2">
            <span className="flex h-row w-10 shrink-0 items-center text-ui text-ink-muted">
              {label}
            </span>
            <div className="min-w-0 flex-1">
              <InlineText
                value={finding[key]}
                onChange={(v) => onChange({ [key]: v })}
                placeholder={key === "cwe" ? "CWE-79" : "CVE-2021-44228"}
                mono
                label={label}
                autoFocus={justAdded === key}
              />
            </div>
            {key === "cwe" && cweNumber ? (
              <a
                href={`https://cwe.mitre.org/data/definitions/${cweNumber}.html`}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open CWE-${cweNumber} on cwe.mitre.org`}
                title={`CWE-${cweNumber} on cwe.mitre.org`}
                className="flex size-row shrink-0 items-center justify-center rounded-control text-ink-faint transition-colors duration-(--dur-press) hover:bg-hover hover:text-ink [&_svg]:size-3.5"
              >
                <ExternalLink />
              </a>
            ) : null}
            <IconButton
              label={`Remove ${label}`}
              onClick={() =>
                onChange({ properties: finding.properties.filter((k) => k !== key), [key]: "" })
              }
              className="opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100 [&_svg]:size-3.5"
            >
              <X />
            </IconButton>
          </div>
        );
      })}
      {hidden.length > 0 ? (
        <div className="flex gap-1">
          {hidden.map((key) => (
            <AddButton key={key} label={key.toUpperCase()} onClick={() => onAdd(key)} />
          ))}
        </div>
      ) : null}
    </RailSection>
  );
}

/** What the report needs from the finding, ticked off as it is written. */
function Readiness({ checks }: { checks: FindingCheck[] }) {
  const ready = checks.every((c) => c.done);
  return (
    <RailSection title="Readiness" foldKey="finding-readiness">
      {ready ? (
        <p className="flex items-center gap-2 text-ui text-ok">
          <FileCheck aria-hidden="true" className="size-4 shrink-0" />
          Ready for the report
        </p>
      ) : (
        <ul aria-label="What the report needs">
          {checks.map((c) => (
            <li
              key={c.label}
              className={cx(
                "flex h-6 items-center gap-2 text-ui",
                c.done ? "text-ink-faint" : "text-ink",
              )}
            >
              {c.done ? (
                <Check aria-hidden="true" className="size-3.5 shrink-0 text-ok" />
              ) : (
                <Circle aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />
              )}
              {c.label}
              <span className="sr-only">{c.done ? "done" : "to do"}</span>
            </li>
          ))}
        </ul>
      )}
    </RailSection>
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
        {(id) => (
          <TextArea
            id={id}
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
