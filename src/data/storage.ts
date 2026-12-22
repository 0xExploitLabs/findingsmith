import type { Asset, Finding, Project } from "../domain/types";
import type { CustomEntry } from "./myLibrary";
import type { Pending } from "./pending";

/** What an edit says when its project was deleted meanwhile, in another tab. */
export const PROJECT_GONE = "This project was deleted in another tab.";

/**
 * Thrown while the storage cannot be reached. Nothing was lost by it, and
 * `onReturn` tells when to try again. The app says so for as long as it lasts
 * (LocalFrame.tsx), so what was asked need not.
 */
export class OutOfReach extends Error {
  constructor() {
    super("Findingsmith is not running on this computer.");
  }
}

/** Where projects are kept, as the app's sentences say it. */
export interface Place {
  /** "this browser" */
  name: string;
  /** "in this browser" */
  within: string;
}

/** An edit to a project, to its findings, or to both, written in one go. */
export interface Edits {
  project?: Project | null;
  findings?: Finding[];
  /**
   * The same records as the edit started from: as this tab last read or saved
   * them. They tell what was changed here from what an agent wrote meanwhile.
   */
  base?: EditBase;
}

export interface WholeProject {
  project: Project;
  findings: Finding[];
  assets: Asset[];
}

export interface EditBase {
  project: Project | null;
  /** Those that were stored already. */
  findings: Finding[];
}

/**
 * Where projects are kept. There are two: this browser's IndexedDB, on the
 * website (browserStorage.ts), and files on this computer, through the local
 * server that served the page (serverStorage.ts). `db.ts` picks one.
 */
export interface Storage {
  place: Place;
  /** Asks the browser not to evict what is stored in it. */
  requestPersistence(): Promise<void>;

  /** Every project, newest first. */
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | undefined>;
  putProject(project: Project): Promise<void>;
  /** Writes a whole new project in one go: all of it, or nothing. */
  putProjectBundle(project: Project, findings: Finding[], assets: Asset[]): Promise<void>;
  /** Writes only while the project exists: false, with nothing written, once it was deleted. */
  saveEdits(projectId: string, edits: Edits): Promise<boolean>;
  renameProject(id: string, name: string): Promise<boolean>;
  deleteProject(id: string): Promise<void>;

  /** A project's findings in manual order, each with its number. */
  listFindings(projectId: string): Promise<Finding[]>;
  deleteFindings(projectId: string, ids: string[]): Promise<void>;

  /**
   * The whole project, for a copy of it. Undefined when it is not there. Throws
   * when a part of it cannot be read: a copy that lacks one could pass for a backup.
   */
  getWholeProject(id: string): Promise<WholeProject | undefined>;

  getAsset(id: string): Promise<Asset | undefined>;
  /** Throws when the project was deleted, so no image is left behind by it. */
  putAsset(asset: Asset): Promise<void>;

  /** Your own library entries, newest first. */
  listLibraryEntries(): Promise<CustomEntry[]>;
  putLibraryEntries(entries: CustomEntry[]): Promise<void>;
  deleteLibraryEntry(id: string): Promise<void>;

  /** Keeps edits about to be written; `clearPending` takes what it returns once they have landed. */
  stashPending(projects: Project[], findings: Finding[], base?: EditBase): Pending;
  clearPending(landed: Pending): void;
  /** Writes what a tab that has since closed was cut off from writing. */
  finishPending(): Promise<void>;

  /** Runs `then` when anything but this tab wrote to the project, or deleted it. Returns what stops it. */
  onWrittenElsewhere(projectId: string, then: () => void): () => void;
  /** Runs `then` when anything but this tab changed what the list of projects shows. */
  onListChanged(then: () => void): () => void;
  /** Runs `then` when the storage can be reached again after it could not. */
  onReturn(then: () => void): () => void;
}
