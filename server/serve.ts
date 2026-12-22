import { isCode } from "./files";
import { createLocalServer, type LocalServer } from "./http";
import {
  findServer,
  isOlder,
  readServerFile,
  stopServer,
  whileStarting,
  writeServerFile,
} from "./running";
import { newKey, newRun } from "./secret";
import { openStore, Replaced } from "./store";

const PORT = 4100;

/** Listens on the first of the ports that is free, or on any free one. */
async function listenOn(server: LocalServer, ports: (number | undefined)[]): Promise<number> {
  for (const port of ports) {
    if (!port) continue;
    try {
      return await server.listen(port);
    } catch (error) {
      // Windows keeps some ports for itself, and says so with the second.
      if (!isCode(error, "EADDRINUSE", "EACCES")) throw error;
    }
  }
  return server.listen(0);
}

/**
 * The local server's own process. Of several started at once the first goes
 * on, and the others leave when they find it.
 */
export async function serve(
  home: string,
  { version, appDir }: { version: string; appDir: string },
): Promise<void> {
  const server = await whileStarting(home, async (stillMine) => {
    const running = await findServer(home);
    if (running) {
      if (!isOlder(running.version, version)) return undefined;
      await stopServer(home);
    }
    const last = await readServerFile(home);
    const identity = await newRun(last?.key ?? newKey());
    /** To say, once it is known, whether server.json names this server. */
    let named = (_yes: boolean) => {};
    const isNamed = new Promise<boolean>((resolve) => {
      named = resolve;
    });
    const store = await openStore(home, async () => {
      if ((await readServerFile(home))?.pid === process.pid) return;
      stop();
      throw new Replaced();
    });
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      void local.close().then(() => process.exit(0));
    };
    const local = await createLocalServer({
      store,
      appDir,
      identity,
      version,
      isNamed,
      onStop: stop,
    });
    // The last port first: a tab still open on it comes back by itself.
    const port = await listenOn(local, [
      Number(process.env.FINDINGSMITH_PORT) || undefined,
      last?.port,
      PORT,
    ]);
    // Another start took this one for dead, and goes on in its place.
    if (!(await stillMine())) {
      named(false);
      await local.close();
      return undefined;
    }
    const { key, secret } = identity;
    await writeServerFile(home, { port, pid: process.pid, version, key, secret });
    named(true);
    for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.on(signal, stop);
    return local;
  });
  if (!server) process.exit(0);
}
