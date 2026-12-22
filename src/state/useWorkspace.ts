import { useCallback, useEffect, useRef, useState } from "react";
import * as db from "../data/db";
import { createFinding } from "../domain/factories";
import { nextNumber, renumber } from "../domain/numbering";
import { putBack } from "../domain/putBack";
import type { Finding, Project } from "../domain/types";
import { toast } from "../ui/toast";

export type SaveState = "saved" | "saving" | "error";

const SAVE_DELAY = 300;

/**
 * A project and its findings, held in React state and written through to
 * IndexedDB a moment after each change. Edits are batched per record, and a
 * pending write is flushed when the page is hidden or the project changes.
 * Each write is stashed first (see `stashPending`), so a reload or a closed
 * tab that cuts it off does not lose the last keystrokes.
 */
export function useWorkspace(projectId: string) {
  const [project, setProject] = useState<Project | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">("loading");
  const [saveState, setSaveState] = useState<SaveState>("saved");

  const dirtyProject = useRef<Project | null>(null);
  const dirtyFindings = useRef(new Map<string, Finding>());
  /** Deleted findings, so a failed write is never retried into bringing one back. */
  const removed = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Deleted findings whose Undo is still on offer: their IDs and places are kept for them. */
  const held = useRef(new Map<string, Finding>());
  /** Each takes one Undo on offer away. */
  const offers = useRef(new Set<() => void>());
  /** Whether this project is still the open one. */
  const open = useRef(false);

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const p = dirtyProject.current;
    const fs = [...dirtyFindings.current.values()];
    dirtyProject.current = null;
    dirtyFindings.current.clear();
    if (!p && fs.length === 0) return;
    const mark = db.stashPending(p ? [p] : [], fs);
    try {
      await Promise.all([p ? db.putProject(p) : null, fs.length ? db.putFindings(fs) : null]);
      db.clearPending(mark);
      setSaveState("saved");
    } catch (err) {
      // What failed stays to be written, by a retry or the next change, unless newer edits replaced it.
      if (p && !dirtyProject.current) dirtyProject.current = p;
      for (const f of fs) {
        if (!dirtyFindings.current.has(f.id) && !removed.current.has(f.id)) {
          dirtyFindings.current.set(f.id, f);
        }
      }
      setSaveState("error");
      toast(`Could not save: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }, []);

  const schedule = useCallback(() => {
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY);
  }, [flush]);

  useEffect(() => {
    let cancelled = false;
    open.current = true;
    setStatus("loading");
    Promise.all([db.getProject(projectId), db.listFindings(projectId)]).then(([p, fs]) => {
      if (cancelled) return;
      if (!p) {
        setStatus("missing");
        return;
      }
      setProject(p);
      setFindings(fs);
      setStatus("ready");
    });
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      cancelled = true;
      // An Undo acts on the open project: it goes when the project does.
      open.current = false;
      for (const withdraw of [...offers.current]) withdraw();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      void flush();
    };
  }, [projectId, flush]);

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

  /** Adds findings in the order given, each with the next free number whatever `init` carries. */
  const addFindings = useCallback(
    async (inits: Partial<Finding>[]): Promise<Finding[]> => {
      // A finding whose Undo is on offer keeps its ID and its place: a new one takes neither.
      const kept = [...findings, ...held.current.values()];
      const order = kept.reduce((max, f) => Math.max(max, f.order), -1) + 1;
      const number = nextNumber(kept);
      const added = inits.map(
        (init, i): Finding => ({
          ...createFinding(projectId),
          ...init,
          order: order + i,
          number: number + i,
        }),
      );
      await db.putFindings(added);
      setFindings((prev) => [...prev, ...added]);
      touchProject();
      return added;
    },
    [findings, projectId, touchProject],
  );

  const addFinding = useCallback(
    async (init: Partial<Finding> = {}): Promise<Finding> => {
      const [finding] = await addFindings([init]);
      if (!finding) throw new Error("No finding was added");
      return finding;
    },
    [addFindings],
  );

  /** The findings as they are now, for what runs later than the render it was made in. */
  const latest = useRef(findings);
  latest.current = findings;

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
        const next = putBack(prev, back);
        for (const f of next) if (!before.has(f)) dirtyFindings.current.set(f.id, f);
        return next;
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
      const taken = latest.current.filter((f) => gone.has(f.id));
      for (const f of taken) {
        dirtyFindings.current.delete(f.id);
        removed.current.add(f.id);
      }
      await db.deleteFindings(ids);
      setFindings((prev) => prev.filter((f) => !gone.has(f.id)));
      touchProject();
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
    [touchProject, restoreFindings],
  );

  const reorder = useCallback(
    (orderedIds: string[]) => {
      setFindings((prev) => {
        const byId = new Map(prev.map((f) => [f.id, f]));
        return orderedIds
          .map((id, order) => {
            const f = byId.get(id);
            if (!f) return null;
            if (f.order === order) return f;
            const next = { ...f, order };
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
    touchProject();
  }, [touchProject]);

  /** Writes again what could not be saved. */
  const retrySave = useCallback(() => {
    setSaveState("saving");
    void flush();
  }, [flush]);

  return {
    project,
    findings,
    status,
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
