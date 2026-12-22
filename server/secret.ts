import { randomBytes, timingSafeEqual } from "node:crypto";
import { secretOf } from "../src/data/localProof";

/** 256 random bits, safe in a header and in an address. */
export const newKey = (): string => randomBytes(32).toString("base64url");

/** What one run of the server is known by: see src/data/localProof.ts. */
export interface Identity {
  key: string;
  run: string;
  secret: string;
}

export async function newRun(key: string): Promise<Identity> {
  const run = randomBytes(16).toString("base64url");
  return { key, run, secret: await secretOf(key, run) };
}

/** Whether two texts are the same, in a time that does not tell how much of them is. */
export function same(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}
