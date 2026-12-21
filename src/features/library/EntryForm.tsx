import { type ReactNode, useState } from "react";
import { LIBRARY_CATEGORIES, LIBRARY_KINDS, type LibraryCategory } from "../../data/library";
import type { CustomEntry } from "../../data/myLibrary";
import { formatScore, readCvss } from "../../domain/cvss";
import { cx, Field, Menu, SEVERITY_CLASS, SelectButton, TextInput } from "../../ui/primitives";
import { DocEditor } from "../editor/DocEditor";

const NO_CATEGORY = "None";
type CategoryChoice = LibraryCategory | typeof NO_CATEGORY;
const CATEGORY_CHOICES: CategoryChoice[] = [NO_CATEGORY, ...LIBRARY_CATEGORIES];

/** Why an entry cannot be saved yet, or null when it can. */
export function entryProblem(entry: CustomEntry): string | null {
  if (!entry.title.trim()) return "Give the entry a title.";
  if (entry.vector.trim() && !readCvss(entry.vector).ok) return "Fix the CVSS vector.";
  return null;
}

/**
 * The fields of a library entry of your own and its write-up, as the library
 * edits it and as "Save to library" shows a finding about to be saved.
 */
export function EntryForm({
  entry,
  onChange,
  note,
  autoFocus,
}: {
  entry: CustomEntry;
  onChange: (patch: Partial<CustomEntry>) => void;
  /** One line above the write-up. */
  note?: ReactNode;
  autoFocus?: boolean;
}) {
  // Typed as written, so a trailing comma is not eaten; stored as a list.
  const [tags, setTags] = useState(entry.tags.join(", "));
  const vector = entry.vector.trim();
  const read = vector ? readCvss(vector) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          {(id) => (
            <TextInput
              id={id}
              data-autofocus={autoFocus || undefined}
              autoFocus={autoFocus}
              value={entry.title}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="SQL injection"
            />
          )}
        </Field>
        <Field label="Kind">
          {(id) => (
            <Menu
              value={entry.kind}
              items={LIBRARY_KINDS.map((k) => ({ value: k, label: k }))}
              onSelect={(kind) => onChange({ kind })}
              trigger={({ toggle, ref, open }) => (
                <SelectButton
                  id={id}
                  ref={ref}
                  field
                  open={open}
                  onClick={toggle}
                  label={entry.kind}
                />
              )}
            />
          )}
        </Field>
        <Field label="Category">
          {(id) => (
            <Menu<CategoryChoice>
              value={entry.category || NO_CATEGORY}
              items={CATEGORY_CHOICES.map((c) => ({ value: c, label: c }))}
              onSelect={(c) => onChange({ category: c === NO_CATEGORY ? "" : c })}
              trigger={({ toggle, ref, open }) => (
                <SelectButton
                  id={id}
                  ref={ref}
                  field
                  open={open}
                  onClick={toggle}
                  label={entry.category || NO_CATEGORY}
                />
              )}
            />
          )}
        </Field>
        <Field label="CWE">
          {(id) => (
            <TextInput
              id={id}
              value={entry.cwe}
              onChange={(e) => onChange({ cwe: e.target.value })}
              placeholder="CWE-89"
              className="font-mono"
            />
          )}
        </Field>
        <Field label="Tags" hint="Words you would search for, separated by commas.">
          {(id) => (
            <TextInput
              id={id}
              value={tags}
              onChange={(e) => {
                setTags(e.target.value);
                onChange({
                  tags: e.target.value
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                });
              }}
              placeholder="sqli, database"
            />
          )}
        </Field>
        <Field
          label="CVSS vector"
          className="sm:col-span-2"
          hint={
            read === null ? null : read.ok ? (
              <span className={SEVERITY_CLASS[read.cvss.severity].text}>
                {read.cvss.severity} {formatScore(read.cvss.score)}
              </span>
            ) : (
              <span className="text-danger">{read.error}</span>
            )
          }
        >
          {(id) => (
            <TextInput
              id={id}
              value={entry.vector}
              onChange={(e) => onChange({ vector: e.target.value })}
              placeholder="CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N"
              aria-invalid={read?.ok === false || undefined}
              className={cx("font-mono", read?.ok === false && "border-danger-line")}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-small font-medium text-ink-muted">Write-up</span>
        {note ? <p className="text-ui text-ink-muted">{note}</p> : null}
        <div className="mt-1 rounded-card border border-line-strong px-4 py-3">
          <DocEditor
            label="Entry write-up"
            projectId={null}
            value={entry.body}
            onChange={(body) => onChange({ body })}
            placeholder="Each ## heading becomes a section of the finding."
          />
        </div>
      </div>
    </div>
  );
}
