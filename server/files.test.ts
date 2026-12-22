import { chmod, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { readRecord, remove, writeNew, writeWhole } from "./files";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "findingsmith-files-"));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(folder, { recursive: true, force: true });
});

const record = z.object({ n: z.number() });

/** Another program holds what is at `path` for a moment, as a virus scanner on Windows does. */
async function hold(path: string, mode: number): Promise<void> {
  await chmod(path, 0o000);
  setTimeout(() => void chmod(path, mode), 60);
}

// Root reads and writes whatever the modes say.
describe.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
  "a file that another program holds for a moment, on Windows",
  () => {
    beforeEach(() => {
      vi.stubGlobal("process", Object.create(process, { platform: { value: "win32" } }));
    });

    it("is read once it is let go", async () => {
      const path = join(folder, "a.json");
      await writeFile(path, '{"n":1}');
      await hold(path, 0o600);
      expect(await readRecord(path, record)).toEqual({ n: 1 });
    });

    it("is made, replaced and deleted once its folder is let go", async () => {
      const [inside, tmp] = [join(folder, "inside"), join(folder, "tmp")];
      await mkdir(inside);
      await mkdir(tmp);
      const path = join(inside, "a.json");
      await hold(inside, 0o700);
      await writeNew(path, '{"n":1}');
      await hold(inside, 0o700);
      await writeWhole(path, '{"n":2}', tmp);
      expect(await readRecord(path, record)).toEqual({ n: 2 });
      await hold(inside, 0o700);
      await remove(path);
      expect(await readdir(inside)).toEqual([]);
    });
  },
);
