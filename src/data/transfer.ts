import { APP_NAME } from "../brand";
import { createProject, newId, normalizeFinding, normalizeProject } from "../domain/factories";
import { numberFindings } from "../domain/numbering";
import type { Asset, Finding, Project } from "../domain/types";
import { blobToDataUrl, dataUrlToBlob, imageTypeOf } from "./dataUrl";
import { getWholeProject, PROJECT_GONE, putProjectBundle } from "./db";
import type { StoredAsset } from "./localApi";

// The marker predates the name Findingsmith; it stays, so older project files still open.
const FORMAT = "debrief-project";
// 2: findings carry `number` and `assets` in place of the endpoint, host and port fields.
const FORMAT_VERSION = 2;

interface ProjectFile {
  format: typeof FORMAT;
  formatVersion: number;
  exportedAt: string;
  project: Project;
  findings: Finding[];
  assets: StoredAsset[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const areRecords = (value: unknown): boolean => Array.isArray(value) && value.every(isRecord);

/** Whether a file has the parts of a project file. What is in each is for normalizing to read. */
const isProjectFile = (file: unknown): file is Omit<ProjectFile, "assets"> & Partial<ProjectFile> =>
  isRecord(file) &&
  file.format === FORMAT &&
  isRecord(file.project) &&
  areRecords(file.findings) &&
  areRecords(file.assets ?? []);

/** The project as it is stored. Throws when it is not: an empty file could pass for a backup. */
export async function exportProject(id: string): Promise<Blob> {
  const whole = await getWholeProject(id);
  if (!whole) throw new Error(PROJECT_GONE);
  const { project, findings, assets } = whole;
  const file: ProjectFile = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    project,
    findings,
    assets: await Promise.all(
      assets.map(async ({ blob, ...meta }) => ({ ...meta, data: await blobToDataUrl(blob) })),
    ),
  };
  return new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
}

/**
 * Imports a project file as a new project. Every id is regenerated, so the
 * same file can be imported twice without overwriting anything, and asset
 * references inside the Markdown are rewritten to the new ids.
 */
export async function importProject(text: string): Promise<Project> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  if (!isProjectFile(parsed)) throw new Error(`This is not a ${APP_NAME} project file.`);
  const file = parsed;
  if ((file.formatVersion ?? 0) > FORMAT_VERSION) {
    throw new Error(`This file was made by a newer version of ${APP_NAME}.`);
  }

  const images = file.assets ?? [];
  if (images.some((a) => !imageTypeOf(a.data))) {
    throw new Error("The file holds an image that is not a PNG or a JPEG. Nothing was imported.");
  }
  const assetIds = new Map<string, string>();
  for (const a of images) assetIds.set(a.id, newId());
  const remap = (md: string) =>
    md.replace(/asset:([0-9a-f-]{36})/g, (whole, id: string) => {
      const next = assetIds.get(id);
      return next ? `asset:${next}` : whole;
    });

  const now = new Date().toISOString();
  const base = normalizeProject({ ...createProject("Imported project"), ...file.project });
  const project: Project = {
    ...base,
    id: newId(),
    body: remap(base.body),
    logoAssetId: base.logoAssetId ? (assetIds.get(base.logoAssetId) ?? null) : null,
    createdAt: now,
    updatedAt: now,
  };
  // Numbered together: findings from before stable IDs keep the IDs they printed.
  const findings = numberFindings(
    file.findings.map((raw, i) => {
      const f = normalizeFinding({ ...raw, projectId: project.id, order: raw.order ?? i });
      const next: Finding = { ...f, id: newId(), projectId: project.id };
      return { ...next, body: remap(f.body), notes: remap(f.notes) };
    }),
  );
  const assets: Asset[] = await Promise.all(
    images.map(async ({ data, name, width, height, id }) => {
      const blob = await dataUrlToBlob(data);
      return {
        id: assetIds.get(id) ?? newId(),
        projectId: project.id,
        name: typeof name === "string" ? name : "image",
        type: blob.type,
        width: Number.isFinite(width) ? width : 0,
        height: Number.isFinite(height) ? height : 0,
        createdAt: now,
        blob,
      };
    }),
  );
  await putProjectBundle(project, findings, assets);
  return project;
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function safeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^\p{L}\p{N}._ -]+/gu, "")
      .replace(/\s+/g, "-")
      .slice(0, 80) || "report"
  );
}
