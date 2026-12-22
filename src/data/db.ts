import * as browserStorage from "./browserStorage";
import { isLocal } from "./localMode";
import * as serverStorage from "./serverStorage";
import type { Storage } from "./storage";

export { type EditBase, OutOfReach, PROJECT_GONE } from "./storage";

/** Where this page keeps its projects: picked once, by who served the page. */
const storage: Storage = isLocal ? serverStorage : browserStorage;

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
  getWholeProject,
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
