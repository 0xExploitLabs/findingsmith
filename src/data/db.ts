import * as browserStorage from "./browserStorage";
import type { Storage } from "./storage";

export { PROJECT_GONE } from "./storage";

const storage: Storage = browserStorage;

export const {
  place,
  requestPersistence,
  listProjects,
  getProject,
  putProject,
  putProjectBundle,
  saveEdits,
  renameProject,
  deleteProject,
  listFindings,
  deleteFindings,
  getAsset,
  listAssets,
  putAsset,
  listLibraryEntries,
  putLibraryEntries,
  deleteLibraryEntry,
  stashPending,
  clearPending,
  finishPending,
  onWrittenElsewhere,
  onListChanged,
  onReturn,
} = storage;
