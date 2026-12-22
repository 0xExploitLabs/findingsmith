import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { z } from "zod";
import {
  type Answer,
  type Ask,
  type LocalCall,
  type LocalEvent,
  TAB_HEADER,
} from "../src/data/localApi";
import { PROPERTIES, SEVERITIES } from "../src/domain/types";
import { Unreadable } from "./files";
import * as records from "./records";
import { proofOf, same } from "./secret";
import { openSite } from "./site";
import { Refused, type Store } from "./store";

const MINUTE = 60_000;
/** How long a one-time code opens a tab. */
const CODE_LIFE = MINUTE;
/** How long the server stays with no tab and no agent there. */
const IDLE = 30 * MINUTE;
/** Often enough that neither end takes a quiet stream for a dead one. */
const HEARTBEAT = 30_000;

const MB = 1024 * 1024;
/** The size limits of a request's body: one record or a few, an image, a whole project with its images. */
const LIMIT = { records: 16 * MB, image: 64 * MB, project: 256 * MB };

/** An answer that is not the one asked for, in words for whoever asked. */
class Failure extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface Handler<K extends LocalCall> {
  ask: z.ZodType<Ask<K>>;
  limit?: number;
  /** `by` is the tab that asks; null for an agent. */
  run(ask: Ask<K>, by: string | null): Promise<Answer<K>>;
}

export interface LocalServerOptions {
  store: Store;
  /** The folder of the built app. */
  appDir: string;
  secret: string;
  version: string;
  /** Asked to stop, by a command or by having been idle. */
  onStop: () => void;
  now?: () => number;
}

export type LocalServer = Awaited<ReturnType<typeof createLocalServer>>;

/**
 * The local server: the app's page, and the calls of `LocalApi` behind the
 * secret. It answers this computer only, and no website but its own page.
 */
export async function createLocalServer({
  store,
  appDir,
  secret,
  version,
  onStop,
  now = Date.now,
}: LocalServerOptions) {
  const page = openSite(appDir);
  let port = 0;

  const streams = new Map<ServerResponse, "tab" | "agent">();
  const present = () => {
    const kinds = [...streams.values()];
    const tabs = kinds.filter((k) => k === "tab").length;
    return { tabs, agents: kinds.length - tabs };
  };
  let lastPresent = now();
  const tell = (res: ServerResponse, event: LocalEvent) => res.write(`${JSON.stringify(event)}\n`);
  const written = (projectId: string, by: string | null) => {
    for (const res of streams.keys()) tell(res, { kind: "written", projectId, by });
  };

  /** One-time codes, and when each stops working. */
  const codes = new Map<string, number>();
  /** Until then a tab that a code was made for is on its way, unless it has come. */
  let tabExpected = 0;

  const inProject = z.object({ projectId: records.id });
  const nothing = z.object({});
  const handlers: { [K in LocalCall]: Handler<K> } = {
    listProjects: { ask: nothing, run: () => store.listProjects() },
    getProject: {
      ask: inProject,
      run: async ({ projectId }) => ({ project: (await store.getProject(projectId)) ?? null }),
    },
    putProject: {
      ask: z.object({ project: records.project }),
      run: async ({ project }, by) => {
        await store.putProject(project);
        written(project.id, by);
        return {};
      },
    },
    putProjectBundle: {
      ask: z.object({
        project: records.project,
        findings: z.array(records.finding),
        assets: z.array(records.asset),
      }),
      limit: LIMIT.project,
      run: async ({ project, findings, assets }, by) => {
        await store.putProjectBundle(project, findings, assets);
        written(project.id, by);
        return {};
      },
    },
    saveEdits: {
      ask: z.object({
        projectId: records.id,
        project: records.project.nullable(),
        findings: z.array(records.finding),
        onlyNewer: z.boolean().optional(),
      }),
      run: async (edits, by) => {
        const { kept, changed } = await store.saveEdits(edits);
        // The tab that wrote reads it again too when it was stored otherwise than it was sent.
        if (kept) written(edits.projectId, changed ? null : by);
        return { kept };
      },
    },
    renameProject: {
      ask: z.object({ projectId: records.id, name: z.string() }),
      run: async ({ projectId, name }, by) => {
        const kept = await store.renameProject(projectId, name);
        if (kept) written(projectId, by);
        return { kept };
      },
    },
    deleteProject: {
      ask: inProject,
      run: async ({ projectId }, by) => {
        await store.deleteProject(projectId);
        written(projectId, by);
        return {};
      },
    },
    listFindings: { ask: inProject, run: ({ projectId }) => store.listFindings(projectId) },
    deleteFindings: {
      ask: z.object({ projectId: records.id, ids: z.array(records.id) }),
      run: async ({ projectId, ids }, by) => {
        await store.deleteFindings(projectId, ids);
        written(projectId, by);
        return {};
      },
    },
    getAsset: {
      ask: z.object({ id: records.id }),
      run: async ({ id }) => ({ asset: await store.getAsset(id) }),
    },
    listAssets: {
      ask: inProject,
      run: async ({ projectId }) => ({ assets: await store.listAssets(projectId) }),
    },
    putAsset: {
      ask: z.object({ asset: records.asset }),
      limit: LIMIT.image,
      run: async ({ asset }) => ({ kept: await store.putAsset(asset) }),
    },
    listLibraryEntries: { ask: nothing, run: () => store.listLibraryEntries() },
    putLibraryEntries: {
      ask: z.object({ entries: z.array(records.libraryEntry) }),
      run: async ({ entries }) => {
        await store.putLibraryEntries(entries);
        return {};
      },
    },
    deleteLibraryEntry: {
      ask: z.object({ id: records.id }),
      run: async ({ id }) => {
        await store.deleteLibraryEntry(id);
        return {};
      },
    },
    addFinding: {
      ask: z.object({
        projectId: records.id,
        id: records.id,
        draft: z.object({
          title: z.string().optional(),
          cvss: z.string().optional(),
          manualSeverity: z.enum(SEVERITIES).optional(),
          cwe: z.string().optional(),
          cve: z.string().optional(),
          assets: z.array(z.string()).optional(),
          properties: z.array(z.enum(PROPERTIES)).optional(),
          body: z.string().optional(),
        }),
      }),
      run: async ({ projectId, id, draft }, by) => {
        const added = await store.addFinding(projectId, id, draft);
        if (added) written(projectId, by);
        return { added };
      },
    },
    newTab: {
      ask: z.object({ unlessOpen: z.boolean() }),
      run: async ({ unlessOpen }) => {
        if (unlessOpen && (present().tabs > 0 || now() < tabExpected)) return { code: null };
        const code = randomBytes(24).toString("base64url");
        tabExpected = now() + CODE_LIFE;
        codes.set(code, tabExpected);
        return { code };
      },
    },
    ping: { ask: nothing, run: async () => ({}) },
    stop: {
      ask: nothing,
      run: async () => {
        onStop();
        return {};
      },
    },
  };

  async function readJson(req: IncomingMessage, limit: number): Promise<unknown> {
    if (req.headers["content-type"]?.split(";")[0]?.trim() !== "application/json") {
      throw new Failure(415, "Send JSON.");
    }
    const tooLarge = new Failure(413, `This is larger than the ${limit / MB} MB allowed.`);
    if (Number(req.headers["content-length"] ?? 0) > limit) throw tooLarge;
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw tooLarge;
      chunks.push(chunk);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new Failure(400, "This is not valid JSON.");
    }
  }

  function parse<T>(shape: z.ZodType<T>, body: unknown): T {
    const read = shape.safeParse(body);
    if (read.success) return read.data;
    const [issue] = read.error.issues;
    throw new Failure(400, `${issue?.path.join(".") || "The request"}: ${issue?.message}.`);
  }

  async function answerCall<K extends LocalCall>(name: K, req: IncomingMessage) {
    const { ask, limit = LIMIT.records, run } = handlers[name];
    const by = req.headers[TAB_HEADER];
    return run(parse(ask, await readJson(req, limit)), typeof by === "string" ? by : null);
  }

  /** Whether a request was sent to this server's own address, by its own page or by no page at all. */
  function isOwn({ headers }: IncomingMessage): boolean {
    const host = headers.host;
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return false;
    return headers.origin === undefined || headers.origin === `http://${host}`;
  }

  const hasSecret = (req: IncomingMessage) =>
    same(req.headers.authorization ?? "", `Bearer ${secret}`);

  function openStream(req: IncomingMessage, res: ServerResponse, as: string | null) {
    res.writeHead(200, { "content-type": "application/x-ndjson" });
    streams.set(res, as === "tab" ? "tab" : "agent");
    if (as === "tab") tabExpected = 0;
    tell(res, { kind: "connected", version });
    req.on("close", () => {
      streams.delete(res);
      lastPresent = now();
    });
  }

  const isCall = (name: string): name is LocalCall => Object.hasOwn(handlers, name);

  /** The answer to a request under /api/, or undefined when it has answered by itself. */
  async function answerApi(url: URL, req: IncomingMessage, res: ServerResponse) {
    const name = url.pathname.slice("/api/".length);
    const needs = (method: string) => {
      if (req.method !== method) throw new Failure(405, `Use ${method}.`);
    };
    if (name === "hello") {
      needs("GET");
      const challenge = url.searchParams.get("challenge");
      if (!challenge) throw new Failure(400, "Send a challenge.");
      return { version, proof: proofOf(secret, challenge) };
    }
    if (name === "session") {
      needs("POST");
      const { code } = parse(z.object({ code: z.string() }), await readJson(req, 1024));
      const ends = codes.get(code) ?? 0;
      codes.delete(code);
      if (now() >= ends) throw new Failure(401, "This code was used or has expired.");
      return { secret };
    }
    if (!hasSecret(req)) throw new Failure(401, "The secret is missing or wrong.");
    if (name === "events") {
      needs("GET");
      openStream(req, res, url.searchParams.get("as"));
      return undefined;
    }
    if (!isCall(name)) throw new Failure(404, "There is no such call.");
    needs("POST");
    return answerCall(name, req);
  }

  function failureOf(error: unknown): Failure {
    if (error instanceof Failure) return error;
    if (error instanceof Refused) return new Failure(400, error.message);
    if (error instanceof Unreadable) return new Failure(422, error.message);
    console.error(error);
    return new Failure(500, error instanceof Error ? error.message : String(error));
  }

  let closing = false;
  function send(res: ServerResponse, status: number, body: object) {
    // A connection kept open for the next request would keep the server from closing.
    if (closing) res.setHeader("connection", "close");
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  }

  const server = createServer(async (req, res) => {
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    res.setHeader("cross-origin-resource-policy", "same-origin");
    res.setHeader("cross-origin-opener-policy", "same-origin");
    // Else a browser looks up the names in the links of a write-up before any is followed.
    res.setHeader("x-dns-prefetch-control", "off");
    try {
      if (!isOwn(req)) throw new Failure(403, "This server answers this computer only.");
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
      if (!url.pathname.startsWith("/api/")) {
        if (req.method !== "GET") throw new Failure(405, "Use GET.");
        const { status, headers, body } = await page(url.pathname);
        res.writeHead(status, headers).end(body);
        return;
      }
      res.setHeader("cache-control", "no-store");
      const answer = await answerApi(url, req, res);
      if (answer) send(res, 200, answer);
    } catch (error) {
      const { status, message } = failureOf(error);
      // What was not read of the request is not waited for.
      if (!req.complete) res.setHeader("connection", "close");
      send(res, status, { error: message });
    }
  });

  const heartbeat = setInterval(() => {
    for (const res of streams.keys()) res.write("\n");
  }, HEARTBEAT);

  function checkIdle(): void {
    if (streams.size > 0) lastPresent = now();
    else if (now() - lastPresent >= IDLE) onStop();
  }
  const idle = setInterval(checkIdle, MINUTE);

  return {
    present,
    checkIdle,

    /** Listens on this computer's own address only. Port 0 takes any free one. Returns the port. */
    listen(wanted: number): Promise<number> {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(wanted, "127.0.0.1", () => {
          server.off("error", reject);
          const address = server.address();
          port = typeof address === "object" && address ? address.port : wanted;
          resolve(port);
        });
      });
    },

    /** Takes no more requests, and resolves once those under way are answered and written. */
    async close(): Promise<void> {
      closing = true;
      clearInterval(heartbeat);
      clearInterval(idle);
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      for (const res of streams.keys()) res.end();
      server.closeIdleConnections();
      const late = setTimeout(() => server.closeAllConnections(), 5000);
      await closed;
      clearTimeout(late);
      await store.settled();
    },
  };
}
