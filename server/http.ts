import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { z } from "zod";
import {
  AGENT_HEADER,
  type Hello,
  type LocalCall,
  type LocalEvent,
  TAB_HEADER,
} from "../src/data/localApi";
import { proofOf, tabProofOf } from "../src/data/localProof";
import { NAME_LENGTH, trackAgents } from "./agents";
import { type Caller, createCalls, LIMIT, MB } from "./calls";
import { Unreadable } from "./files";
import * as records from "./records";
import { type Identity, same } from "./secret";
import { openSite } from "./site";
import { Refused, Replaced, type Store } from "./store";

const MINUTE = 60_000;
/** How long a one-time code opens a tab. */
const CODE_LIFE = MINUTE;
/** How long the server stays with no tab and no agent there. */
const IDLE = 30 * MINUTE;
/** Often enough that neither end takes a quiet stream for a dead one. */
const HEARTBEAT = 30_000;

const agentHeader = z.object({
  id: records.id,
  name: z
    .string()
    .min(1)
    .max(2 * NAME_LENGTH),
});

/** An answer that is not the one asked for, in words for whoever asked. */
class Failure extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface LocalServerOptions {
  store: Store;
  /** The folder of the built app. */
  appDir: string;
  identity: Identity;
  version: string;
  /**
   * Resolves once server.json names this server, or to false when it never will.
   * Requests wait for it: who asks before has read what the file said of the last one.
   */
  isNamed?: Promise<boolean>;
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
  identity: { key, run, secret },
  version,
  onStop,
  isNamed = Promise.resolve(true),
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
  const tellAll = (event: LocalEvent) => {
    for (const res of streams.keys()) tell(res, event);
  };
  const agents = trackAgents();

  /** One-time codes, and when each stops working. */
  const codes = new Map<string, number>();
  /** Until then a tab that a code was made for is on its way, unless it has come. */
  let tabExpected = 0;

  function newCode(unlessOpen: boolean): string | null {
    if (unlessOpen && (present().tabs > 0 || now() < tabExpected)) return null;
    const code = randomBytes(24).toString("base64url");
    tabExpected = now() + CODE_LIFE;
    codes.set(code, tabExpected);
    return code;
  }

  const calls = createCalls(store, {
    written: (projectId, by) =>
      tellAll({ kind: "written", projectId, by: by?.kind === "tab" ? by.id : null }),
    step: (by, step) => {
      if (by?.kind !== "agent" || !agents.did(by.agent, step)) return;
      tellAll({ kind: "step", agent: by.agent, step });
    },
    agents: agents.list,
    newCode,
    stop: onStop,
  });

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

  function callerOf({ headers }: IncomingMessage): Caller {
    const tab = headers[TAB_HEADER];
    if (typeof tab === "string") return { kind: "tab", id: tab };
    const agent = headers[AGENT_HEADER];
    if (typeof agent !== "string") return null;
    try {
      return { kind: "agent", agent: agentHeader.parse(JSON.parse(decodeURIComponent(agent))) };
    } catch {
      throw new Failure(400, "The agent is not named as it should be.");
    }
  }

  async function answerCall<K extends LocalCall>(name: K, req: IncomingMessage) {
    const { ask, limit = LIMIT.records, run } = calls[name];
    return run(parse(ask, await readJson(req, limit)), callerOf(req));
  }

  /** Whether a request was sent to this server's own address, by its own page or by no page at all. */
  function isOwn({ headers }: IncomingMessage): boolean {
    const host = headers.host;
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return false;
    return headers.origin === undefined || headers.origin === `http://${host}`;
  }

  const hasSecret = (req: IncomingMessage) =>
    same(req.headers.authorization ?? "", `Bearer ${secret}`);

  function openStream(req: IncomingMessage, res: ServerResponse, query: URLSearchParams) {
    const as = query.get("as") === "tab" ? "tab" : "agent";
    const agentId = as === "agent" ? query.get("id") : null;
    res.writeHead(200, { "content-type": "application/x-ndjson" });
    streams.set(res, as);
    if (as === "tab") tabExpected = 0;
    if (agentId) agents.came(agentId);
    tell(res, { kind: "connected", version });
    req.on("close", () => {
      streams.delete(res);
      lastPresent = now();
      if (agentId && agents.left(agentId)) tellAll({ kind: "left", agentId });
    });
  }

  const isCall = (name: string): name is LocalCall => Object.hasOwn(calls, name);

  async function hello(challenge: string): Promise<Hello> {
    const asked = { port, run, challenge };
    const [byKey, bySecret] = await Promise.all([proofOf(key, asked), proofOf(secret, asked)]);
    return { version, run, byKey, bySecret };
  }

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
      return hello(challenge);
    }
    if (name === "session") {
      needs("POST");
      const { code } = parse(z.object({ code: z.string() }), await readJson(req, 1024));
      const ends = codes.get(code) ?? 0;
      codes.delete(code);
      if (now() >= ends) throw new Failure(401, "This code was used or has expired.");
      return { secret };
    }
    if (name === "key") {
      needs("POST");
      const { proof } = parse(z.object({ proof: z.string() }), await readJson(req, 1024));
      if (!same(proof, await tabProofOf(secret, { port, run }))) {
        throw new Failure(401, "The proof is wrong.");
      }
      return { key };
    }
    if (!hasSecret(req)) throw new Failure(401, "The secret is missing or wrong.");
    if (name === "events") {
      needs("GET");
      openStream(req, res, url.searchParams);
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
    if (error instanceof Replaced) return new Failure(503, error.message);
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
      if (!(await isNamed)) throw new Replaced();
      if (!isOwn(req)) throw new Failure(403, "This server answers this computer only.");
      const address = `http://127.0.0.1:${port}${req.url}`;
      if (!req.url?.startsWith("/") || !URL.canParse(address)) {
        throw new Failure(400, "This is not an address here.");
      }
      const url = new URL(address);
      if (!url.pathname.startsWith("/api/")) {
        if (req.method !== "GET") throw new Failure(405, "Use GET.");
        // The app has one address. Another user's program can listen on what else "localhost" means.
        if (req.headers.host !== `127.0.0.1:${port}`) {
          res.writeHead(302, { location: `http://127.0.0.1:${port}${url.pathname}` }).end();
          return;
        }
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
      streams.clear();
      server.closeIdleConnections();
      const late = setTimeout(() => server.closeAllConnections(), 5000);
      await closed;
      clearTimeout(late);
      await store.settled();
    },
  };
}
