/*
 * How the local server and those that talk to it know each other. The data
 * folder has one key, which never leaves this computer's own programs and is
 * never sent to be checked. Two things are made from it: the secret that opens
 * one run of the server, and the server's answer to a challenge.
 *
 * Node.js and the browser both run this. The browser has `crypto.subtle` on
 * https pages and on this computer's own addresses.
 */

async function sign(key: string, text: string): Promise<string> {
  const bytes = new TextEncoder();
  const algorithm = { name: "HMAC", hash: "SHA-256" };
  const use = await crypto.subtle.importKey("raw", bytes.encode(key), algorithm, false, ["sign"]);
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
  known: string,
  { port, run, challenge }: { port: number; run: string; challenge: string },
): Promise<string> => sign(known, `findingsmith proof ${port} ${run} ${challenge}`);

export const newChallenge = (): string => crypto.randomUUID();
