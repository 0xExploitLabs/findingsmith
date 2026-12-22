import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { type IncomingMessage, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proofOf, tabProofOf } from "../src/data/localProof";
import { createFinding, createProject, newId } from "../src/domain/factories";
import { createLocalServer, type LocalServer } from "./http";
import { openStore, type Store } from "./store";

const KEY = "the-key";
const SECRET = "the-secret";
const HTML = `<!doctype html><html lang="en"><head><script>var theme;</script></head><body></body></html>`;

let folder: string;
let store: Store;
let server: LocalServer;
let port: number;
let now: number;
const stopped = vi.fn();

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "findingsmith-http-"));
  const app = join(folder, "app");
  await mkdir(join(app, "assets"), { recursive: true });
  await mkdir(join(app, "faq"));
  await writeFile(join(app, "index.html"), HTML);
  await writeFile(join(app, "404.html"), "<html><body>Not here</body></html>");
  await writeFile(join(app, "faq", "index.html"), "<html><body>Questions</body></html>");
  await writeFile(join(app, "assets", "app-1a2b.js"), "export {}");
  await writeFile(join(folder, "outside.txt"), "outside the app");
  store = await openStore(join(folder, "home"));
  now = Date.now();
  stopped.mockClear();
  server = await createLocalServer({
    store,
    appDir: app,
    identity: { key: KEY, run: "run-1", secret: SECRET },
    version: "1.2.3",
    now: () => now,
    onStop: stopped,
  });
  port = await server.listen(0);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await server.close();
  await rm(folder, { recursive: true, force: true });
});

interface Sent {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

/** A request with exactly these headers: `fetch` does not let a test choose its Host. */
function send(path: string, { method = "GET", headers = {}, body }: Sent = {}) {
  return new Promise<{ status: number; headers: IncomingMessage["headers"]; text: string }>(
    (resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path, method, headers }, async (res) => {
        let text = "";
        for await (const chunk of res) text += chunk;
        resolve({ status: res.statusCode ?? 0, headers: res.headers, text });
      });
      req.on("error", reject);
      req.end(body);
    },
  );
}

const JSON_TYPE = { "content-type": "application/json" };
const call = (name: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  send(`/api/${name}`, {
    method: "POST",
    headers: { ...JSON_TYPE, authorization: `Bearer ${SECRET}`, ...headers },
    body: JSON.stringify(body),
  });

describe("the secret", () => {
  it.each([
    ["none", undefined],
    ["a wrong one", "Bearer not-the-secret"],
    ["one of the same length", `Bearer ${"x".repeat(SECRET.length)}`],
    ["another scheme", `Basic ${SECRET}`],
  ])("with %s, nothing is read, written or stopped", async (_, authorization) => {
    const project = createProject("Client");
    await store.putProject(project);
    const headers: Record<string, string> = authorization
      ? { ...JSON_TYPE, authorization }
      : JSON_TYPE;
    const body = JSON.stringify({ projectId: project.id });
    for (const name of ["listProjects", "getProject", "deleteProject", "newTab", "stop"]) {
      const answer = await send(`/api/${name}`, { method: "POST", headers, body });
      expect([name, answer.status]).toEqual([name, 401]);
      expect(answer.text).not.toContain("Client");
    }
    expect((await send("/api/events", { headers })).status).toBe(401);
    expect(await store.getProject(project.id)).toEqual(project);
    expect(stopped).not.toHaveBeenCalled();
  });

  it("is never taken from a cookie or the address", async () => {
    const cookie = { ...JSON_TYPE, cookie: `secret=${SECRET}; authorization=Bearer ${SECRET}` };
    const answer = await send(`/api/listProjects?secret=${SECRET}`, {
      method: "POST",
      headers: cookie,
      body: "{}",
    });
    expect(answer.status).toBe(401);
  });

  it("is proved by the server without being sent, in an answer that is no use on another port", async () => {
    const answer = await send("/api/hello?challenge=abc");
    const asked = { port, run: "run-1", challenge: "abc" };
    const hello = JSON.parse(answer.text);
    expect(hello).toEqual({
      version: "1.2.3",
      run: "run-1",
      byKey: await proofOf(KEY, asked),
      bySecret: await proofOf(SECRET, asked),
    });
    expect(hello.byKey).not.toBe(await proofOf(KEY, { ...asked, port: port + 1 }));
    for (const known of [KEY, SECRET]) expect(answer.text).not.toContain(known);
    expect((await send("/api/hello")).status).toBe(400);
  });
});

describe("the address a request was made to", () => {
  it.each([
    "evil.example",
    "evil.example:PORT",
    "127.0.0.1",
    "127.0.0.1:1",
    "127.0.0.1.evil.example:PORT",
    "0.0.0.0:PORT",
    "192.168.1.5:PORT",
  ])("%s is refused, for the page and for the data", async (name) => {
    const host = name.replace("PORT", String(port));
    expect((await send("/", { headers: { host } })).status).toBe(403);
    expect((await call("listProjects", {}, { host })).status).toBe(403);
    const session = { method: "POST", headers: { ...JSON_TYPE, host }, body: '{"code":"x"}' };
    expect((await send("/api/session", session)).status).toBe(403);
  });

  it("is one address for the page: another name of this computer leads to it", async () => {
    const { status, headers } = await send("/faq", { headers: { host: `localhost:${port}` } });
    expect([status, headers.location]).toEqual([302, `http://127.0.0.1:${port}/faq`]);
  });

  it("is this computer's own, by number or by name", async () => {
    for (const name of ["127.0.0.1", "localhost"]) {
      expect((await call("listProjects", {}, { host: `${name}:${port}` })).status).toBe(200);
    }
  });
});

describe("a request made by another website", () => {
  it.each(["https://evil.example", "null", "http://localhost:1", "http://127.0.0.1"])(
    "from %s is refused, even with the secret",
    async (origin) => {
      const answer = await call("listProjects", {}, { origin });
      expect(answer.status).toBe(403);
      expect((await send("/", { headers: { origin } })).status).toBe(403);
    },
  );

  it("is not let through by a preflight, and no answer carries a CORS header", async () => {
    const origin = `http://127.0.0.1:${port}`;
    const answers = [
      await send("/api/listProjects", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
      }),
      await call("listProjects", {}, { origin }),
      await send("/"),
    ];
    expect(answers.map((a) => a.status)).toEqual([403, 200, 200]);
    for (const { headers } of answers) {
      expect(Object.keys(headers).filter((h) => h.startsWith("access-control"))).toEqual([]);
    }
  });

  it("cannot pass as a plain form", async () => {
    expect((await call("listProjects", {}, { "content-type": "text/plain" })).status).toBe(415);
  });
});

describe("the data folder's key", () => {
  const askWith = (proof: unknown) =>
    send("/api/key", { method: "POST", headers: JSON_TYPE, body: JSON.stringify({ proof }) });

  it("is given to a tab that proves it knows the secret, without the secret being sent", async () => {
    const answer = await askWith(await tabProofOf(SECRET, { port, run: "run-1" }));
    expect([answer.status, JSON.parse(answer.text)]).toEqual([200, { key: KEY }]);
  });

  it("is not given for anything else, nor for what the server itself answers to a challenge", async () => {
    const hello = JSON.parse((await send("/api/hello?challenge=abc")).text);
    const wrong = [
      "",
      SECRET,
      hello.bySecret,
      hello.byKey,
      await tabProofOf("not-the-secret", { port, run: "run-1" }),
      await tabProofOf(SECRET, { port, run: "run-0" }),
      await tabProofOf(SECRET, { port: port + 1, run: "run-1" }),
    ];
    for (const proof of wrong) {
      const answer = await askWith(proof);
      expect(answer.status).toBe(401);
      expect(answer.text).not.toContain(KEY);
    }
    expect((await askWith(undefined)).status).toBe(400);
  });
});

describe("a one-time code", () => {
  const spend = (code: string) =>
    send("/api/session", { method: "POST", headers: JSON_TYPE, body: JSON.stringify({ code }) });
  const newCode = async () => JSON.parse((await call("newTab", { unlessOpen: false })).text).code;

  it("gives the secret once", async () => {
    const code = await newCode();
    const first = await spend(code);
    expect([first.status, JSON.parse(first.text)]).toEqual([200, { secret: SECRET }]);
    const second = await spend(code);
    expect(second.status).toBe(401);
    expect(second.text).not.toContain(SECRET);
  });

  it("gives nothing after 60 seconds", async () => {
    const code = await newCode();
    now += 60_001;
    const late = await spend(code);
    expect(late.status).toBe(401);
    expect(late.text).not.toContain(SECRET);
  });

  it("gives nothing when it is made up", async () => {
    await newCode();
    for (const code of ["", "x", "undefined"]) expect((await spend(code)).status).toBe(401);
  });

  it("is not made while a tab is open, or on its way, for an agent that asks", async () => {
    const asked = async () => JSON.parse((await call("newTab", { unlessOpen: true })).text).code;
    expect(await asked()).toEqual(expect.any(String));
    expect(await asked()).toBeNull();
    now += 60_001;
    expect(await asked()).toEqual(expect.any(String));
  });
});

describe("what a request may hold", () => {
  it("an address that is none is refused, and is not taken for a fault of the server", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const address of ["//", "//:x", "/\\\\"]) {
      expect((await send(address)).status).toBeLessThan(500);
    }
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("an image is a PNG or a JPEG, and says so rightly", async () => {
    const project = createProject("Client");
    await store.putProject(project);
    const asset = {
      id: newId(),
      projectId: project.id,
      name: "x",
      width: 1,
      height: 1,
      createdAt: "",
    };
    const put = async (type: string, data: string) =>
      (await call("putAsset", { asset: { ...asset, type, data } })).status;
    expect(await put("image/png", "data:image/png;base64,AAAA")).toBe(200);
    expect(await put("image/svg+xml", "data:image/svg+xml;base64,AAAA")).toBe(400);
    expect(await put("image/svg+xml", "data:image/png;base64,AAAA")).toBe(400);
    expect(await put("image/png", "https://attacker.example/x.png")).toBe(400);
  });

  it("an ID that is not a UUID is refused", async () => {
    for (const projectId of ["../../etc/passwd", "..%2f..", "", 5, null]) {
      expect((await call("getProject", { projectId })).status).toBe(400);
      expect((await call("deleteProject", { projectId })).status).toBe(400);
      expect((await call("addFinding", { projectId, id: newId(), draft: {} })).status).toBe(400);
    }
    expect((await call("getAsset", { id: "../../server" })).status).toBe(400);
  });

  it("is limited in size, and the server goes on", async () => {
    const huge = await call("listAgents", { filler: "x".repeat(17 * 1024 * 1024) }).catch(
      () => null,
    );
    // The answer, or the connection closed before the rest was sent.
    if (huge) expect(huge.status).toBe(413);
    expect((await call("listAgents")).status).toBe(200);
  });

  it("is JSON, for a call that exists", async () => {
    const headers = { ...JSON_TYPE, authorization: `Bearer ${SECRET}` };
    expect((await send("/api/listAgents", { method: "POST", headers, body: "{" })).status).toBe(
      400,
    );
    expect((await call("noSuchCall")).status).toBe(404);
    expect((await call("constructor")).status).toBe(404);
    expect((await send("/api/listAgents", { headers })).status).toBe(405);
  });
});

describe("the page", () => {
  it("is marked as local and may load from and connect to its own address only", async () => {
    const { headers, text } = await send("/");
    expect(text).toContain("<html data-local ");
    const policy = String(headers["content-security-policy"]);
    expect(policy).toContain("default-src 'none'");
    expect(policy).toMatch(/script-src 'self' 'sha256-[^']+' /);
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(policy).not.toMatch(/https?:|\*/);
    expect(headers["cache-control"]).toBe("no-store");
  });

  it("is the app's other files too, and none outside it", async () => {
    expect((await send("/assets/app-1a2b.js")).headers["content-type"]).toContain(
      "text/javascript",
    );
    expect((await send("/faq")).text).toContain("Questions");
    expect((await send("/faq/")).text).toContain("Questions");
    for (const path of [
      "/../outside.txt",
      "/%2e%2e/outside.txt",
      "/..%2foutside.txt",
      "/%",
      "/x",
    ]) {
      const answer = await send(path);
      expect(answer.status).toBe(404);
      expect(answer.text).not.toContain("outside the app");
    }
  });
});

describe("the open stream", () => {
  async function listen(as: "tab" | "agent", id = "") {
    const lines: unknown[] = [];
    const req = request({
      host: "127.0.0.1",
      port,
      path: `/api/events?as=${as}&id=${id}`,
      headers: { authorization: `Bearer ${SECRET}` },
    });
    req.end();
    const res = await new Promise<IncomingMessage>((resolve) => req.on("response", resolve));
    res.on("data", (chunk: Buffer) => {
      for (const line of String(chunk).split("\n")) if (line) lines.push(JSON.parse(line));
    });
    res.on("error", () => {});
    return { lines, end: () => req.destroy() };
  }

  it("tells of every write, and which tab made it", async () => {
    const project = createProject("Live");
    const tab = await listen("tab");
    await call("putProject", { project });
    await call(
      "saveEdits",
      { projectId: project.id, project, findings: [] },
      {
        "x-findingsmith-tab": "tab-1",
      },
    );
    await call("addFinding", { projectId: project.id, id: newId(), draft: { title: "New" } });
    await vi.waitFor(() =>
      expect(tab.lines).toEqual([
        { kind: "connected", version: "1.2.3" },
        { kind: "written", projectId: project.id, by: null },
        { kind: "written", projectId: project.id, by: "tab-1" },
        { kind: "written", projectId: project.id, by: null },
      ]),
    );
    tab.end();
  });

  it("tells what an agent does, before the write that brings it, and when it leaves", async () => {
    const project = createProject("Live");
    const agent = { id: newId(), name: "Zoë 🦊" };
    const as = { "x-findingsmith-agent": encodeURIComponent(JSON.stringify(agent)) };
    const tab = await listen("tab");
    const stream = await listen("agent", agent.id);
    await call("putProject", { project }, as);
    const id = newId();
    await call("addFinding", { projectId: project.id, id, draft: { title: "New" } }, as);
    const section = {
      projectId: project.id,
      ref: "F-001",
      findingId: id,
      title: "Impact",
      text: "Bad.\n",
    };
    await call("writeSection", section, as);

    const at = { projectId: project.id, project: "Live" };
    const written = { kind: "written", projectId: project.id, by: null };
    const last = {
      ...at,
      kind: "section",
      findingId: id,
      ref: "F-001",
      title: "Impact",
      length: 4,
    };
    await vi.waitFor(() =>
      expect(tab.lines).toEqual([
        { kind: "connected", version: "1.2.3" },
        { kind: "step", agent, step: { ...at, kind: "project" } },
        written,
        { kind: "step", agent, step: { ...at, kind: "finding", findingId: id, ref: "F-001" } },
        written,
        { kind: "step", agent, step: last },
        written,
      ]),
    );
    const listed = async () => JSON.parse((await call("listAgents")).text).agents;
    expect(await listed()).toEqual([{ ...agent, last }]);

    stream.end();
    await vi.waitFor(() => expect(tab.lines.at(-1)).toEqual({ kind: "left", agentId: agent.id }));
    expect(await listed()).toEqual([]);
    tab.end();
  });

  it("does not take an agent's word for what it is called", async () => {
    const project = createProject("Live");
    const names = [{ id: "../x", name: "A" }, { id: newId(), name: "x".repeat(200) }, "A", {}];
    for (const agent of names) {
      const as = { "x-findingsmith-agent": encodeURIComponent(JSON.stringify(agent)) };
      expect((await call("putProject", { project }, as)).status).toBe(400);
    }
    expect((await call("putProject", { project }, { "x-findingsmith-agent": "%" })).status).toBe(
      400,
    );
    expect(await store.getProject(project.id)).toBeUndefined();
  });

  it("tells the writer too when its finding was given another number", async () => {
    const project = createProject("Live");
    await store.putProject(project);
    await store.addFinding(project.id, newId(), { title: "Agent's" });
    const tab = await listen("tab");
    const finding = createFinding(project.id, { number: 1 });
    await call(
      "saveEdits",
      { projectId: project.id, project: null, findings: [finding] },
      {
        "x-findingsmith-tab": "tab-1",
      },
    );
    await vi.waitFor(() =>
      expect(tab.lines[1]).toEqual({ kind: "written", projectId: project.id, by: null }),
    );
    tab.end();
  });

  it("does not break a write that is under way when the server stops", async () => {
    const project = createProject("Live");
    await store.putProject(project);
    const tab = await listen("tab");
    const finding = createFinding(project.id, { number: 1 });
    const edits = { projectId: project.id, project: null, findings: [finding] };
    const save = store.saveEdits;
    let closed = Promise.resolve();
    vi.spyOn(store, "saveEdits").mockImplementation(async (e) => {
      closed = server.close();
      return save(e);
    });
    expect((await call("saveEdits", edits)).status).toBe(200);
    await closed;
    expect((await store.listFindings(project.id)).findings).toHaveLength(1);
    tab.end();
  });

  it("keeps the server up while a tab or an agent is there, and 30 minutes longer", async () => {
    const minutes = (n: number) => {
      now += n * 60_000;
      server.checkIdle();
    };
    minutes(29);
    expect(stopped).not.toHaveBeenCalled();
    const agent = await listen("agent");
    minutes(100);
    expect(stopped).not.toHaveBeenCalled();
    agent.end();
    await vi.waitFor(() => expect(server.present()).toEqual({ tabs: 0, agents: 0 }));
    minutes(29);
    expect(stopped).not.toHaveBeenCalled();
    minutes(2);
    expect(stopped).toHaveBeenCalledOnce();
  });
});
