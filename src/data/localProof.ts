/*
 * How the local server and those that talk to it know each other. The data
 * folder has one key, which never leaves this computer's own programs and is
 * never sent to be checked. Two things are made from it: the secret that opens
 * one run of the server, and the server's answer to a challenge.
 *
 * Node.js and the browser both run this. The browser has `crypto.subtle` on
 * https pages and on this computer's own addresses.
 */

const bytes = new TextEncoder();

/** A key or a secret that can still sign, and that nothing can read any more. */
export const lock = (known: string): Promise<CryptoKey> =>
  crypto.subtle.importKey("raw", bytes.encode(known), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);

async function sign(known: string | CryptoKey, text: string): Promise<string> {
  const use = typeof known === "string" ? await lock(known) : known;
  const signed = new Uint8Array(await crypto.subtle.sign("HMAC", use, bytes.encode(text)));
  return btoa(String.fromCharCode(...signed))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** The secret of the run of the server that is named `run`. The next run has another. */
export const secretOf = (key: string, run: string): Promise<string> =>
  sign(key, `findingsmith secret ${run}`);

/**
 * What only a server that knows `known` can answer to a challenge. The port is
 * the one the server listens on: a program on another port that passes the
 * challenge on to the server gets an answer it cannot use.
 */
export const proofOf = (
  known: string | CryptoKey,
  { port, run, challenge }: { port: number; run: string; challenge: string },
): Promise<string> => sign(known, `findingsmith proof ${port} ${run} ${challenge}`);

/** What a tab that knows the secret of a run shows for the key. It is sent only to a server that has proved itself. */
export const tabProofOf = (
  secret: string | CryptoKey,
  { port, run }: { port: number; run: string },
): Promise<string> => sign(secret, `findingsmith tab ${port} ${run}`);

export const newChallenge = (): string => crypto.randomUUID();
