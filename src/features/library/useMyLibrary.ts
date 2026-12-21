import { useCallback, useEffect, useState } from "react";
import * as db from "../../data/db";
import { type CustomEntry, entriesToImport, readLibraryFile } from "../../data/myLibrary";

/**
 * Your own library entries, read from this browser when the library opens and
 * written through on every change. `null` while they load.
 */
export function useMyLibrary() {
  const [entries, setEntries] = useState<CustomEntry[] | null>(null);

  useEffect(() => {
    let live = true;
    void db.listLibraryEntries().then(
      (stored) => {
        if (live) setEntries(stored);
      },
      () => {
        if (live) setEntries([]);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const save = useCallback(async (entry: CustomEntry): Promise<CustomEntry> => {
    const saved = { ...entry, updatedAt: new Date().toISOString() };
    await db.putLibraryEntries([saved]);
    setEntries((all) => [saved, ...(all ?? []).filter((e) => e.id !== saved.id)]);
    return saved;
  }, []);

  const remove = useCallback(async (id: string): Promise<void> => {
    await db.deleteLibraryEntry(id);
    setEntries((all) => (all ?? []).filter((e) => e.id !== id));
  }, []);

  /** Merges a library file by id; throws with a message for the person importing it. */
  const importFile = useCallback(async (source: string) => {
    const result = entriesToImport(await db.listLibraryEntries(), readLibraryFile(source));
    await db.putLibraryEntries(result.write);
    setEntries(await db.listLibraryEntries());
    return result;
  }, []);

  return { entries, save, remove, importFile };
}
