import { X } from "lucide-react";
import { type ReactNode, useId } from "react";
import { APPROACHES, CLASSIFICATIONS, type Project, type VersionEntry } from "../../domain/types";
import { addVersion } from "../../domain/versions";
import { type FieldName, fieldId } from "../../state/focus";
import { IconButton, Menu, PropertyRow } from "../../ui/primitives";
import { PropertyButton, RailSection } from "../../ui/Rail";
import { toast } from "../../ui/toast";
import { AddButton, DateInput, InlineText } from "./DocParts";

type Patch = (patch: Partial<Project>) => void;

/**
 * All of the report's metadata, in the report details rail: the engagement,
 * the document, the people and the version history. Every empty field shows
 * an example value.
 */
export function ReportProperties({ project, onChange }: { project: Project; onChange: Patch }) {
  const text = (key: "client" | "preparedBy" | "assessors" | "reviewedBy") => ({
    value: project[key],
    onChange: (value: string) => onChange({ [key]: value }),
  });
  return (
    <>
      <RailSection title="Engagement">
        <Row label="Client" field="client">
          {(id) => (
            <InlineText
              id={id}
              label="Client"
              placeholder="Northwind Traders Ltd"
              {...text("client")}
            />
          )}
        </Row>
        <Row label="Testing start" field="startDate">
          {(id) => (
            <DateInput
              id={id}
              label="Testing started"
              value={project.startDate}
              onChange={(startDate) => onChange({ startDate })}
            />
          )}
        </Row>
        <Row label="Testing end">
          {(id) => (
            <DateInput
              id={id}
              label="Testing ended"
              value={project.endDate}
              onChange={(endDate) => onChange({ endDate })}
            />
          )}
        </Row>
        <Row label="Approach">
          {() => (
            <Choice
              label="Approach"
              value={project.approach}
              empty="Not stated"
              options={[...APPROACHES, ""]}
              onChange={(approach) => onChange({ approach })}
            />
          )}
        </Row>
      </RailSection>

      <RailSection title="Document">
        <Row label="Report date" field="reportDate">
          {(id) => (
            <DateInput
              id={id}
              label="Report date"
              value={project.reportDate}
              onChange={(reportDate) => onChange({ reportDate })}
            />
          )}
        </Row>
        <Row label="Version">
          {(id) => (
            <InlineText
              id={id}
              label="Document version"
              placeholder="1.0"
              mono
              value={project.version}
              onChange={(version) => onChange({ version })}
            />
          )}
        </Row>
        <Row label="Classification">
          {() => (
            <Choice
              label="Classification"
              value={project.classification}
              empty=""
              options={CLASSIFICATIONS}
              onChange={(classification) => onChange({ classification })}
            />
          )}
        </Row>
        <Row label="ID prefix">
          {(id) => (
            <InlineText
              id={id}
              label="Finding ID prefix"
              placeholder="F"
              mono
              value={project.idPrefix}
              onChange={(v) => onChange({ idPrefix: v.toUpperCase().slice(0, 6) })}
            />
          )}
        </Row>
      </RailSection>

      <RailSection title="People">
        <Row label="Prepared by" field="preparedBy">
          {(id) => (
            <InlineText
              id={id}
              label="Prepared by"
              placeholder="Kestrel Security"
              {...text("preparedBy")}
            />
          )}
        </Row>
        <Row label="Assessors">
          {(id) => (
            <InlineText
              id={id}
              label="Assessors"
              placeholder="A. Okafor, M. Lindqvist"
              multiline
              {...text("assessors")}
            />
          )}
        </Row>
        <Row label="Reviewed by">
          {(id) => (
            <InlineText
              id={id}
              label="Reviewed by"
              placeholder="J. Mwangi"
              {...text("reviewedBy")}
            />
          )}
        </Row>
      </RailSection>

      <VersionHistory project={project} onChange={onChange} />
    </>
  );
}

/** A labelled row whose label focuses its field; `field` names it for a check's link. */
function Row({
  label,
  field,
  children,
}: {
  label: string;
  field?: FieldName;
  children: (id: string) => ReactNode;
}) {
  const generated = useId();
  const id = field ? fieldId(field) : generated;
  return (
    <PropertyRow label={label} htmlFor={id}>
      <div className="min-w-0 flex-1">{children(id)}</div>
    </PropertyRow>
  );
}

/** One of a few values, from a menu. */
function Choice<T extends string>({
  label,
  value,
  empty,
  options,
  onChange,
}: {
  label: string;
  value: T;
  /** What an unset value reads as. */
  empty: string;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <Menu
      value={value}
      width={188}
      items={options.map((o) => ({ value: o, label: o || empty }))}
      onSelect={onChange}
      trigger={({ toggle, ref, open }) => (
        <PropertyButton
          ref={ref}
          open={open}
          onClick={toggle}
          aria-label={`${label}: ${value || empty.toLowerCase()}`}
          className={value ? undefined : "text-ink-faint"}
        >
          {value || empty}
        </PropertyButton>
      )}
    />
  );
}

/**
 * The report's version history, oldest first: a version and its date on one
 * line, its author and what changed below. A new row is the next version,
 * dated today, by the report's author.
 */
function VersionHistory({ project, onChange }: { project: Project; onChange: Patch }) {
  const { history } = project;
  const edit = (i: number, patch: Partial<VersionEntry>) =>
    onChange({ history: history.map((h, n) => (n === i ? { ...h, ...patch } : h)) });
  return (
    <RailSection title="Version history">
      {history.length > 0 ? (
        <ol className="mb-1 divide-y divide-line">
          {history.map((h, i) => {
            const name = h.version || String(i + 1);
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
              <li key={i} className="group/row py-1.5 first:pt-0">
                <div className="flex items-center gap-2">
                  <div className="w-14 shrink-0">
                    <InlineText
                      value={h.version}
                      onChange={(version) => edit(i, { version })}
                      placeholder="1.0"
                      label={`Version of row ${i + 1}`}
                      mono
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <DateInput
                      value={h.date}
                      onChange={(date) => edit(i, { date })}
                      label={`Date of version ${name}`}
                    />
                  </div>
                  <IconButton
                    label={`Remove version ${name}`}
                    onClick={() => {
                      onChange({ history: history.filter((_, n) => n !== i) });
                      toast(`Version ${name} removed`, "ok", {
                        label: "Undo",
                        run: () => onChange({ history }),
                      });
                    }}
                    className="opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100 pointer-coarse:opacity-100 [&_svg]:size-3.5"
                  >
                    <X />
                  </IconButton>
                </div>
                <InlineText
                  value={h.author}
                  onChange={(author) => edit(i, { author })}
                  placeholder="A. Okafor"
                  label={`Author of version ${name}`}
                />
                <InlineText
                  value={h.description}
                  onChange={(description) => edit(i, { description })}
                  placeholder={i === 0 ? "Final report" : "Retest results added"}
                  label={`Changes in version ${name}`}
                  multiline
                />
              </li>
            );
          })}
        </ol>
      ) : null}
      <AddButton label="Add version" onClick={() => onChange(addVersion(project))} />
    </RailSection>
  );
}
