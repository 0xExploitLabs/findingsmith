import { useEffect, useState } from "react";
import type { LibraryEntry } from "../../data/libraryEntry";

let loaded: LibraryEntry[] | null = null;

/**
 * The built-in entries, fetched apart from the project the first time a
 * screen asks for them and kept from then on; null until they arrive.
 */
export function useLibrary(): LibraryEntry[] | null {
  const [entries, setEntries] = useState(loaded);
  useEffect(() => {
    if (entries) return;
    let live = true;
    void import("../../data/library").then((m) => {
      loaded = m.LIBRARY;
      if (live) setEntries(loaded);
    });
    return () => {
      live = false;
    };
  }, [entries]);
  return entries;
}
