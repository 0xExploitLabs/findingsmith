import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** 256 random bits, safe in a header and in an address. */
export const newSecret = (): string => randomBytes(32).toString("base64url");

/** Whether two texts are the same, in a time that does not tell how much of them is. */
export function same(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * What only a server that knows the secret can answer to a challenge. A
 * program that took the port of a server that crashed learns nothing from
 * being asked, where it would if the secret were sent to find out.
 */
export const proofOf = (secret: string, challenge: string): string =>
  createHmac("sha256", secret).update(`findingsmith ${challenge}`).digest("base64url");
