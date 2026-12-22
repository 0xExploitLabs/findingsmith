import { z } from "zod";
import { imageTypeOf } from "../src/data/dataUrl";
import type { StoredAsset } from "../src/data/localApi";
import { type CustomEntry, normalizeCustomEntry } from "../src/data/myLibrary";
import { normalizeFinding, normalizeProject, type StoredFinding } from "../src/domain/factories";
import type { Finding, Project } from "../src/domain/types";

/*
 * Records as they come in, from a file or in a request, read into the shapes
 * of src/domain/types.ts.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isId = (id: string): boolean => UUID.test(id);

/** The ID of a record. It names a file, so it is never anything but a UUID. */
export const id = z.string().refine(isId, "not a valid ID");

// The casts below say only that other fields may be there: normalizing is what fills and reads them.
export const project = z
  .looseObject({ id, name: z.string() })
  .transform((raw): Project => normalizeProject(raw as Partial<Project> & typeof raw));

export const finding = z
  .looseObject({ id, projectId: id })
  .transform((raw): Finding => normalizeFinding(raw as unknown as StoredFinding));

export const asset: z.ZodType<StoredAsset> = z
  .object({
    id,
    projectId: id,
    name: z.string(),
    type: z.string(),
    width: z.number(),
    height: z.number(),
    createdAt: z.string(),
    data: z.string(),
  })
  .refine(({ data, type }) => imageTypeOf(data) === type, "not a PNG or JPEG image");

export const libraryEntry = z.looseObject({ id }).transform((raw, ctx): CustomEntry => {
  const entry = normalizeCustomEntry(raw);
  if (entry) return entry;
  ctx.addIssue("not a library entry");
  return z.NEVER;
});
