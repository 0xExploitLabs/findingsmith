import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createLocalServer } from "./http";
import { callServer, findServer, writeServerFile } from "./running";
import { newKey, newRun } from "./secret";
import { openStore } from "./store";

let home: string;
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "findingsmith-running-"));
});
afterEach(() => rm(home, { recursive: true, force: true }));

it("a server that is found while it starts is used as it is, not as the one before it", async () => {
  const appDir = join(home, "app");
  await mkdir(appDir);
  await writeFile(join(appDir, "index.html"), "<html ></html>");
  const key = newKey();
  const [before, identity] = await Promise.all([newRun(key), newRun(key)]);
  let named = (_yes: boolean) => {};
  const isNamed = new Promise<boolean>((resolve) => {
    named = resolve;
  });
  const store = await openStore(home);
  const version = "1.0.0";
  const server = await createLocalServer({
    store,
    appDir,
    identity,
    version,
    isNamed,
    onStop: () => {},
  });
  const port = await server.listen(0);
  // What the server before it left: the same port and key, and a secret that opens nothing now.
  await writeServerFile(home, { port, pid: 999_999_999, version, key, secret: before.secret });

  const finding = findServer(home);
  // The question is on its way before the new file is written.
  await new Promise((resolve) => setTimeout(resolve, 100));
  await writeServerFile(home, { port, pid: process.pid, version, key, secret: identity.secret });
  named(true);

  const found = await finding;
  expect(found).toMatchObject({ pid: process.pid, secret: identity.secret });
  if (found) expect(await callServer(found, "listAgents", {})).toEqual({ agents: [] });
  await server.close();
});
