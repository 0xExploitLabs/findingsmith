import { type IDBPDatabase, openDB } from "idb";
import { lock } from "./localProof";

/*
 * What this browser keeps for the next page of the local app: the secret of
 * the server's present run, as a key that a page of this address can sign with
 * and none can read. After the server's next start it opens nothing.
 */

const NAME = "findingsmith-local";
const STORE = "keys";
const RUN = "run";

let opened: Promise<IDBPDatabase> | undefined;
const db = () => {
  opened ??= openDB(NAME, 1, { upgrade: (database) => void database.createObjectStore(STORE) });
  return opened;
};

let channel: BroadcastChannel | undefined;
/** Made when it is first needed: the website loads this file too, and so does the build of its pages. */
const tabs = () => {
  channel ??= new BroadcastChannel(NAME);
  return channel;
};

/** Keeps a secret, and tells the other tabs. Where storage is blocked, a tab has it until it is reloaded. */
export async function keep(secret: string): Promise<void> {
  try {
    await (await db()).put(STORE, await lock(secret), RUN);
    tabs().postMessage(null);
  } catch {
    // Storage blocked.
  }
}

export async function kept(): Promise<CryptoKey | undefined> {
  try {
    return await (await db()).get(STORE, RUN);
  } catch {
    return undefined;
  }
}

/** Another tab of this browser was let in. */
export function onKept(then: () => void): void {
  try {
    tabs().addEventListener("message", then);
  } catch {
    // Storage blocked: this tab looks again every second by itself.
  }
}
