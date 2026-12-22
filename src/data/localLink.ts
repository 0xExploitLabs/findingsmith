import {
  type Answer,
  type Ask,
  type Hello,
  type LocalCall,
  type LocalEvent,
  TAB_HEADER,
} from "./localApi";
import { newChallenge, proofOf, secretOf } from "./localProof";
import { OutOfReach } from "./storage";

/*
 * The one place where a tab checks that it talks to the local server, and
 * talks to it.
 *
 * The server can stop at any moment, and any program on this computer can
 * listen on its port after that. So the server proves itself before it is sent
 * anything: when the page opens, and again after every sign that it went away.
 * Until it has, `ask` rejects and nothing leaves the tab.
 *
 * What a tab knows the server by: the secret of its present run, which this
 * browser keeps for the next page, and once it was let in the data folder's
 * key, which stays in this page's memory. With the key a tab knows the next
 * run of the server and works out its secret. A program that serves a page of
 * its own on the port could read what the browser keeps: by then that secret
 * opens nothing.
 */

/** Where the server is. */
const SERVER = "http://127.0.0.1";
const SECRET = "findingsmith:secret";
/** Names this tab to the server, so that it is not told of its own writes. */
export const TAB = crypto.randomUUID();
/** The most characters a request may carry that outlives its page: browsers allow 64 KB, and one can take 3 bytes. */
const KEEPALIVE = 20_000;
/** How long the server has to prove itself, in milliseconds. */
const PATIENCE = 5000;

/** "gone": the server does not answer. "locked": one does, and this tab cannot tell that it is its own. */
export type LinkStatus = "ok" | "gone" | "locked";

const port = () => Number(location.port || 80);
const at = (path: string) => `${SERVER}:${port()}${path}`;

let key = "";
let secret = "";
/** Read each time: another tab may have been let in since. */
function currentSecret(): string {
  try {
    secret = localStorage.getItem(SECRET) ?? secret;
  } catch {
    // Storage blocked: this tab has the secret until it is reloaded.
  }
  return secret;
}

function keepSecret(next: string): void {
  secret = next;
  try {
    localStorage.setItem(SECRET, next);
  } catch {
    // Storage blocked, as above.
  }
}

const post = (body: string, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body,
});

/** Has the server prove itself, and then learns what this tab does not know yet of its present run. */
async function check(): Promise<LinkStatus> {
  try {
    const challenge = newChallenge();
    const response = await fetch(at(`/api/hello?challenge=${challenge}`), {
      signal: AbortSignal.timeout(PATIENCE),
    });
    const hello: Partial<Hello> = await response.json();
    const { run, byKey, bySecret } = hello;
    if (!run || !byKey || !bySecret) return "gone";
    const asked = { port: port(), run, challenge };
    if (key) {
      if (byKey !== (await proofOf(key, asked))) return "locked";
      keepSecret(await secretOf(key, run));
      return "ok";
    }
    const known = currentSecret();
    if (!known || bySecret !== (await proofOf(known, asked))) return "locked";
    const answer = await fetch(at("/api/key"), post("{}", { authorization: `Bearer ${known}` }));
    if (!answer.ok) return "gone";
    ({ key } = await answer.json());
    return "ok";
  } catch {
    return "gone";
  }
}

/** The server has proved itself, and nothing says that it went away since. */
let isThere = false;

/**
 * Trades the one-time code this page was opened with for the secret, goes on
 * to the place it names, and has the server prove itself. To run before the
 * app reads its address. The page came from this same server a moment ago,
 * which is why it can have the code.
 */
export async function enter(): Promise<void> {
  const [, code, place] = /^#code=([^&]*)&to=(\/.*)$/.exec(location.hash) ?? [];
  if (code) {
    // First, so the code is in neither the history nor a copied address.
    history.replaceState(null, "", `#${place}`);
    try {
      const response = await fetch(at("/api/session"), post(JSON.stringify({ code })));
      // Used or expired: this browser may have been let in before.
      if (response.ok) keepSecret((await response.json()).secret);
    } catch {
      // Not there: the check below finds out.
    }
  }
  // Another tab of this browser was let in, and this one with it.
  window.addEventListener("storage", (e) => {
    if (e.key === SECRET) checkNow();
  });
  isThere = (await check()) === "ok";
  if (!isThere) void lost();
}

let tell = (_status: LinkStatus) => {};
/** Tells how the tab stands with the server, each time it is found out. */
export function onLinkStatus(then: (status: LinkStatus) => void): void {
  tell = then;
}

const returns = new Set<() => void>();
/** Runs `then` each time the server is back after it was away. Returns what stops it. */
export function onReturn(then: () => void): () => void {
  returns.add(then);
  return () => returns.delete(then);
}

let back: Promise<void> | undefined;
/** Ends the pause between two checks. */
let endPause = () => {};
export const checkNow = () => endPause();

/**
 * To call on any sign that the server went away. Sends nothing more until it
 * has proved itself again, and resolves then.
 */
export function lost(): Promise<void> {
  isThere = false;
  back ??= (async () => {
    for (let tries = 0; ; tries++) {
      const status = await check();
      if (status === "ok") break;
      // A server that is only being replaced is back before anyone needs to hear of it.
      if (tries > 1 || status === "locked") tell(status);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, tries < 5 ? 300 : 1000);
        endPause = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    isThere = true;
    back = undefined;
    tell("ok");
    for (const then of returns) then();
  })();
  return back;
}

async function send(path: string, init: RequestInit): Promise<Response> {
  if (!isThere) {
    void lost();
    throw new OutOfReach();
  }
  const headers = {
    ...init.headers,
    authorization: `Bearer ${currentSecret()}`,
    [TAB_HEADER]: TAB,
  };
  let response: Response;
  try {
    response = await fetch(at(path), { ...init, headers });
  } catch {
    void lost();
    throw new OutOfReach();
  }
  // Another run of the server, or one that another has replaced.
  if (response.status === 401 || response.status === 503) {
    void lost();
    throw new OutOfReach();
  }
  return response;
}

/** Asks the server for something. Rejects at once with `OutOfReach` when it is not there. */
export async function ask<K extends LocalCall>(name: K, what: Ask<K>): Promise<Answer<K>> {
  const body = JSON.stringify(what);
  const response = await send(`/api/${name}`, {
    ...post(body),
    // A page on its way out may not live to see a normal request through.
    keepalive: document.visibilityState === "hidden" && body.length < KEEPALIVE,
  });
  let answer: Answer<K> & { error?: string };
  try {
    answer = await response.json();
  } catch {
    void lost();
    throw new OutOfReach();
  }
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

/** Runs `work`, which only reads. While the server is away it waits, and runs it again once it is back. */
export async function onceThere<T>(work: () => Promise<T>): Promise<T> {
  for (;;) {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof OutOfReach)) throw error;
      await back;
    }
  }
}

/** Passes on what the server tells, until the server or the connection ends. */
export async function follow(hear: (event: LocalEvent) => void): Promise<void> {
  // Whoever listened before this tab may have left, and with it the sign that the server went away.
  if ((await check()) !== "ok") return;
  const response = await send("/api/events?as=tab", {});
  const lines = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  if (!response.ok || !lines) return;
  let rest = "";
  for (;;) {
    const { done, value } = await lines.read();
    if (done) return;
    const whole = (rest + value).split("\n");
    rest = whole.pop() ?? "";
    for (const line of whole) if (line) hear(JSON.parse(line));
  }
}
