import { Check } from "lucide-react";
import { useState } from "react";
import * as db from "../../data/db";
import { LIBRARY } from "../../data/library";
import { type CustomEntry, entryFromFinding, entryProblem, originOf } from "../../data/myLibrary";
import type { Finding } from "../../domain/types";
import { Button, Dialog } from "../../ui/primitives";
import { EntryForm } from "./EntryForm";

/**
 * A finding about to become a library entry of your own, every field editable.
 * Its assets, status, notes, images and engagement-specific sections stay behind.
 */
export function SaveToLibrary({
  finding,
  onClose,
  onSaved,
}: {
  finding: Finding;
  onClose: () => void;
  onSaved: (entry: CustomEntry) => void;
}) {
  const [draft, setDraft] = useState(() => entryFromFinding(finding, originOf(finding, LIBRARY)));
  const [saving, setSaving] = useState(false);
  const problem = entryProblem(draft);

  const save = async () => {
    if (problem || saving) return;
    setSaving(true);
    try {
      await db.putLibraryEntries([draft]);
      onSaved(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      width={760}
      title="Save to library"
      description={`The entry is kept ${db.place.within} and offered in every project.`}
      footer={
        <>
          <p className="mr-auto min-w-0 truncate text-small text-ink-muted">{problem}</p>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={<Check />}
            disabled={!!problem || saving}
            onClick={() => void save()}
          >
            Save to library
          </Button>
        </>
      }
    >
      <EntryForm
        entry={draft}
        autoFocus
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        note="Remove anything that names the client before saving."
      />
    </Dialog>
  );
}
