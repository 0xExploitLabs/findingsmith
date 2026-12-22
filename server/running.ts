import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { open, readFile, rm, stat } from "node:fs/promises";
import { Agent, type IncomingMessage, type OutgoingHttpHeaders, request } from "node:http";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { z } from "zod";
import {
  AGENT_HEADER,
  type Agent as AiAgent,
  type Answer,
  type Ask,
  type LocalCall,
} from "../src/data/localApi";
import { isCode, makeFolder, readRecord, Unreadable, writeWhole } from "./files";
import { proofOf, same } from "./secret";

/*
 * Finding the local server, starting it, and talking to it from another
 * process on this computer.
 */

/** Where projects and `server.json` are kept. */
export const dataFolder = (): string =>
  resolve(process.env.FINDINGSMITH_HOME || join(homedir(), ".findingsmith"));

const serverFile = z.object({
  port: z.number().int().min(1).max(65535),
  pid: z.number().int(),
  version: z.string(),
  secret: z.string().min(32),
});

/**
 * What `server.json` says of the server that runs, or last ran. It stays when
 * the server stops: the next one takes the same port and secret, so a tab left
 * open finds it again.
 */
export type ServerFile = z.infer<typeof serverFile>;

const fileIn = (home: string) => join(home, "server.json");
export const logIn = (home: string) => join(home, "server.log");

/** Undefined when there is none, or none that makes sense: it holds nothing that cannot be made again. */
export async function readServerFile(home: string): Promise<ServerFile | undefined> {
  try {
    return await readRecord(fileIn(home), serverFile);
  } catch (error) {
    if (error instanceof Unreadable) return undefined;
    throw error;
  }
}

export const writeServerFile = (home: string, file: ServerFile) =>
  writeWhole(fileIn(home), `${JSON.stringify(file, null, 2)}\n`, join(home, "tmp"));

/** The server did not answer: it is not there, or went away meanwhile. */
export class NotRunning extends Error {}

// An agent of its own, so no proxy set for the tester's other traffic is ever asked for this address.
const direct = new Agent();

function ask(
  port: number,
  path: string,
  {
    method = "GET",
    headers = {},
    body,
    timeout,
  }: { method?: string; headers?: OutgoingHttpHeaders; body?: string; timeout?: number } = {},
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const to = { host: "127.0.0.1", port, path, method, headers, timeout, agent: direct };
    const req = request(to, resolve);
    req.on("timeout", () => req.destroy(new Error("The server did not answer in time.")));
    req.on("error", (error) => reject(new NotRunning(error.message)));
    req.end(body);
  });
}

async function readAll(res: IncomingMessage): Promise<unknown> {
  let text = "";
  try {
    for await (const chunk of res) text += chunk;
  } catch (error) {
    throw new NotRunning(String(error));
  }
  return JSON.parse(text);
}

/** One call to the server, in the name of `agent` when one makes it. Throws `NotRunning` when it is gone, and an error with its words when it refuses. */
export async function callServer<K extends LocalCall>(
  { port, secret }: ServerFile,
  name: K,
  body: Ask<K>,
  agent?: AiAgent,
): Promise<Answer<K>> {
  const res = await ask(port, `/api/${name}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
      ...(agent && { [AGENT_HEADER]: encodeURIComponent(JSON.stringify(agent)) }),
    },
    body: JSON.stringify(body),
  });
  const answer = await readAll(res);
  // Another server has the port, with another data folder.
  if (res.statusCode === 401) throw new NotRunning("The server has another secret.");
  if (res.statusCode !== 200) {
    const { error } = z.object({ error: z.string() }).parse(answer);
    throw new Error(error);
  }
  // Written by the other half of this same contract, and checked where it was made.
  return answer as Answer<K>;
}

/** Tells the server that an agent is there, for as long as the connection is open. Returns what ends it. */
export async function stayPresent({ port, secret }: ServerFile, id: string): Promise<() => void> {
  const res = await ask(port, `/api/events?as=agent&id=${id}`, {
    headers: { authorization: `Bearer ${secret}` },
  });
  res.on("error", () => {});
  res.resume();
  return () => res.destroy();
}

/** The version of the server that `file` describes, once it has proved that it knows the secret. */
async function versionRunning(file: ServerFile): Promise<string | undefined> {
  const challenge = randomBytes(16).toString("base64url");
  try {
    const res = await ask(file.port, `/api/hello?challenge=${challenge}`, { timeout: 3000 });
    const hello = z.object({ version: z.string(), proof: z.string() }).parse(await readAll(res));
    return same(hello.proof, proofOf(file.secret, challenge)) ? hello.version : undefined;
  } catch {
    // Nobody there, or somebody else: another program can have taken the port.
    return undefined;
  }
}

/** Whether version `a` is older than `b`: "0.3.0" than "0.10.0". */
export function isOlder(a: string, b: string): boolean {
  const parts = (v: string) => v.split(/[.+-]/).slice(0, 3).map(Number);
  const [x, y] = [parts(a), parts(b)];
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && (x[at] ?? 0) < (y[at] ?? 0);
}

/** The server that runs for this data folder, whatever its version. */
export async function findServer(home: string): Promise<ServerFile | undefined> {
  const file = await readServerFile(home);
  const version = file && (await versionRunning(file));
  return version ? { ...file, version } : undefined;
}

/** Stops a server, and resolves once it is gone. False when none was running. */
export async function stopServer(home: string): Promise<boolean> {
  const running = await findServer(home);
  if (!running) return false;
  await callServer(running, "stop", {});
  // Its process, not only its answers: it still writes what was asked of it before.
  for (let waited = 0; isAlive(running.pid) && waited < 10_000; waited += 50) await pause(50);
  if (await versionRunning(running)) {
    throw new Error(`The server with process ID ${running.pid} did not stop.`);
  }
  return true;
}

/** How long a start may take before its lock is taken for one that a crash left. */
const START = 30_000;

/**
 * Runs `work` in one process at a time. The lock is held while a server
 * starts, never while it runs.
 */
export async function whileStarting<T>(
  home: string,
  work: (stillMine: () => Promise<boolean>) => Promise<T>,
): Promise<T> {
  const path = join(home, "server.lock");
  const mine = `${process.pid} ${randomUUID()}`;
  const holds = () => readFile(path, "utf8").catch(() => "");
  for (;;) {
    try {
      const lock = await open(path, "wx", 0o600);
      await lock.writeFile(mine);
      await lock.close();
      break;
    } catch (error) {
      if (!isCode(error, "EEXIST")) throw error;
      const age = await stat(path).then(
        (s) => Date.now() - s.mtimeMs,
        () => 0,
      );
      const pid = Number.parseInt(await holds(), 10);
      if (age > START || (pid && !isAlive(pid))) await rm(path, { force: true });
      else await pause(50);
    }
  }
  const stillMine = async () => (await holds()) === mine;
  try {
    return await work(stillMine);
  } finally {
    if (await stillMine()) await rm(path, { force: true });
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // It is there, and belongs to somebody else.
    return isCode(error, "EPERM");
  }
}

/**
 * The local server of this data folder, started when none is running, or when
 * the one that runs is older than this program. `program` is the file to start
 * it from.
 */
export async function ensureServer(
  home: string,
  { version, program }: { version: string; program: string },
): Promise<ServerFile> {
  const current = async () => {
    const running = await findServer(home);
    return running && !isOlder(running.version, version) ? running : undefined;
  };
  const already = await current();
  if (already) return already;

  await makeFolder(home);
  const log = await open(logIn(home), "a", 0o600);
  let failed = false;
  try {
    // A process of its own: it outlives the one that starts it, and the agent that started that.
    const server = spawn(process.execPath, [program, "serve"], {
      cwd: home,
      detached: true,
      windowsHide: true,
      stdio: ["ignore", log.fd, log.fd],
    });
    server.on("error", () => {
      failed = true;
    });
    server.on("exit", (code) => {
      failed = code !== 0;
    });
    server.unref();
  } finally {
    await log.close();
  }
  for (let waited = 0; waited < START + 10_000 && !failed; waited += 50) {
    const started = await current();
    if (started) return started;
    await pause(50);
  }
  const said = readFileSync(logIn(home), "utf8").trim().split("\n").at(-1);
  throw new Error(`The local server did not start${said ? `: ${said}` : ""}. See ${logIn(home)}.`);
}
