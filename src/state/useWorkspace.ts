import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import * as db from "../data/db";
import { createFinding, withShownAssets } from "../domain/factories";
import { nextNumber, renumber } from "../domain/numbering";
import { putBack } from "../domain/putBack";
import type { Finding, Project } from "../domain/types";
import { toast } from "../ui/toast";

export type SaveState = "saved" | "saving" | "error";

const SAVE_DELAY = 300;

/**
 * Done once the last write asked for on this page is: it never rejects. Shared
 * by every project opened here, so that one left and opened again is not read
 * before the edits made as it was left are stored.
 */
let lastWrite: Promise<unknown> = Promise.resolve();

const wordsOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Says that something was not done. Nothing is added while the app already says that it cannot save at all. */
function sayFailed(what: string, err: unknown): void {
  if (!(err instanceof db.OutOfReach)) toast(`${what}: ${wordsOf(err)}`, "error");
}

/**
 * A project and its findings, held in React state and written through to
 * storage a moment after each change. Edits are batched per record, and a
 * pending write is flushed when the page is hidden or the project changes.
 * Each write is stashed first (see `stashPending`), so a reload or a closed
 * tab that cuts it off does not lose the last keystrokes. When another tab,
 * or an agent, writes to the project it is read again, once nothing is left to
 * save here. What an agent wrote before that is kept by the storage, which is
 * told what each edit started from (`EditBase`).
 */
export function useWorkspace(projectId: string) {
  const [project, setProject] = useState<Project | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "failed">("loading");
  /** Why the project could not be opened, once `status` is "failed". */
  const [problem, setProblem] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("saved");

  /** The project and its findings as they are now, for what runs later than the render it was made in. */
  const latest = useRef({ project, findings });
  latest.current = { project, findings };

  const dirtyProject = useRef<Project | null>(null);
  const dirtyFindings = useRef(new Map<string, Finding>());
  /** The records as this tab last read them, or as it saved them since: what the next edit starts from. */
  const base = useRef<db.EditBase>({ project: null, findings: [] });
  /** Deleted findings, so a failed write is never retried into bringing one back. */
  const removed = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Deleted findings whose Undo is still on offer: their IDs and places are kept for them. */
  const held = useRef(new Map<string, Finding>());
  /** Each takes one Undo on offer away. */
  const offers = useRef(new Set<() => void>());
  /** Whether this project is still the open one. */
  const open = useRef(false);

  /** The project on screen, for a write that ends after another was opened. */
  const showing = useRef(projectId);
  showing.current = projectId;

  /** Another tab deleted the project: its screen goes, and nothing more is written. */
  const leaveDeleted = useCallback((id: string) => {
    if (id !== showing.current || !open.current) return;
    setStatus("missing");
    toast(db.PROJECT_GONE, "error");
  }, []);

  /** Writes under way, and how many there have been: what was read around one may be older than it. */
  const writing = useRef(0);
  const writes = useRef(0);

  /** Another tab has written to the project since it was last read here. */
  const stale = useRef(false);

  /**
   * Reads the project again after another tab wrote to it. While an edit made
   * here is not stored yet it waits: the save that is coming asks again.
   */
  const catchUp = useCallback(async () => {
    const unsaved = () =>
      timer.current !== null ||
      writing.current > 0 ||
      dirtyProject.current !== null ||
      dirtyFindings.current.size > 0;
    if (unsaved()) return;
    stale.current = false;
    const id = showing.current;
    const before = writes.current;
    let read: [Project | undefined, Finding[]];
    try {
      read = await Promise.all([db.getProject(id), db.listFindings(id)]);
    } catch (err) {
      sayFailed("Could not read what was changed elsewhere", err);
      return;
    }
    const [p, stored] = read;
    if (id !== showing.current || !open.current) return;
    if (unsaved() || before !== writes.current) {
      stale.current = true;
      // Written meanwhile and already done: nothing else would ask again.
      if (!unsaved()) void catchUp();
      return;
    }
    if (!p) {
      leaveDeleted(id);
      return;
    }
    const shown = new Map(latest.current.findings.map((f) => [f.id, f]));
    const fs = stored.map((f) => withShownAssets(f, shown.get(f.id)));
    base.current = { project: p, findings: fs };
    // On screen at once: a key pressed before it is would be an edit of the old text, taken for one of the new.
    flushSync(() => {
      setProject(p);
      setFindings(fs);
    });
  }, [leaveDeleted]);

  /** Notes that records were stored as they are given. */
  const noteSaved = useCallback((p: Project | null, fs: Finding[]) => {
    const before = base.current;
    const saved = new Set(fs.map((f) => f.id));
    base.current = {
      project: p ?? before.project,
      findings: [...before.findings.filter((f) => !saved.has(f.id)), ...fs],
    };
  }, []);

  /** Keeps the edits that are not stored yet, in case the page closes first. Null when there are none. */
  const stash = useCallback(() => {
    const p = dirtyProject.current;
    const fs = [...dirtyFindings.current.values()];
    const owner = p?.id ?? fs[0]?.projectId;
    if (!owner) return null;
    const from = {
      project: base.current.project,
      findings: base.current.findings.filter((b) => fs.some((f) => f.id === b.id)),
    };
    return { owner, p, fs, from, mark: db.stashPending(p ? [p] : [], fs, from) };
  }, []);

  const save = useCallback(async () => {
    const edits = stash();
    if (!edits) return;
    const { owner, p, fs, from, mark } = edits;
    dirtyProject.current = null;
    dirtyFindings.current.clear();
    writing.current++;
    writes.current++;
    const saving = db
      .saveEdits(owner, { project: p, findings: fs, base: from })
      .then((kept) => {
        if (owner === base.current.project?.id) noteSaved(p, fs);
        return kept;
      })
      .finally(() => {
        writing.current--;
      });
    try {
      const kept = await saving;
      db.clearPending(mark);
      setSaveState("saved");
      if (!kept) leaveDeleted(owner);
      else if (stale.current) void catchUp();
    } catch (err) {
      // What failed stays to be written, by a retry or the next change, unless newer edits replaced it.
      if (p && !dirtyProject.current) dirtyProject.current = p;
      for (const f of fs) {
        if (!dirtyFindings.current.has(f.id) && !removed.current.has(f.id)) {
          dirtyFindings.current.set(f.id, f);
        }
      }
      setSaveState("error");
      sayFailed("Could not save", err);
    }
  }, [stash, leaveDeleted, catchUp, noteSaved]);

  /** Writes what is not stored yet. Done once it is, or could not be. */
  const flush = useCallback((): Promise<unknown> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    stash();
    // After the write before it, which is what this one starts from: seen from an
    // older start, text that was taken out since would look like somebody else's.
    lastWrite = lastWrite.then(save);
    return lastWrite;
  }, [stash, save]);

  const schedule = useCallback(() => {
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY);
  }, [flush]);

  useEffect(() => {
    let cancelled = false;
    open.current = true;
    stale.current = false;
    setStatus("loading");
    const read = () => Promise.all([db.getProject(projectId), db.listFindings(projectId)]);
    lastWrite.then(read).then(
      ([p, fs]) => {
        if (cancelled) return;
        if (!p) {
          setStatus("missing");
          return;
        }
        base.current = { project: p, findings: fs };
        setProject(p);
        setFindings(fs);
        setStatus("ready");
      },
      (err) => {
        if (cancelled) return;
        setProblem(wordsOf(err));
        setStatus("failed");
      },
    );
    const stopListening = db.onWrittenElsewhere(projectId, () => {
      stale.current = true;
      void catchUp();
    });
    const stopWaiting = db.onReturn(flush);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush();
        return;
      }
      // The tab left for this one may have been closed before its last edit was written.
      stale.current = true;
      void db.finishPending().then(catchUp);
    };
    document.addEventListener("visibilitychange", onVisibility);
    // Two windows side by side are both visible: leaving one for the other saves it too.
    window.addEventListener("blur", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      cancelled = true;
      // An Undo acts on the open project: it goes when the project does.
      open.current = false;
      for (const withdraw of [...offers.current]) withdraw();
      stopListening();
      stopWaiting();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", flush);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [projectId, flush, catchUp]);

  const touchProject = useCallback(
    (patch: Partial<Project> = {}) => {
      setProject((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };
        dirtyProject.current = next;
        return next;
      });
      schedule();
    },
    [schedule],
  );

  const updateFinding = useCallback(
    (id: string, patch: Partial<Finding>) => {
      setFindings((prev) =>
        prev.map((f) => {
          if (f.id !== id) return f;
          const next = { ...f, ...patch, updatedAt: new Date().toISOString() };
          dirtyFindings.current.set(id, next);
          return next;
        }),
      );
      touchProject();
    },
    [touchProject],
  );

  /**
   * Adds findings in the order given, each with the next free number whatever
   * `init` carries. None are added to a project another tab has deleted.
   */
  const addFindings = useCallback(
    async (inits: Partial<Finding>[]): Promise<Finding[]> => {
      // A finding whose Undo is on offer keeps its ID and its place: a new one takes neither.
      const kept = [...findings, ...held.current.values()];
      const order = kept.reduce((max, f) => Math.max(max, f.order), -1) + 1;
      const number = nextNumber(kept, latest.current.project?.lastNumber);
      const added = inits.map(
        (init, i): Finding => ({
          ...createFinding(projectId),
          ...init,
          order: order + i,
          number: number + i,
        }),
      );
      try {
        if (!(await db.saveEdits(projectId, { findings: added }))) {
          leaveDeleted(projectId);
          return [];
        }
      } catch (err) {
        sayFailed("Could not add the finding", err);
        return [];
      }
      noteSaved(null, added);
      setFindings((prev) => [...prev, ...added]);
      // Noted, so that no other finding gets one of these IDs while its file cannot be read.
      touchProject({ lastNumber: nextNumber(added, latest.current.project?.lastNumber) - 1 });
      return added;
    },
    [findings, projectId, touchProject, leaveDeleted, noteSaved],
  );

  const addFinding = useCallback(
    async (init: Partial<Finding> = {}): Promise<Finding | undefined> =>
      (await addFindings([init]))[0],
    [addFindings],
  );

  /**
   * Puts deleted findings back as they were. It is an edit like any other:
   * written a moment later, kept through a reload, and retried from the
   * sidebar if the write fails.
   */
  const restoreFindings = useCallback(
    (back: Finding[]) => {
      for (const f of back) removed.current.delete(f.id);
      setFindings((prev) => {
        const before = new Set(prev);
        const updatedAt = new Date().toISOString();
        return putBack(prev, back).map((f) => {
          if (before.has(f)) return f;
          const next = { ...f, updatedAt };
          dirtyFindings.current.set(f.id, next);
          return next;
        });
      });
      touchProject();
    },
    [touchProject],
  );

  /**
   * Removes findings in one go, and offers one Undo that puts them all back.
   * The offer lasts as long as its toast, and no longer than the project
   * stays open.
   */
  const removeFindings = useCallback(
    async (ids: string[]): Promise<void> => {
      const gone = new Set(ids);
      const { project, findings } = latest.current;
      const taken = findings.filter((f) => gone.has(f.id));
      const unsaved = new Map(dirtyFindings.current);
      for (const f of taken) {
        dirtyFindings.current.delete(f.id);
        removed.current.add(f.id);
      }
      try {
        await db.deleteFindings(projectId, ids);
      } catch (err) {
        // Still there, and so are the edits to it that were not stored yet.
        for (const f of taken) {
          removed.current.delete(f.id);
          const edited = unsaved.get(f.id);
          if (edited && !dirtyFindings.current.has(f.id)) dirtyFindings.current.set(f.id, edited);
        }
        sayFailed("Could not delete", err);
        return;
      }
      base.current.findings = base.current.findings.filter((f) => !gone.has(f.id));
      setFindings((prev) => prev.filter((f) => !gone.has(f.id)));
      // The deleted IDs may already be with the client: no new finding gets one.
      touchProject({ lastNumber: nextNumber(taken, project?.lastNumber) - 1 });
      if (!open.current) return;

      for (const f of taken) held.current.set(f.id, f);
      const settle = () => {
        offers.current.delete(withdraw);
        for (const f of taken) held.current.delete(f.id);
      };
      const withdraw = toast(
        taken.length === 1 ? "Finding deleted" : `${taken.length} findings deleted`,
        "ok",
        {
          label: "Undo",
          run: () => {
            settle();
            restoreFindings(taken);
          },
          missed: settle,
        },
      );
      offers.current.add(withdraw);
    },
    [projectId, touchProject, restoreFindings],
  );

  const reorder = useCallback(
    (orderedIds: string[]) => {
      setFindings((prev) => {
        const updatedAt = new Date().toISOString();
        const byId = new Map(prev.map((f) => [f.id, f]));
        return orderedIds
          .map((id, order) => {
            const f = byId.get(id);
            if (!f) return null;
            if (f.order === order) return f;
            const next = { ...f, order, updatedAt };
            dirtyFindings.current.set(id, next);
            return next;
          })
          .filter((f): f is Finding => f !== null);
      });
      touchProject();
    },
    [touchProject],
  );

  /** Numbers the findings 1 to n in severity order: the only thing that changes an ID. */
  const renumberFindings = useCallback(() => {
    setFindings((prev) => {
      const now = new Date().toISOString();
      return renumber(prev).map((f, i) => {
        if (f === prev[i]) return f;
        const next = { ...f, updatedAt: now };
        dirtyFindings.current.set(f.id, next);
        return next;
      });
    });
    touchProject({ lastNumber: 0 });
  }, [touchProject]);

  /** Writes again what could not be saved. */
  const retrySave = useCallback(() => {
    setSaveState("saving");
    flush();
  }, [flush]);

  return {
    project,
    findings,
    status,
    problem,
    saveState,
    updateProject: touchProject,
    updateFinding,
    addFinding,
    addFindings,
    removeFindings,
    reorder,
    renumberFindings,
    flush,
    retrySave,
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
