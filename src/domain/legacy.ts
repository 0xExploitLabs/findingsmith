/**
 * Findings saved before the revamp stated where they were in separate fields:
 * HTTP methods, endpoint, parameter, host, port and a free list of others.
 * Reports name the location in one free-form list instead, so these become
 * lines of `assets`.
 */
export interface LegacyLocation {
  /** One method, as the earliest findings stored it. */
  method?: unknown;
  methods?: unknown;
  endpoint?: unknown;
  parameter?: unknown;
  host?: unknown;
  port?: unknown;
  affected?: unknown;
}

/** The methods the old editor offered, in the order it listed them. */
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * The affected-asset lines an old finding's location fields add up to, in
 * this order: the endpoint with its methods and parameter, the host with its
 * port, then each line of the old list. Empty when it had none of them.
 */
export function legacyAssets(raw: LegacyLocation): string[] {
  const named = new Set<unknown>(Array.isArray(raw.methods) ? raw.methods : [raw.method]);
  const methods = METHODS.filter((m) => named.has(m)).join(", ");
  const endpoint = text(raw.endpoint);
  const parameter = text(raw.parameter);
  const host = text(raw.host);
  const port = text(raw.port);
  const lines: string[] = [];

  if (endpoint || methods) {
    const where = [methods, endpoint].filter(Boolean).join(" ");
    lines.push(parameter ? `${where} (${parameter})` : where);
  } else if (parameter) {
    lines.push(`Parameter: ${parameter}`);
  }

  if (host) lines.push(port ? `${host}:${port}` : host);
  else if (port) lines.push(`Port ${port}`);

  lines.push(...text(raw.affected).split("\n"));
  return lines.map((line) => line.trim()).filter(Boolean);
}
