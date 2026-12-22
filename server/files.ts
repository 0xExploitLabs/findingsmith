import { randomUUID } from "node:crypto";
import { type FileHandle, mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import type { z } from "zod";
import { isId } from "./records";

const FOLDER = 0o700;
const FILE = 0o600;

/** Whether the system gave one of these reasons for an error. */
export const isCode = (error: unknown, ...codes: string[]): boolean =>
  error instanceof Error && "code" in error && codes.includes(String(error.code));

export const isMissing = (error: unknown): boolean => isCode(error, "ENOENT");

/** A file that is there but does not hold what it should. It is left as it is, for its owner to look at. */
export class Unreadable extends Error {
  constructor(readonly path: string) {
    super(`${path} could not be read. It was left as it is.`);
  }
}

export async function makeFolder(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: FOLDER });
}

/**
 * Does something to a file. On Windows another program, such as a virus
 * scanner, may hold the file for a moment: it is tried again for half a second.
 */
async function onceLetGo<T>(work: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await work();
    } catch (error) {
      const held = process.platform === "win32" && isCode(error, "EPERM", "EACCES", "EBUSY");
      if (!held || tries === 10) throw error;
      await pause(tries * 10);
    }
  }
}

/** Deletes a file or a folder, whether or not it is there. */
export const remove = (path: string): Promise<void> =>
  onceLetGo(() => rm(path, { recursive: true, force: true }));

/** Makes the names in a folder last through a power cut. Windows has no way to ask for it. */
export async function syncFolder(path: string): Promise<void> {
  if (process.platform === "win32") return;
  const folder = await open(path, "r");
  try {
    await folder.sync();
  } finally {
    await folder.close();
  }
}

/** Renames over what is there. */
export async function moveInto(from: string, to: string): Promise<void> {
  await onceLetGo(() => rename(from, to));
  await syncFolder(dirname(to));
}

/** Writes a new file, on the disk by the time this returns. */
export async function writeNew(path: string, text: string): Promise<void> {
  let file: FileHandle | undefined;
  try {
    file = await onceLetGo(() => open(path, "wx", FILE));
    await file.writeFile(text);
    await file.sync();
  } finally {
    await file?.close();
  }
}

/**
 * Writes a file in one step: a crash at any moment leaves the old file or the
 * new one. The unfinished one is in `tmp`, which must be on the same disk.
 */
export async function writeWhole(path: string, text: string, tmp: string): Promise<void> {
  const unfinished = join(tmp, randomUUID());
  try {
    await writeNew(unfinished, text);
    await moveInto(unfinished, path);
  } catch (error) {
    await remove(unfinished).catch(() => {});
    throw error;
  }
}

export const readText = (path: string): Promise<string> => onceLetGo(() => readFile(path, "utf8"));

/** The record in a file; undefined when there is no such file. Throws `Unreadable` for anything else. */
export async function readRecord<T>(path: string, shape: z.ZodType<T>): Promise<T | undefined> {
  let text: string;
  try {
    text = await readText(path);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw new Unreadable(path);
  }
  try {
    return shape.parse(JSON.parse(text));
  } catch {
    throw new Unreadable(path);
  }
}

/** The names in a folder; none when there is no such folder. */
export async function namesIn(folder: string): Promise<string[]> {
  try {
    return await readdir(folder);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

export interface Read<T> {
  records: T[];
  /** The files that hold no such record. */
  unreadable: string[];
}

/** Every record in a folder of `<id>.json` files. Files with other names are not ours, and are left out. */
export async function readFolder<T extends { id: string }>(
  folder: string,
  shape: z.ZodType<T>,
  belongs: (record: T) => boolean = () => true,
): Promise<Read<T>> {
  const names = await namesIn(folder);
  const files = names.filter((n) => extname(n) === ".json" && isId(basename(n, ".json"))).sort();
  const read = await Promise.all(
    files.map(async (name) => {
      const path = join(folder, name);
      try {
        const record = await readRecord(path, shape);
        // Deleted since the folder was listed.
        if (!record) return null;
        if (record.id === basename(name, ".json") && belongs(record)) return { record };
      } catch (error) {
        if (!(error instanceof Unreadable)) throw error;
      }
      return { path };
    }),
  );
  return {
    records: read.flatMap((r) => (r?.record ? [r.record] : [])),
    unreadable: read.flatMap((r) => (r?.path ? [r.path] : [])),
  };
}
