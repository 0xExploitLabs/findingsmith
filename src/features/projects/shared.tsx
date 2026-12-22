import { useCallback, useEffect, useRef, useState } from "react";
import * as db from "../../data/db";
import { download, exportProject, importProject, safeFilename } from "../../data/transfer";
import { createProject } from "../../domain/factories";
import type { Finding, Project } from "../../domain/types";
import { navigate } from "../../state/router";
import { Button, Dialog, Field, TextInput } from "../../ui/primitives";
import { toast } from "../../ui/toast";

export interface ProjectRow {
  project: Project;
  findings: Finding[];
}

/** Every project with its findings, newest first; null while loading. */
export function useProjects() {
  const [rows, setRows] = useState<ProjectRow[] | null>(null);
  const reload = useCallback(async () => {
    const projects = await db.listProjects();
    setRows(
      await Promise.all(
        projects.map(async (project) => ({ project, findings: await db.listFindings(project.id) })),
      ),
    );
  }, []);
  useEffect(() => {
    void reload();
    return db.onListChanged(() => void reload());
  }, [reload]);
  return { rows, reload };
}

/** A copy of a project with ids of its own, made the way a project file is imported. */
export async function duplicateProject(project: Project): Promise<Project> {
  const copy = await importProject(await (await exportProject(project.id)).text());
  const named = { ...copy, name: `${copy.name || "Untitled project"} (copy)` };
  await db.putProject(named);
  return named;
}

/** Hands the project over as a file, and says so, or says why not. */
export async function downloadProject(project: Project): Promise<void> {
  try {
    download(await exportProject(project.id), `${safeFilename(project.name)}.findingsmith.json`);
    toast("Project exported");
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not export the project", "error");
  }
}

/** "1 finding", "3 findings". */
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function relative(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Opens a project file as a new project, and goes to it. */
export async function importFile(file: File) {
  try {
    const project = await importProject(await file.text());
    toast(`Imported “${project.name}”`);
    navigate({ name: "project", projectId: project.id, view: "overview" });
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not import the project", "error");
  }
}

/**
 * The two ways to start a project: `create` opens the new-project dialog,
 * `pickFile` asks for a project file. Render `parts` once on the page.
 */
export function useProjectActions() {
  const [creating, setCreating] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // The same function on every draw: the landing page's tour is drawn once for it.
  const create = useCallback(() => setCreating(true), []);
  return {
    create,
    pickFile: () => fileInput.current?.click(),
    parts: (
      <>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importFile(file);
          }}
        />
        <NewProjectDialog open={creating} onClose={() => setCreating(false)} />
      </>
    ),
  };
}

function NewProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [client, setClient] = useState("");
  useEffect(() => {
    if (open) {
      setName("");
      setClient("");
    }
  }, [open]);
  const create = async () => {
    const project = { ...createProject(name.trim() || "Untitled project"), client: client.trim() };
    await db.putProject(project);
    onClose();
    navigate({ name: "project", projectId: project.id, view: "overview" });
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={440}
      title="New project"
      description="Everything else can be filled in as you write."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={create}>
            Create project
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Field label="Project name">
          {(id) => (
            <TextInput
              id={id}
              data-autofocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="External web application test"
            />
          )}
        </Field>
        <Field label="Client" optional>
          {(id, describedBy) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              value={client}
              onChange={(e) => setClient(e.target.value)}
              placeholder="Northwind Traders"
            />
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
