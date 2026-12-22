import { createFinding, createProject } from "../../../domain/factories";
import type { Finding, Project } from "../../../domain/types";
import {
  SAMPLE_ASSETS,
  SAMPLE_BODY,
  SAMPLE_FINDINGS,
  SAMPLE_PARTIES,
  SAMPLE_SUMMARY,
  SAMPLE_VECTOR,
  SAMPLE_WEAKNESS,
} from "../sample";

/*
 * The landing page's sample report as a project the app can open: the one the
 * hero's demo runs on and its still frame is drawn from. It lives in memory
 * only. Its ids are fixed, so the demo's script can name what it clicks.
 */

export const DEMO_PROJECT_ID = "demo";
/** The finding the demo opens on: the finished one. */
export const DEMO_FIRST = "f1";
/** The finding the demo's script completes. */
export const DEMO_DRAFT = "f3";

const WRITTEN = "2026-03-20T09:00:00.000Z";

/** What the script adds to the draft, which ends as the sample report prints it. */
export const DRAFT_VECTOR = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N";
export const DRAFT_ASSET = "https://app.example.com/reset";
export const DRAFT_STEP = "The form accepts the old token and sets a new password.";
export const DRAFT_REQUEST = "GET /reset?token=8f3a91c2 HTTP/1.1\nHost: app.example.com";

interface Details {
  cvss: string;
  cwe: string;
  body: string;
}

const section = (title: string, text: string) => `## ${title}\n\n${text}\n`;
const writeUp = (description: string, steps: string[], impact: string, remediation: string) =>
  [
    section("Description", description),
    section("Steps to reproduce", steps.map((step, i) => `${i + 1}. ${step}`).join("\n")),
    section("Impact", impact),
    section("Remediation", remediation),
  ].join("\n");

const DETAILS: Details[] = [
  { cvss: SAMPLE_VECTOR, cwe: SAMPLE_WEAKNESS, body: SAMPLE_BODY },
  {
    cvss: "CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:H/I:H/A:N",
    cwe: "CWE-79",
    body: writeUp(
      "The note on an order is shown to staff without encoding, so HTML typed into it runs in the browser of whoever opens the order.",
      [
        "Sign in as a customer and open any order.",
        "Save the note `<img src=x onerror=alert(document.domain)>`.",
        "Open the order as a support user. The script runs in the staff session.",
      ],
      "A customer can act as the staff member who opens the order: read other customers' orders, change them and issue refunds.",
      "Encode the note for HTML where it is shown, and add a Content Security Policy that blocks inline scripts.",
    ),
  },
  {
    // The draft: rated by hand so far, with its last step, evidence, score and asset still to come.
    cvss: "",
    cwe: "CWE-613",
    body: writeUp(
      "A password reset link stays valid after it has been used, and for as long as the account exists. Anyone who finds an old reset email can take the account over.",
      [
        "Request a password reset for a test account.",
        "Wait two days, then open the link from the email.",
      ],
      "Old mailboxes, mail backups and forwarded messages all become ways into the account, long after the reset was asked for.",
      "Expire reset tokens after 30 minutes, and at once when they are used or a newer one is issued.",
    ),
  },
  {
    cvss: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N",
    cwe: "CWE-639",
    body: writeUp(
      "The invoice API returns any invoice by its number and does not check that it belongs to the signed-in customer.",
      [
        "Sign in as a customer and open one of your invoices.",
        "Lower the number in the address by one.",
        "The invoice of another customer opens, with name, address and order lines.",
      ],
      "Every customer can read every other customer's invoices by counting through the numbers.",
      "Check on the server that the invoice belongs to the account making the request.",
    ),
  },
  {
    cvss: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N",
    cwe: "CWE-614",
    body: writeUp(
      "The session cookie is set without the `Secure` flag, so the browser also sends it over plain HTTP.",
      [
        "Sign in and read the `Set-Cookie` header of the response.",
        "The `session` cookie has `HttpOnly` but not `Secure`.",
      ],
      "Someone on the same network can read the cookie from one unencrypted request and use the session.",
      "Set `Secure` on the session cookie, and send HSTS so the browser never asks over HTTP.",
    ),
  },
  {
    cvss: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    cwe: "CWE-307",
    body: writeUp(
      "The login form accepts any number of wrong passwords for an account, with no delay and no lockout.",
      [
        "Send 500 login requests for one account with different passwords.",
        "Every request is answered in the same time, and the last one still works.",
      ],
      "Weak and reused passwords can be guessed at the speed the server answers.",
      "Slow down repeated failures per account and per address, and alert on bursts.",
    ),
  },
  {
    cvss: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N",
    cwe: "CWE-200",
    body: writeUp(
      "Every response names the web server and its exact version in the `Server` header.",
      ["Request the home page.", "Read the `Server` header: `nginx/1.18.0`."],
      "An attacker learns which published flaws to try first.",
      "Turn off the version in the server's configuration: `server_tokens off;`.",
    ),
  },
];

/** The sample project and its seven findings, as new objects on every call. */
export function sampleProject(): { project: Project; findings: Finding[] } {
  const project: Project = {
    ...createProject(SAMPLE_PARTIES.name),
    id: DEMO_PROJECT_ID,
    client: SAMPLE_PARTIES.client,
    preparedBy: SAMPLE_PARTIES.preparedBy,
    assessors: "R. Okafor, M. Lindqvist",
    reviewedBy: "A. Brandt",
    startDate: "2026-03-02",
    endDate: "2026-03-13",
    reportDate: "2026-03-20",
    approach: "Grey box",
    body: [
      section("Executive summary", SAMPLE_SUMMARY.join("\n\n")),
      section(
        "Scope",
        "| Target | Notes |\n| --- | --- |\n| https://app.example.com | Production web application |",
      ),
      section(
        "Methodology",
        "Testing followed the OWASP Web Security Testing Guide, with a standard user account.",
      ),
    ].join("\n"),
    createdAt: WRITTEN,
    updatedAt: WRITTEN,
  };
  const findings = SAMPLE_FINDINGS.map((sample, i): Finding => {
    const id = `f${i + 1}`;
    const details = DETAILS[i];
    if (!details) throw new Error(`The sample finding ${sample.ref} has no write-up`);
    const draft = id === DEMO_DRAFT;
    return {
      ...createFinding(DEMO_PROJECT_ID, { order: i, number: i + 1 }),
      id,
      title: sample.title,
      status: sample.status,
      ...details,
      manualSeverity: draft ? "Low" : sample.severity,
      assets: draft ? [] : [i === 0 ? (SAMPLE_ASSETS[0] ?? sample.asset) : sample.asset],
      createdAt: WRITTEN,
      updatedAt: WRITTEN,
    };
  });
  return { project, findings };
}
