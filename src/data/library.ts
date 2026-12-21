/**
 * The finding library. Every entry carries a CVSS 3.1 vector rather than a
 * bare score, so its severity is computed by the same rule as any finding and
 * cannot drift from its score. `library.test.ts` checks every vector.
 */

export const LIBRARY_CATEGORIES = [
  "Injection",
  "Cross-site scripting",
  "Access control",
  "Authentication",
  "Cryptography",
  "SSRF",
  "Configuration",
  "Information disclosure",
  "Business logic",
  "API",
  "Client-side",
  "Transport security",
  "Infrastructure",
  "Patching",
  "Wireless",
  "Active Directory",
  "Cloud",
  "Mobile",
] as const;

export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** The kind of test a finding comes from: the first level of the library, above its category. */
export const LIBRARY_KINDS = [
  "Web",
  "API",
  "Network",
  "Active Directory",
  "Cloud",
  "Mobile",
] as const;

export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export interface LibraryEntry {
  id: string;
  title: string;
  kind: LibraryKind;
  category: LibraryCategory;
  cwe: string;
  owasp: string;
  vector: string;
  tags: string[];
  description: string;
  impact: string;
  remediation: string;
  references: string;
}

/**
 * The finding document a template starts from, in the order of a blank one.
 * The steps are left for the tester, since only they know where the flaw is
 * and the exact requests.
 */
export function libraryBody(entry: LibraryEntry): string {
  return `## Description

${entry.description.trim()}

## Impact

${entry.impact.trim()}

## Steps to reproduce

1. 

## Remediation

${entry.remediation.trim()}

## References

${entry.references.trim()}
`;
}

const OWASP_TOP10 = {
  A01: "A01:2021 Broken Access Control",
  A02: "A02:2021 Cryptographic Failures",
  A03: "A03:2021 Injection",
  A04: "A04:2021 Insecure Design",
  A05: "A05:2021 Security Misconfiguration",
  A06: "A06:2021 Vulnerable and Outdated Components",
  A07: "A07:2021 Identification and Authentication Failures",
  A08: "A08:2021 Software and Data Integrity Failures",
  A09: "A09:2021 Security Logging and Monitoring Failures",
  A10: "A10:2021 Server-Side Request Forgery",
} as const;

const OWASP_API = {
  API1: "API1:2023 Broken Object Level Authorization",
  API2: "API2:2023 Broken Authentication",
  API3: "API3:2023 Broken Object Property Level Authorization",
  API4: "API4:2023 Unrestricted Resource Consumption",
  API5: "API5:2023 Broken Function Level Authorization",
  API8: "API8:2023 Security Misconfiguration",
} as const;

const apiTop10 = (slug: string, name: string) =>
  `- [OWASP API Security Top 10: ${name}](https://owasp.org/API-Security/editions/2023/en/${slug}/)`;

const cwe = (id: number) => `CWE-${id}`;
const cweLink = (id: number, name: string) =>
  `- [CWE-${id}: ${name}](https://cwe.mitre.org/data/definitions/${id}.html)`;

export const LIBRARY: LibraryEntry[] = [
  // Injection
  {
    id: "sqli",
    title: "SQL injection",
    kind: "Web",
    category: "Injection",
    cwe: cwe(89),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["sql", "database", "union", "blind", "time-based"],
    description:
      "The application builds SQL statements by concatenating user-controlled input into the query text. Input supplied to the affected parameter is interpreted by the database as SQL syntax rather than as a value.\n\nDuring testing, payloads that altered the structure of the query changed the application's response, confirming that the database executes attacker-supplied SQL.",
    impact:
      "An unauthenticated attacker can read any data the application's database account can access, including credentials and personal data. Depending on the database and its privileges, the attacker may also modify or delete records, and in some configurations execute operating system commands on the database server.",
    remediation:
      "- Use parameterised queries (prepared statements) for every database call. Never build SQL by string concatenation.\n- Where an ORM is used, avoid raw query helpers that accept interpolated strings.\n- Validate input against an allow list where the expected format is known, such as numeric IDs or sort columns.\n- Run the application with a least-privilege database account that cannot read unrelated schemas or execute system procedures.",
    references: `${cweLink(89, "Improper Neutralization of Special Elements used in an SQL Command")}\n- [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)`,
  },
  {
    id: "nosqli",
    title: "NoSQL injection",
    kind: "Web",
    category: "Injection",
    cwe: cwe(943),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N",
    tags: ["mongodb", "operator", "nosql", "json"],
    description:
      "The application passes user-supplied JSON structures directly into NoSQL query filters. Query operators such as `$ne`, `$gt` or `$regex` supplied in the request are evaluated by the database instead of being treated as literal values.",
    impact:
      "An attacker can change the logic of database queries to bypass authentication checks, enumerate records or extract data one character at a time using regular-expression operators.",
    remediation:
      "- Reject request values that are objects where a scalar is expected; enforce types with a schema validator.\n- Strip or reject keys beginning with `$` in user input before it reaches a query.\n- Use the driver's typed query builders rather than passing request bodies straight through.",
    references: `${cweLink(943, "Improper Neutralization of Special Elements in Data Query Logic")}\n- [OWASP Web Security Testing Guide: Testing for NoSQL Injection](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/07-Input_Validation_Testing/05.6-Testing_for_NoSQL_Injection/)`,
  },
  {
    id: "cmdi",
    title: "OS command injection",
    kind: "Web",
    category: "Injection",
    cwe: cwe(78),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["rce", "shell", "command", "exec"],
    description:
      "User input is passed to a system shell as part of a command line. Shell metacharacters such as `;`, `|`, `$()` and backticks are not neutralised, so an attacker can append arbitrary commands that run with the privileges of the application process.",
    impact:
      "An attacker gains remote code execution on the server. This typically leads to full compromise of the host, access to secrets and credentials stored on it, and a foothold for moving further into the internal network.",
    remediation:
      "- Avoid invoking a shell. Call the required functionality through a library API, or execute the binary directly with an argument array so no shell parses the input.\n- Where a command must be built, validate input against a strict allow list of expected values.\n- Run the service as a low-privilege user inside a restricted container or sandbox.",
    references: `${cweLink(78, "Improper Neutralization of Special Elements used in an OS Command")}\n- [OWASP OS Command Injection Defense Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html)`,
  },
  {
    id: "ssti",
    title: "Server-side template injection",
    kind: "Web",
    category: "Injection",
    cwe: cwe(1336),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["template", "jinja", "twig", "freemarker", "rce"],
    description:
      "User input is embedded into a server-side template before the template is rendered, rather than being passed to it as data. Template expressions in the input, such as `{{7*7}}`, are evaluated by the template engine.",
    impact:
      "Most template engines expose objects that allow reading files or executing code. An attacker can usually escalate template evaluation to remote code execution on the server.",
    remediation:
      "- Never build templates from user input. Pass user data to fixed templates as context variables.\n- If users must author templates, use a logic-less engine or the engine's sandboxed mode, and keep it patched.\n- Run the rendering service with minimal privileges.",
    references: `${cweLink(1336, "Improper Neutralization of Special Elements Used in a Template Engine")}\n- [PortSwigger: Server-side template injection](https://portswigger.net/web-security/server-side-template-injection)`,
  },
  {
    id: "xxe",
    title: "XML external entity (XXE) injection",
    kind: "Web",
    category: "Injection",
    cwe: cwe(611),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:L",
    tags: ["xml", "dtd", "entity", "file read"],
    description:
      "The application parses XML supplied by the user with a parser that resolves external entities. A document type definition in the request can declare an entity that points to a local file or an internal URL, and the parser fetches it.",
    impact:
      "An attacker can read files from the server, make requests to internal systems (server-side request forgery) and in some parsers cause denial of service through recursive entity expansion.",
    remediation:
      "- Disable DTD processing and external entity resolution in every XML parser the application uses.\n- Prefer simpler data formats such as JSON where XML is not required.\n- Keep XML libraries up to date.",
    references: `${cweLink(611, "Improper Restriction of XML External Entity Reference")}\n- [OWASP XXE Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html)`,
  },
  {
    id: "ldapi",
    title: "LDAP injection",
    kind: "Web",
    category: "Injection",
    cwe: cwe(90),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["ldap", "directory", "filter"],
    description:
      "User input is inserted into LDAP search filters without escaping. Characters such as `*`, `(`, `)` and `|` change the structure of the filter.",
    impact:
      "An attacker can alter directory queries to bypass authentication or enumerate users, groups and attributes stored in the directory.",
    remediation:
      "- Escape all user input with the LDAP filter encoding defined in RFC 4515 before building filters.\n- Use the directory library's filter builder rather than string concatenation.\n- Bind with an account that can read only the attributes the application needs.",
    references: `${cweLink(90, "Improper Neutralization of Special Elements used in an LDAP Query")}\n- [OWASP LDAP Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LDAP_Injection_Prevention_Cheat_Sheet.html)`,
  },

  // Cross-site scripting
  {
    id: "xss-reflected",
    title: "Reflected cross-site scripting",
    kind: "Web",
    category: "Cross-site scripting",
    cwe: cwe(79),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N",
    tags: ["xss", "javascript", "reflected"],
    description:
      "A request parameter is written back into the HTML response without context-appropriate encoding. A crafted link containing script causes that script to run in the victim's browser in the context of the application's origin.",
    impact:
      "An attacker who persuades a user to open a crafted link can act as that user within the application: read data shown to them, perform actions on their behalf and, where session cookies are not `HttpOnly`, steal their session.",
    remediation:
      "- Encode output for the context it is written into (HTML body, attribute, JavaScript, URL). Use a templating engine that encodes by default.\n- Avoid inserting untrusted data into script blocks or event handler attributes.\n- Deploy a strict Content Security Policy that blocks inline script as a second layer of defence.",
    references: `${cweLink(79, "Improper Neutralization of Input During Web Page Generation")}\n- [OWASP Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)`,
  },
  {
    id: "xss-stored",
    title: "Stored cross-site scripting",
    kind: "Web",
    category: "Cross-site scripting",
    cwe: cwe(79),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:H/I:H/A:N",
    tags: ["xss", "persistent", "stored", "javascript"],
    description:
      "Content submitted by one user is stored by the application and later rendered to other users without encoding. Script embedded in the stored content runs in the browser of every user who views it.",
    impact:
      "The payload runs for every visitor of the affected page, including administrators, without any further action by the attacker. This allows mass account takeover, data theft and actions performed with the victims' privileges.",
    remediation:
      "- Encode stored data on output for the context it is rendered in.\n- Where rich text is a feature, sanitise it on input with a maintained HTML sanitiser and an allow list of tags and attributes.\n- Deploy a strict Content Security Policy.",
    references: `${cweLink(79, "Improper Neutralization of Input During Web Page Generation")}\n- [OWASP Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)`,
  },
  {
    id: "xss-dom",
    title: "DOM-based cross-site scripting",
    kind: "Web",
    category: "Cross-site scripting",
    cwe: cwe(79),
    owasp: OWASP_TOP10.A03,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N",
    tags: ["xss", "dom", "client-side", "innerhtml"],
    description:
      "Client-side JavaScript reads attacker-controllable data, such as `location.hash` or `postMessage` data, and passes it to a dangerous sink such as `innerHTML`, `document.write` or `eval` without sanitisation.",
    impact:
      "An attacker can execute script in a victim's browser in the application's origin by sending a crafted link, with the same consequences as reflected cross-site scripting. The payload may never reach the server, so server-side filters do not see it.",
    remediation:
      "- Use safe DOM APIs such as `textContent` and `setAttribute` instead of HTML-parsing sinks.\n- Sanitise any HTML that must be inserted with a maintained sanitiser.\n- Enable Trusted Types through Content Security Policy to block unsafe sinks.",
    references: `${cweLink(79, "Improper Neutralization of Input During Web Page Generation")}\n- [OWASP DOM based XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)`,
  },

  // Access control
  {
    id: "idor",
    title: "Insecure direct object reference",
    kind: "Web",
    category: "Access control",
    cwe: cwe(639),
    owasp: OWASP_TOP10.A01,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N",
    tags: ["idor", "bola", "authorization", "horizontal"],
    description:
      "The application uses an identifier supplied in the request to look up a record but does not check that the record belongs to the authenticated user. Changing the identifier returns another user's data.",
    impact:
      "Any authenticated user can read records belonging to other users by enumerating identifiers, exposing personal or business data across the whole customer base.",
    remediation:
      "- Enforce an ownership or permission check on the server for every object access, derived from the session rather than from request data.\n- Centralise authorisation logic so every endpoint applies it consistently.\n- Random identifiers make enumeration harder but are not a substitute for an authorisation check.",
    references: `${cweLink(639, "Authorization Bypass Through User-Controlled Key")}\n- [OWASP Insecure Direct Object Reference Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html)`,
  },
  {
    id: "privesc-vertical",
    title: "Vertical privilege escalation",
    kind: "Web",
    category: "Access control",
    cwe: cwe(269),
    owasp: OWASP_TOP10.A01,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
    tags: ["admin", "authorization", "role", "privilege"],
    description:
      "Administrative functions are protected only by hiding them in the user interface. The server does not verify the caller's role, so a low-privileged user can call administrative endpoints directly.",
    impact:
      "A low-privileged user can perform administrative actions such as managing users, changing configuration or accessing all data, gaining full control of the application.",
    remediation:
      "- Check the caller's role on the server for every privileged endpoint, denying by default.\n- Apply authorisation in shared middleware rather than per handler.\n- Add automated tests that call every privileged endpoint as a low-privileged user.",
    references: `${cweLink(269, "Improper Privilege Management")}\n- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)`,
  },
  {
    id: "path-traversal",
    title: "Path traversal",
    kind: "Web",
    category: "Access control",
    cwe: cwe(22),
    owasp: OWASP_TOP10.A01,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["lfi", "directory traversal", "file", "../"],
    description:
      "A file name or path taken from the request is used to read a file from disk without being confined to the intended directory. Sequences such as `../` move outside it.",
    impact:
      "An attacker can read arbitrary files that the application process can access, such as configuration files containing credentials, source code and system files.",
    remediation:
      "- Do not use user input in file paths. Map user-facing identifiers to files on the server instead.\n- If a path must be built, resolve it to its canonical form and verify it is inside the intended base directory before opening it.\n- Run the service with file system permissions limited to what it needs.",
    references: `${cweLink(22, "Improper Limitation of a Pathname to a Restricted Directory")}\n- [OWASP: Path Traversal](https://owasp.org/www-community/attacks/Path_Traversal)`,
  },
  {
    id: "cors",
    title: "Permissive cross-origin resource sharing policy",
    kind: "Web",
    category: "Access control",
    cwe: cwe(942),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:N/A:N",
    tags: ["cors", "origin", "credentials"],
    description:
      "The server reflects the value of the request's `Origin` header in `Access-Control-Allow-Origin` and also sends `Access-Control-Allow-Credentials: true`. Any website can therefore make authenticated cross-origin requests to the application and read the responses.",
    impact:
      "If a logged-in user visits a malicious website, that site can read the user's data from the application's API and perform actions on their behalf.",
    remediation:
      "- Allow only a fixed list of trusted origins, compared exactly. Never reflect the request origin.\n- Do not allow the `null` origin.\n- Send `Access-Control-Allow-Credentials` only where cross-origin authenticated access is required.",
    references: `${cweLink(942, "Permissive Cross-domain Security Policy with Untrusted Domains")}\n- [PortSwigger: CORS](https://portswigger.net/web-security/cors)`,
  },
  {
    id: "csrf",
    title: "Cross-site request forgery",
    kind: "Web",
    category: "Access control",
    cwe: cwe(352),
    owasp: OWASP_TOP10.A01,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:H/A:N",
    tags: ["csrf", "xsrf", "samesite", "token"],
    description:
      "State-changing requests are authenticated only by the session cookie, which the browser attaches automatically, and carry no anti-forgery token. Session cookies do not set a restrictive `SameSite` attribute.",
    impact:
      "A malicious website visited by a logged-in user can submit requests to the application on the user's behalf, for example changing their email address or password, leading to account takeover.",
    remediation:
      "- Require a per-session or per-request anti-forgery token on every state-changing request.\n- Set session cookies with `SameSite=Lax` or `Strict`.\n- Require re-authentication for sensitive actions such as changing credentials.",
    references: `${cweLink(352, "Cross-Site Request Forgery")}\n- [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)`,
  },
  {
    id: "open-redirect",
    title: "Open redirect",
    kind: "Web",
    category: "Access control",
    cwe: cwe(601),
    owasp: OWASP_TOP10.A01,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N",
    tags: ["redirect", "phishing", "url"],
    description:
      "The application redirects users to a URL taken from a request parameter without checking that it points to a trusted destination.",
    impact:
      "Attackers can craft links on the application's trusted domain that send users to a malicious site, which makes phishing more convincing. In OAuth flows an open redirect can leak authorisation codes or tokens.",
    remediation:
      "- Redirect only to relative paths, or to destinations on an allow list.\n- Map redirect targets to server-side identifiers instead of accepting URLs.\n- Show an interstitial warning before sending users to an external domain.",
    references: `${cweLink(601, "URL Redirection to Untrusted Site")}\n- [OWASP Unvalidated Redirects and Forwards Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html)`,
  },

  // Authentication and session
  {
    id: "no-lockout",
    title: "No protection against password guessing",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(307),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N",
    tags: ["brute force", "rate limit", "lockout", "credential stuffing"],
    description:
      "The login endpoint accepts an unlimited number of failed attempts for an account and from a single client. No rate limiting, progressive delay, CAPTCHA or account lockout was observed during testing.",
    impact:
      "Attackers can run password guessing and credential stuffing attacks at high speed, which will compromise accounts that use weak or reused passwords.",
    remediation:
      "- Rate limit failed logins per account and per source, with progressive delays.\n- Offer and encourage multi-factor authentication.\n- Check new passwords against lists of breached passwords.\n- Alert on unusual volumes of failed logins.",
    references: `${cweLink(307, "Improper Restriction of Excessive Authentication Attempts")}\n- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)`,
  },
  {
    id: "user-enum",
    title: "Username enumeration",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(204),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["enumeration", "login", "password reset", "registration"],
    description:
      "The login, registration or password reset functions respond differently depending on whether an account exists, through different messages, status codes or response times.",
    impact:
      "An attacker can build a list of valid accounts, which makes password guessing, credential stuffing and targeted phishing more effective.",
    remediation:
      "- Return identical messages, status codes and timing for existing and non-existing accounts.\n- For password reset, always say that an email has been sent if the account exists.\n- Combine with rate limiting on all authentication endpoints.",
    references: `${cweLink(204, "Observable Response Discrepancy")}\n- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)`,
  },
  {
    id: "weak-password-policy",
    title: "Weak password policy",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(521),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:L/A:N",
    tags: ["password", "policy", "length"],
    description:
      "The application accepts very short or commonly used passwords, such as `123456` or `password`, and does not check new passwords against known breached passwords.",
    impact:
      "Users can choose passwords that are guessed quickly, which increases the success rate of password guessing and credential stuffing attacks.",
    remediation:
      "- Require a minimum length of at least 8 characters, preferably more, and allow long passphrases.\n- Reject passwords found in breach corpuses and common password lists.\n- Avoid composition rules and forced periodic changes, which push users toward predictable patterns.",
    references: `${cweLink(521, "Weak Password Requirements")}\n- [NIST SP 800-63B: Memorized secrets](https://pages.nist.gov/800-63-4/sp800-63b.html)`,
  },
  {
    id: "weak-reset-token",
    title: "Weak password reset tokens",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(640),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["password reset", "forgot password", "token", "account takeover", "expiry"],
    description:
      "Password reset tokens are short or predictable, for example derived from a timestamp or the user's details, do not expire or stay valid after use, and are not invalidated when a new token is requested.",
    impact:
      "An attacker who guesses, predicts or later recovers a token from email or logs can set a new password for the account and take it over without knowing the old one.",
    remediation:
      "- Generate tokens of at least 128 bits with a cryptographically secure random generator, and store only a hash of them.\n- Make each token single-use, expire it within minutes to an hour, and invalidate it when a newer one is issued or the password changes.\n- Rate limit reset requests and token attempts per account and per source.\n- Notify the user when a reset is requested and when the password changes.",
    references: `${cweLink(640, "Weak Password Recovery Mechanism for Forgotten Password")}\n- [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)`,
  },
  {
    id: "session-fixation",
    title: "Session fixation",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(384),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:H/A:N",
    tags: ["session", "cookie", "login"],
    description:
      "The session identifier issued before login remains valid after the user authenticates. An identifier planted in the victim's browser therefore becomes an authenticated session that the attacker also knows.",
    impact:
      "An attacker who can set the victim's session identifier can take over the victim's account once they log in.",
    remediation:
      "- Issue a new session identifier on every authentication and privilege change, and invalidate the old one.\n- Do not accept session identifiers from URL parameters.",
    references: `${cweLink(384, "Session Fixation")}\n- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)`,
  },
  {
    id: "session-no-expiry",
    title: "Sessions are not invalidated on logout",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(1465),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:L/A:N",
    tags: ["session", "logout", "timeout", "token"],
    description:
      "Session tokens remain valid on the server after the user logs out, and sessions have no idle or absolute timeout.",
    impact:
      "A token captured from a shared computer, a log file or a proxy can be reused long after the user believes the session has ended.",
    remediation:
      "- Invalidate the session on the server at logout.\n- Apply an idle timeout and an absolute session lifetime suited to the application's risk.\n- For stateless tokens, keep lifetimes short and support revocation.",
    references: `${cweLink(1465, "Improper Session Invalidation after User Logout")}\n- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)`,
  },
  {
    id: "jwt-weak",
    title: "JSON Web Tokens signed with a weak secret",
    kind: "API",
    category: "Authentication",
    cwe: cwe(347),
    owasp: OWASP_API.API2,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["jwt", "hs256", "token", "signature"],
    description:
      "Access tokens are signed with HMAC using a short, guessable secret. The secret was recovered offline from a captured token with a dictionary attack.",
    impact:
      "With the secret, an attacker can forge tokens for any user, including administrators, and fully bypass authentication.",
    remediation:
      "- Rotate the signing key immediately and invalidate existing tokens.\n- Use a randomly generated key of at least 256 bits, stored in a secrets manager, or switch to an asymmetric algorithm such as ES256.\n- Pin the accepted algorithm on the server and reject `none`.",
    references: `${cweLink(347, "Improper Verification of Cryptographic Signature")}\n- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)`,
  },
  {
    id: "default-creds",
    title: "Default credentials",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(1392),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["default password", "admin", "vendor"],
    description:
      "An administrative interface accepts the vendor's documented default username and password.",
    impact:
      "Anyone who knows the product can log in as an administrator and take full control of the system and the data it holds.",
    remediation:
      "- Change all default credentials before deployment and use unique, strong passwords.\n- Restrict administrative interfaces to a management network or VPN.\n- Add a check for default credentials to the deployment process.",
    references: `${cweLink(1392, "Use of Default Credentials")}`,
  },
  {
    id: "mfa-bypass",
    title: "Multi-factor authentication can be bypassed",
    kind: "Web",
    category: "Authentication",
    cwe: cwe(287),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["mfa", "2fa", "otp", "bypass"],
    description:
      "After the password step, the application issues a session that can already reach authenticated pages before the second factor is verified. Skipping the verification request grants access.",
    impact:
      "An attacker who knows or guesses a user's password can access the account without the second factor, removing the protection MFA is meant to provide.",
    remediation:
      "- Track MFA completion as session state and enforce it on every authenticated route.\n- Issue the fully authenticated session only after the second factor succeeds.\n- Rate limit one-time code attempts.",
    references: `${cweLink(287, "Improper Authentication")}\n- [OWASP Multifactor Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html)`,
  },

  // Cryptography
  {
    id: "weak-hashing",
    title: "Passwords stored with a fast hash",
    kind: "Web",
    category: "Cryptography",
    cwe: cwe(916),
    owasp: OWASP_TOP10.A02,
    vector: "CVSS:3.1/AV:N/AC:H/PR:H/UI:N/S:U/C:H/I:N/A:N",
    tags: ["md5", "sha1", "bcrypt", "argon2", "password storage"],
    description:
      "User passwords are stored as unsalted or salted hashes from a fast general-purpose algorithm such as MD5 or SHA-1.",
    impact:
      "If the database is ever exposed, most passwords can be recovered quickly with commodity hardware, and reused passwords put users' other accounts at risk.",
    remediation:
      "- Store passwords with a slow, memory-hard algorithm: Argon2id, scrypt or bcrypt with an appropriate cost.\n- Rehash existing passwords on each user's next successful login.",
    references: `${cweLink(916, "Use of Password Hash With Insufficient Computational Effort")}\n- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)`,
  },
  {
    id: "hardcoded-secret",
    title: "Hard-coded secret in client-side code",
    kind: "Web",
    category: "Cryptography",
    cwe: cwe(798),
    owasp: OWASP_TOP10.A07,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N",
    tags: ["api key", "secret", "javascript", "token"],
    description:
      "A credential for a back-end service is embedded in JavaScript or a mobile application bundle that is delivered to every user.",
    impact:
      "Anyone can extract the credential and use it to call the service directly, with whatever access the credential grants.",
    remediation:
      "- Revoke and rotate the exposed credential.\n- Keep secrets on the server and proxy requests that need them.\n- Add secret scanning to the build pipeline.",
    references: `${cweLink(798, "Use of Hard-coded Credentials")}`,
  },

  // SSRF
  {
    id: "ssrf",
    title: "SSRF",
    kind: "Web",
    category: "SSRF",
    cwe: cwe(918),
    owasp: OWASP_TOP10.A10,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:N/A:N",
    tags: ["ssrf", "metadata", "internal", "url fetch"],
    description:
      "The application fetches a URL supplied by the user from the server side without restricting the destination. Requests can be directed at internal addresses, including the cloud instance metadata service.",
    impact:
      "An attacker can reach internal services that are not exposed to the internet, read cloud credentials from the metadata service and use them to access other cloud resources.",
    remediation:
      "- Fetch only from an allow list of hosts and schemes where possible.\n- Resolve the destination and block private, loopback and link-local ranges, checking again after redirects.\n- Enforce IMDSv2 on cloud instances and restrict egress at the network layer.",
    references: `${cweLink(918, "Server-Side Request Forgery")}\n- [OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)`,
  },

  // Configuration
  {
    id: "debug-mode",
    title: "Debug mode enabled in production",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(489),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["debug", "stack trace", "framework"],
    description:
      "The application runs with its framework's debug mode enabled. Errors produce detailed debug pages showing source code, configuration and environment variables.",
    impact:
      "Attackers learn internal paths, library versions and sometimes secrets, which makes further attacks easier. Some debug consoles also allow code execution.",
    remediation:
      "- Disable debug mode in production through deployment configuration.\n- Return generic error pages and log details on the server.\n- Add a deployment check that fails when debug mode is on.",
    references: `${cweLink(489, "Active Debug Code")}`,
  },
  {
    id: "directory-listing",
    title: "Directory listing enabled",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(548),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["directory", "index", "web server"],
    description:
      "The web server returns an index of files for directories that have no default document.",
    impact:
      "Attackers can browse files that were not meant to be linked, such as backups, logs and configuration files.",
    remediation:
      "- Disable automatic directory indexes in the web server configuration.\n- Remove files from the web root that should not be served.",
    references: `${cweLink(548, "Exposure of Information Through Directory Listing")}`,
  },
  {
    id: "security-headers",
    title: "Missing HTTP security headers",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(693),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:L/A:N",
    tags: ["csp", "x-frame-options", "headers", "hardening"],
    description:
      "Responses do not include headers that enable browser security features, such as `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy` and a framing policy.",
    impact:
      "On its own this is not exploitable, but it removes defence-in-depth controls that would limit the impact of other flaws such as cross-site scripting or clickjacking.",
    remediation:
      "- Set `Content-Security-Policy` with a restrictive policy, including `frame-ancestors`.\n- Set `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.\n- Configure the headers centrally in the web server or framework.",
    references: `${cweLink(693, "Protection Mechanism Failure")}\n- [OWASP HTTP Headers Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)`,
  },
  {
    id: "cookie-flags",
    title: "Session cookie without security attributes",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(614),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N",
    tags: ["cookie", "httponly", "secure", "samesite"],
    description:
      "The session cookie is set without one or more of the `Secure`, `HttpOnly` and `SameSite` attributes.",
    impact:
      "Without `Secure` the cookie can be sent over unencrypted connections; without `HttpOnly` it can be read by injected script; without `SameSite` it is sent on cross-site requests, enabling CSRF.",
    remediation:
      "- Set `Secure`, `HttpOnly` and `SameSite=Lax` (or `Strict`) on all session cookies.\n- Consider the `__Host-` cookie prefix.",
    references: `${cweLink(614, "Sensitive Cookie in HTTPS Session Without 'Secure' Attribute")}`,
  },
  {
    id: "outdated-component",
    title: "Component with known vulnerabilities",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(1104),
    owasp: OWASP_TOP10.A06,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["outdated", "cve", "patch", "library", "version"],
    description:
      "The system runs a version of a software component that is affected by publicly documented vulnerabilities. Replace this paragraph with the component, the version found and the relevant CVE identifiers.",
    impact:
      "Public vulnerabilities often have published exploits. The impact depends on the specific vulnerabilities and ranges up to remote code execution; adjust the CVSS vector to the most severe applicable issue.",
    remediation:
      "- Upgrade the component to a supported version that fixes the listed vulnerabilities.\n- Maintain an inventory of components and subscribe to their security advisories.\n- Add dependency scanning to the build pipeline.",
    references: `${cweLink(1104, "Use of Unmaintained Third Party Components")}`,
  },
  {
    id: "insufficient-logging",
    title: "Security events are not logged",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(778),
    owasp: OWASP_TOP10.A09,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:L/A:N",
    tags: ["logging", "monitoring", "audit", "detection"],
    description:
      "Failed logins, access-control failures and administrative actions are not recorded, or are recorded without the user, time and source needed to investigate them.",
    impact: "Attacks go unnoticed and incidents cannot be reconstructed afterwards.",
    remediation:
      "- Log authentication events, authorisation failures and administrative changes with user, time and source.\n- Forward logs to a central, tamper-resistant store and alert on suspicious patterns.",
    references: `${cweLink(778, "Insufficient Logging")}\n- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)`,
  },

  // Information disclosure
  {
    id: "verbose-errors",
    title: "Verbose error messages",
    kind: "Web",
    category: "Information disclosure",
    cwe: cwe(209),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["stack trace", "error", "exception"],
    description:
      "Malformed requests cause the application to return detailed error messages including stack traces, file paths, query fragments or library versions.",
    impact:
      "The details help attackers map the technology stack and refine attacks such as injection.",
    remediation:
      "- Return generic error messages with a correlation ID and log details on the server.\n- Handle exceptions in one global handler.",
    references: `${cweLink(209, "Generation of Error Message Containing Sensitive Information")}`,
  },
  {
    id: "version-disclosure",
    title: "Software version disclosure",
    kind: "Web",
    category: "Information disclosure",
    cwe: cwe(200),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["banner", "server header", "x-powered-by", "fingerprint"],
    description:
      "Response headers such as `Server` and `X-Powered-By`, or default pages, reveal the exact names and versions of server software.",
    impact:
      "Attackers can quickly match versions to known vulnerabilities. The disclosure itself grants no access.",
    remediation:
      "- Remove or genericise version banners in server and framework configuration.\n- Keep software patched, which matters more than hiding versions.",
    references: `${cweLink(200, "Exposure of Sensitive Information to an Unauthorized Actor")}`,
  },
  {
    id: "exposed-git",
    title: "Source code repository exposed",
    kind: "Web",
    category: "Information disclosure",
    cwe: cwe(527),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["git", ".git", "source code", "backup"],
    description:
      "The `.git` directory is reachable over HTTP in the web root, allowing the repository, including its history, to be downloaded.",
    impact:
      "Attackers obtain the application's source code and any secrets ever committed to it, which often includes credentials and keys.",
    remediation:
      "- Block access to `.git` and other dot-directories in the web server configuration.\n- Deploy build artefacts rather than working copies.\n- Rotate any secrets present in the repository history.",
    references: `${cweLink(527, "Exposure of Version-Control Repository to an Unauthorized Control Sphere")}`,
  },

  // Business logic
  {
    id: "race-condition",
    title: "Race condition in a limited action",
    kind: "Web",
    category: "Business logic",
    cwe: cwe(362),
    owasp: OWASP_TOP10.A04,
    vector: "CVSS:3.1/AV:N/AC:H/PR:L/UI:N/S:U/C:N/I:H/A:N",
    tags: ["race", "toctou", "concurrency", "coupon", "limit"],
    description:
      "An action that should succeed only once, such as redeeming a voucher or withdrawing a balance, checks the limit and then updates state in separate steps. Sending many requests in parallel lets several pass the check before any update is written.",
    impact:
      "An attacker can exceed business limits, for example redeeming a single-use voucher many times or spending more than their balance, causing direct financial loss.",
    remediation:
      "- Perform the check and the update atomically, using database constraints, row locks or conditional updates.\n- Use idempotency keys for sensitive operations.",
    references: `${cweLink(362, "Concurrent Execution using Shared Resource with Improper Synchronization")}`,
  },
  {
    id: "price-tampering",
    title: "Client-controlled price or quantity",
    kind: "Web",
    category: "Business logic",
    cwe: cwe(602),
    owasp: OWASP_TOP10.A04,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:H/A:N",
    tags: ["price", "cart", "checkout", "negative quantity"],
    description:
      "The checkout process trusts the price, discount or quantity values sent by the client. Modified values, including negative quantities, are accepted and charged.",
    impact:
      "Attackers can buy goods or services for less than their price, or generate credits, causing direct financial loss.",
    remediation:
      "- Compute prices, discounts and totals on the server from authoritative data.\n- Validate quantities as positive integers within business limits.",
    references: `${cweLink(602, "Client-Side Enforcement of Server-Side Security")}`,
  },

  // API
  {
    id: "mass-assignment",
    title: "Mass assignment",
    kind: "API",
    category: "API",
    cwe: cwe(915),
    owasp: OWASP_API.API3,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:H/A:N",
    tags: ["api", "mass assignment", "role", "object binding"],
    description:
      "The API binds request bodies directly onto internal objects. Adding properties that the client should not control, such as `role` or `isAdmin`, changes them.",
    impact:
      "Users can modify protected attributes of their own records, including escalating their privileges.",
    remediation:
      "- Bind only an explicit allow list of fields for each endpoint, using dedicated input types.\n- Reject unknown properties.",
    references: `${cweLink(915, "Improperly Controlled Modification of Dynamically-Determined Object Attributes")}\n- [OWASP Mass Assignment Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html)\n${apiTop10("0xa3-broken-object-property-level-authorization", "Broken Object Property Level Authorization")}`,
  },
  {
    id: "excessive-data",
    title: "Excessive data exposure in API responses",
    kind: "API",
    category: "API",
    cwe: cwe(213),
    owasp: OWASP_API.API3,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N",
    tags: ["api", "over-fetching", "pii", "serialization"],
    description:
      "API responses return complete internal objects, including fields the client does not display, such as other users' email addresses, internal flags or hashes. Filtering happens only in the front end.",
    impact:
      "Anyone who inspects the API traffic can read the extra data, which may include personal or security-sensitive information.",
    remediation:
      "- Define response schemas per endpoint and serialise only the fields the client needs.\n- Review responses for sensitive fields in automated tests.",
    references: `${cweLink(213, "Exposure of Sensitive Information Due to Incompatible Policies")}\n${apiTop10("0xa3-broken-object-property-level-authorization", "Broken Object Property Level Authorization")}`,
  },
  {
    id: "no-rate-limit",
    title: "No rate limiting on resource-intensive endpoints",
    kind: "API",
    category: "API",
    cwe: cwe(770),
    owasp: OWASP_API.API4,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:L",
    tags: ["rate limit", "dos", "throttling", "cost"],
    description:
      "Endpoints that are expensive to serve, such as search, export or messaging, accept unlimited requests from a single client.",
    impact:
      "An attacker can degrade service for other users, run up infrastructure or third-party costs (for example SMS or email sending) and scrape data at scale.",
    remediation:
      "- Apply rate limits per user and per source address, stricter on expensive operations.\n- Enforce pagination limits and request size limits.",
    references: `${cweLink(770, "Allocation of Resources Without Limits or Throttling")}\n${apiTop10("0xa4-unrestricted-resource-consumption", "Unrestricted Resource Consumption")}`,
  },

  // Client-side
  {
    id: "clickjacking",
    title: "Clickjacking",
    kind: "Web",
    category: "Client-side",
    cwe: cwe(1021),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:L/A:N",
    tags: ["framing", "ui redress", "x-frame-options"],
    description:
      "Pages that perform sensitive actions can be embedded in a frame on another origin, because the application sends neither `X-Frame-Options` nor a `frame-ancestors` directive.",
    impact:
      "An attacker can overlay the framed page with a decoy and trick users into clicking buttons that perform actions in the application.",
    remediation:
      "- Send `Content-Security-Policy: frame-ancestors 'none'` (or `'self'`), and `X-Frame-Options: DENY` for older browsers.",
    references: `${cweLink(1021, "Improper Restriction of Rendered UI Layers or Frames")}`,
  },

  // Transport security
  {
    id: "no-hsts",
    title: "HTTP Strict Transport Security not enforced",
    kind: "Web",
    category: "Transport security",
    cwe: cwe(319),
    owasp: OWASP_TOP10.A02,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:L/A:N",
    tags: ["hsts", "tls", "downgrade", "ssl stripping"],
    description:
      "The site does not send the `Strict-Transport-Security` header, so browsers will make an initial plain HTTP request when users type the address or follow an HTTP link.",
    impact:
      "An attacker on the network path can intercept that first request and keep the user on an unencrypted connection (SSL stripping), exposing credentials and session data.",
    remediation:
      "- Send `Strict-Transport-Security: max-age=31536000; includeSubDomains` on all HTTPS responses.\n- Once all subdomains support HTTPS, consider HSTS preloading.",
    references: `${cweLink(319, "Cleartext Transmission of Sensitive Information")}\n- [OWASP HTTP Strict Transport Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Strict_Transport_Security_Cheat_Sheet.html)`,
  },
  {
    id: "weak-tls",
    title: "Deprecated TLS protocols or weak cipher suites",
    kind: "Web",
    category: "Transport security",
    cwe: cwe(327),
    owasp: OWASP_TOP10.A02,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["tls 1.0", "tls 1.1", "cipher", "ssl"],
    description:
      "The service accepts TLS 1.0 or 1.1, or negotiates cipher suites without forward secrecy or with weak algorithms such as 3DES or RC4.",
    impact:
      "Connections from clients that negotiate the weak options are easier to attack, which weakens the confidentiality of traffic in transit.",
    remediation:
      "- Support only TLS 1.2 and 1.3.\n- Allow only AEAD cipher suites with forward secrecy.\n- Use a current configuration generator, such as Mozilla's, as a baseline.",
    references: `${cweLink(327, "Use of a Broken or Risky Cryptographic Algorithm")}\n- [Mozilla Server Side TLS](https://wiki.mozilla.org/Security/Server_Side_TLS)`,
  },
  {
    id: "expired-cert",
    title: "Invalid or expired TLS certificate",
    kind: "Web",
    category: "Transport security",
    cwe: cwe(295),
    owasp: OWASP_TOP10.A02,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:H/A:N",
    tags: ["certificate", "expired", "self-signed", "tls"],
    description:
      "The service presents a certificate that is expired, self-signed or issued for a different host name, so browsers show a security warning.",
    impact:
      "Users learn to click through certificate warnings, which makes a real man-in-the-middle attack indistinguishable from normal operation.",
    remediation:
      "- Install a valid certificate from a trusted authority for every host name served.\n- Automate renewal, for example with ACME, and monitor expiry dates.",
    references: `${cweLink(295, "Improper Certificate Validation")}`,
  },

  // Infrastructure
  {
    id: "exposed-admin-service",
    title: "Management service exposed to the internet",
    kind: "Network",
    category: "Infrastructure",
    cwe: cwe(284),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["rdp", "ssh", "database", "port", "firewall"],
    description:
      "A management or database service, such as RDP, SSH, a database port or an administrative web console, is reachable from the internet.",
    impact:
      "The service is exposed to continuous password guessing and to any future vulnerability in it. Compromise gives direct access to the host or its data.",
    remediation:
      "- Restrict management services to a VPN or a bastion host with firewall rules.\n- Require strong authentication and keep the services patched.",
    references: `${cweLink(284, "Improper Access Control")}`,
  },

  // Web
  {
    id: "request-smuggling",
    title: "HTTP request smuggling",
    kind: "Web",
    category: "Injection",
    cwe: cwe(444),
    owasp: OWASP_TOP10.A04,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["smuggling", "desync", "cl.te", "te.cl", "content-length", "transfer-encoding"],
    description:
      "The front-end proxy or load balancer and the back-end server disagree on where one HTTP request ends and the next begins, because they handle the `Content-Length` and `Transfer-Encoding` headers differently. A request can carry a hidden second request that the back end treats as the start of the next user's request.",
    impact:
      "An attacker can prepend content to other users' requests. This can be used to capture their requests, including session cookies, to bypass access controls enforced at the front end, and to serve harmful responses such as cross-site scripting to other users.",
    remediation:
      "- Use HTTP/2 end to end between the front end and the back end, and avoid downgrading requests to HTTP/1.1.\n- Configure the front end to normalise ambiguous requests, and reject requests that carry both `Content-Length` and `Transfer-Encoding` or malformed versions of either.\n- Configure back-end servers to close the connection on an ambiguous request rather than reuse it.\n- Keep proxies and servers up to date, since many parsing differences are fixed as vendor bugs.",
    references: `${cweLink(444, "Inconsistent Interpretation of HTTP Requests")}\n- [PortSwigger: HTTP request smuggling](https://portswigger.net/web-security/request-smuggling)\n- [RFC 9112, section 6.3: Message body length](https://www.rfc-editor.org/rfc/rfc9112#section-6.3)`,
  },
  {
    id: "cache-poisoning",
    title: "Web cache poisoning",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(349),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:C/C:L/I:L/A:L",
    tags: ["cache", "unkeyed header", "x-forwarded-host", "cdn", "poisoning"],
    description:
      "A cache stores responses that are influenced by request input it does not include in the cache key, such as the `X-Forwarded-Host` header or an unkeyed query parameter. A response generated for one crafted request is stored and served to every user who requests the same page.",
    impact:
      "An attacker can make the cache serve a harmful response to every visitor of the affected page, for example one that loads a script from the attacker's domain or redirects users, without interacting with the victims. A poisoned error response can also make the page unavailable.",
    remediation:
      "- Do not let unkeyed input change the response: ignore or strip headers such as `X-Forwarded-Host` unless the application needs them.\n- Where a header must influence the response, add it to the cache key or mark the response as not cacheable.\n- Cache only static content where possible, and do not cache error responses.\n- Review the caching configuration of the CDN and of any framework cache together, since each may key requests differently.",
    references: `${cweLink(349, "Acceptance of Extraneous Untrusted Data With Trusted Data")}\n- [PortSwigger: Web cache poisoning](https://portswigger.net/web-security/web-cache-poisoning)`,
  },
  {
    id: "insecure-deserialisation",
    title: "Insecure deserialisation",
    kind: "Web",
    category: "Injection",
    cwe: cwe(502),
    owasp: OWASP_TOP10.A08,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["deserialization", "deserialisation", "gadget", "java", "php", "pickle", "rce"],
    description:
      "The application deserialises data it receives from the client, such as a cookie, hidden field or API parameter, using a native serialisation format. The format lets the data choose which classes are created, so a crafted object can trigger code in classes the application already loads.",
    impact:
      "An unauthenticated attacker can execute arbitrary code on the server by sending a crafted serialised object, which typically leads to full compromise of the host and its data.",
    remediation:
      "- Do not deserialise untrusted data with native formats. Exchange data in a format that carries no types, such as JSON, and map it onto known classes.\n- Where native deserialisation cannot be removed, sign the data with a server-side key and verify the signature before deserialising.\n- Restrict deserialisation to an allow list of expected classes.\n- Keep libraries up to date to remove known gadget chains, and run the service with least privilege.",
    references: `${cweLink(502, "Deserialization of Untrusted Data")}\n- [OWASP Deserialization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html)`,
  },
  {
    id: "file-upload-rce",
    title: "Unrestricted file upload leading to code execution",
    kind: "Web",
    category: "Injection",
    cwe: cwe(434),
    owasp: OWASP_TOP10.A04,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
    tags: ["upload", "file upload", "web shell", "extension", "rce"],
    description:
      "The file upload function does not restrict the type of file accepted, and stores uploaded files inside the web root where the server executes them. A file with a server-side script extension, such as `.php`, `.jsp` or `.aspx`, runs as code when it is requested.",
    impact:
      "Any user who can upload files can execute arbitrary commands on the web server, which leads to full compromise of the host, its data and the credentials stored on it.",
    remediation:
      "- Store uploaded files outside the web root, or in separate storage that cannot execute them, and serve them through a handler that sets a safe content type.\n- Allow only the file extensions the feature needs, check that the content matches, and generate the stored file name on the server.\n- Disable script execution in any directory that holds uploads.\n- Limit file size, and scan uploads where the risk justifies it.",
    references: `${cweLink(434, "Unrestricted Upload of File with Dangerous Type")}\n- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)`,
  },
  {
    id: "subdomain-takeover",
    title: "Subdomain takeover",
    kind: "Web",
    category: "Configuration",
    cwe: cwe(672),
    owasp: OWASP_TOP10.A05,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N",
    tags: ["subdomain", "takeover", "dangling dns", "cname", "dns"],
    description:
      "A DNS record for a subdomain still points to an external resource, such as a cloud storage bucket, hosting platform or CDN endpoint, that has been deleted. Anyone can claim that resource name with the provider and serve their own content on the organisation's subdomain.",
    impact:
      "An attacker can host content on a trusted subdomain to run convincing phishing, read or set cookies scoped to the parent domain, and get past controls such as CORS allow lists or content security policies that trust the organisation's subdomains.",
    remediation:
      "- Remove the dangling DNS record, or reclaim the resource it points to.\n- Delete DNS records before deprovisioning the resources they point to, as part of the decommissioning process.\n- Monitor DNS zones regularly for records that point to unclaimed resources.",
    references: `${cweLink(672, "Operation on a Resource after Expiration or Release")}\n- [OWASP Web Security Testing Guide: Test for Subdomain Takeover](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/02-Configuration_and_Deployment_Management_Testing/10-Test_for_Subdomain_Takeover/)\n- [Microsoft: Prevent dangling DNS entries and avoid subdomain takeover](https://learn.microsoft.com/en-us/azure/security/fundamentals/subdomain-takeover)`,
  },

  // API
  {
    id: "bola",
    title: "Broken object level authorisation",
    kind: "API",
    category: "API",
    cwe: cwe(639),
    owasp: OWASP_API.API1,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N",
    tags: ["bola", "idor", "api", "authorization", "object id"],
    description:
      "API endpoints accept an object identifier in the path, query or body, such as `/api/orders/{id}`, and return or change the object without checking that it belongs to the caller. Replacing the identifier with that of another user's object succeeds.",
    impact:
      "Any authenticated user can read other users' records by changing identifiers, and modify them through endpoints that write, exposing data across every customer of the API.",
    remediation:
      "- Check on every request that the caller may access the object, using the identity from the session or token rather than any value in the request.\n- Implement the check once, in a shared authorisation layer every endpoint uses, and cover it with tests that call each endpoint as a second user.\n- Use random, unpredictable identifiers as an extra layer, not as the control.",
    references: `${cweLink(639, "Authorization Bypass Through User-Controlled Key")}\n${apiTop10("0xa1-broken-object-level-authorization", "Broken Object Level Authorization")}`,
  },
  {
    id: "bfla",
    title: "Broken function level authorisation",
    kind: "API",
    category: "API",
    cwe: cwe(862),
    owasp: OWASP_API.API5,
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N",
    tags: ["bfla", "api", "admin", "authorization", "privilege escalation"],
    description:
      "Administrative or privileged API operations check that the caller is authenticated but not that they hold the required role. A regular user who calls these endpoints directly, or changes the HTTP method on an endpoint they can reach, has the operation performed.",
    impact:
      "Any authenticated user can perform administrative actions, such as listing or changing other accounts, changing roles or altering configuration, and so take over the application.",
    remediation:
      "- Deny by default: require an explicit role or permission check on every operation, enforced on the server.\n- Group administrative operations under routes that share one authorisation check.\n- Test each endpoint and method with a low-privileged account as part of the build.",
    references: `${cweLink(862, "Missing Authorization")}\n${apiTop10("0xa5-broken-function-level-authorization", "Broken Function Level Authorization")}`,
  },
  {
    id: "jwt-unverified",
    title: "JSON Web Token signatures are not verified",
    kind: "API",
    category: "API",
    cwe: cwe(347),
    owasp: OWASP_API.API2,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["jwt", "alg none", "signature", "token", "forgery"],
    description:
      "The API accepts JSON Web Tokens whose signature is missing, invalid or made with the `none` algorithm. A token with a changed claim, such as the user ID or role, is accepted without a valid signature.",
    impact:
      "An attacker can forge tokens for any user, including administrators, and fully bypass authentication.",
    remediation:
      "- Verify the signature of every token with a maintained library, using an algorithm and key fixed on the server, never the algorithm named in the token header.\n- Reject tokens with the `none` algorithm, a missing signature, or an unexpected issuer, audience or expiry.\n- Use a function that verifies the token, not a helper that only decodes it.",
    references: `${cweLink(347, "Improper Verification of Cryptographic Signature")}\n${apiTop10("0xa2-broken-authentication", "Broken Authentication")}\n- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)`,
  },
  {
    id: "graphql-introspection",
    title: "GraphQL introspection enabled",
    kind: "API",
    category: "API",
    cwe: cwe(200),
    owasp: OWASP_API.API8,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["graphql", "introspection", "schema", "__schema"],
    description:
      "The production GraphQL endpoint answers introspection queries and returns its full schema: every query, mutation, type and field, including ones the client application never uses.",
    impact:
      "An attacker gets a complete map of the API, including administrative or deprecated operations and sensitive fields, which makes authorisation and injection flaws much faster to find.",
    remediation:
      "- Disable introspection in production, or restrict it to authenticated developers.\n- Disable field suggestions in error messages, which reveal the schema even with introspection off.\n- Do not rely on a hidden schema: enforce authorisation in every resolver.",
    references: `${cweLink(200, "Exposure of Sensitive Information to an Unauthorized Actor")}\n- [OWASP GraphQL Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html)`,
  },
  {
    id: "token-in-url",
    title: "Tokens or API keys sent in the URL",
    kind: "API",
    category: "API",
    cwe: cwe(598),
    owasp: OWASP_API.API2,
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:L/A:N",
    tags: ["token", "api key", "query string", "url", "referer", "logs"],
    description:
      "The API accepts session tokens, access tokens or API keys as URL query parameters, such as `?access_token=` or `?api_key=`. URLs are recorded in many places that do not treat them as secrets.",
    impact:
      "Tokens end up in web server, proxy and load balancer logs and in browser history, and can be sent to third parties in the `Referer` header. Anyone with access to these can reuse a token to act as its owner until it expires.",
    remediation:
      "- Accept credentials only in the `Authorization` header or a secure cookie, and reject them in the query string.\n- Rotate keys that have been sent in URLs, and purge them from logs where possible.\n- Keep token lifetimes short.",
    references: `${cweLink(598, "Use of HTTP Request With Sensitive Query String")}\n- [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)`,
  },

  // Network
  {
    id: "unsupported-os",
    title: "Unsupported operating system",
    kind: "Network",
    category: "Patching",
    cwe: cwe(1104),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["end of life", "eol", "unsupported", "legacy", "windows", "linux"],
    description:
      "Hosts run an operating system version that has reached the end of its vendor support. The vendor no longer publishes security updates for it.",
    impact:
      "Vulnerabilities found after the end of support are never fixed, so the hosts stay exposed to publicly known exploits, often including remote code execution. A compromised host is a foothold into the rest of the network.",
    remediation:
      "- Upgrade or replace the hosts with a supported operating system version.\n- Until then, isolate them on a restricted network segment that allows only the connections they need, and plan their replacement.\n- Record support end dates in the asset inventory, so upgrades are planned before support ends.",
    references: `${cweLink(1104, "Use of Unmaintained Third Party Components")}\n- [Microsoft Lifecycle](https://learn.microsoft.com/en-us/lifecycle/)`,
  },
  {
    id: "missing-patches",
    title: "Missing security updates",
    kind: "Network",
    category: "Patching",
    cwe: cwe(1395),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["patch", "update", "cve", "outdated", "vulnerability", "hotfix"],
    description:
      "Hosts are missing security updates published by the vendor for the operating system or installed software. The updates fix publicly known vulnerabilities, some of them with public exploits.",
    impact:
      "An attacker who can reach the hosts can use public exploits for the unpatched vulnerabilities, which depending on the update can lead to remote code execution, privilege escalation or denial of service.",
    remediation:
      "- Apply the missing updates, starting with those for vulnerabilities known to be exploited and those on internet-facing or critical systems.\n- Run a patch management process with deadlines set by severity, and verify deployment with regular vulnerability scans.\n- Enable automatic updates where the system allows it.",
    references: `${cweLink(1395, "Dependency on Vulnerable Third-Party Component")}\n- [NIST SP 800-40 Rev. 4: Guide to Enterprise Patch Management Planning](https://csrc.nist.gov/pubs/sp/800/40/r4/final)\n- [CISA Known Exploited Vulnerabilities Catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog)`,
  },
  {
    id: "network-default-creds",
    title: "Default credentials on a network device",
    kind: "Network",
    category: "Infrastructure",
    cwe: cwe(1392),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["default password", "network device", "switch", "router", "printer", "ups", "camera"],
    description:
      "A network device, such as a switch, router, printer, UPS or camera, accepts the manufacturer's default username and password on its management interface.",
    impact:
      "Anyone on the network can log in as an administrator, change the device's configuration, intercept or redirect traffic passing through it, or use it as a foothold. Stored configuration often contains further credentials.",
    remediation:
      "- Change default credentials on every device before it is connected, using unique strong passwords kept in a password manager.\n- Restrict management interfaces to a dedicated management network.\n- Check for default credentials when devices are deployed and in regular scans.",
    references: `${cweLink(1392, "Use of Default Credentials")}\n- [CISA: How manufacturers can protect customers by eliminating default passwords](https://www.cisa.gov/resources-tools/resources/secure-design-alert-how-manufacturers-can-protect-customers-eliminating-default-passwords)`,
  },
  {
    id: "snmp-default-community",
    title: "SNMP accepts default community strings",
    kind: "Network",
    category: "Infrastructure",
    cwe: cwe(1392),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["snmp", "community string", "public", "private", "udp 161"],
    description:
      "Devices answer SNMP version 1 or 2c requests that use a default or easily guessed community string, such as `public` or `private`. The community string acts as a password, and these versions send it in cleartext.",
    impact:
      "An attacker can read device information such as configuration, interfaces, routing tables, running processes and user accounts, which helps them map the network and find further targets. Where a write community is accepted, they can also change the device's configuration.",
    remediation:
      "- Disable SNMP where it is not used.\n- Use SNMPv3 with authentication and encryption, and remove v1 and v2c access.\n- Where v2c must remain, use long random community strings, grant read-only access and accept requests only from the monitoring servers.",
    references: `${cweLink(1392, "Use of Default Credentials")}\n- [CISA: Reducing the Risk of SNMP Abuse](https://www.cisa.gov/news-events/alerts/2017/06/05/reducing-risk-snmp-abuse)`,
  },
  {
    id: "cleartext-protocols",
    title: "Cleartext protocols in use",
    kind: "Network",
    category: "Transport security",
    cwe: cwe(319),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:L/A:N",
    tags: ["telnet", "ftp", "http", "cleartext", "plaintext", "sniffing"],
    description:
      "Services such as Telnet, FTP, HTTP, or LDAP and database protocols without TLS are in use, and send credentials and data across the network unencrypted.",
    impact:
      "An attacker who can observe traffic on the network path, for example after poisoning name resolution or ARP on a shared segment, can capture credentials and data and reuse the credentials to log in.",
    remediation:
      "- Replace cleartext protocols with encrypted ones: SSH instead of Telnet, SFTP or FTPS instead of FTP, HTTPS instead of HTTP, and TLS for LDAP and database connections.\n- Disable the cleartext services once the replacements are in use.\n- Change any credentials that have been sent in cleartext.",
    references: `${cweLink(319, "Cleartext Transmission of Sensitive Information")}\n- [OWASP Transport Layer Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html)`,
  },
  {
    id: "weak-ssh",
    title: "Weak SSH configuration",
    kind: "Network",
    category: "Transport security",
    cwe: cwe(327),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["ssh", "cipher", "kex", "cbc", "sha1", "mac"],
    description:
      "SSH servers offer outdated key exchange, cipher or MAC algorithms, such as `diffie-hellman-group1-sha1`, CBC-mode ciphers or `hmac-sha1`.",
    impact:
      "Connections that negotiate the weak algorithms are easier to attack, which weakens the confidentiality and integrity of administrative sessions. Exploiting this requires a position on the network path.",
    remediation:
      "- Allow only current algorithms, such as curve25519 key exchange, AES-GCM or ChaCha20-Poly1305 ciphers and SHA-2 encrypt-then-MAC algorithms.\n- Keep the SSH server up to date, since newer versions disable weak algorithms by default.\n- Use key-based authentication and disable direct root login.",
    references: `${cweLink(327, "Use of a Broken or Risky Cryptographic Algorithm")}\n- [Mozilla OpenSSH guidelines](https://infosec.mozilla.org/guidelines/openssh)`,
  },
  {
    id: "ipmi-hash",
    title: "IPMI 2.0 password hash disclosure",
    kind: "Network",
    category: "Infrastructure",
    cwe: cwe(522),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["ipmi", "bmc", "rakp", "ilo", "idrac", "udp 623", "hash"],
    description:
      "Baseboard management controllers answer IPMI 2.0 on UDP port 623. The protocol's RAKP authentication sends a salted hash of a user's password to any client that names a valid user, before the client has authenticated. This is a flaw in the IPMI 2.0 specification, so no update fixes it.",
    impact:
      "An attacker can retrieve the hash for the administrator account and crack it offline. The password gives full control of the server through its management controller, including its console, power and boot media, independent of the operating system.",
    remediation:
      "- Disable IPMI over LAN on controllers that do not need it, and manage them over HTTPS instead.\n- Place all management controllers on an isolated management network reachable only by administrators.\n- Use long, unique random passwords for every controller account, so captured hashes cannot be cracked.",
    references: `${cweLink(522, "Insufficiently Protected Credentials")}\n- [CISA: Risks of Using the Intelligent Platform Management Interface (IPMI)](https://www.cisa.gov/news-events/alerts/2013/07/26/risks-using-intelligent-platform-management-interface-ipmi)\n- [NVD: CVE-2013-4786](https://nvd.nist.gov/vuln/detail/CVE-2013-4786)`,
  },
  {
    id: "open-shares",
    title: "Open NFS or SMB shares",
    kind: "Network",
    category: "Infrastructure",
    cwe: cwe(732),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["smb", "nfs", "share", "anonymous", "guest", "exports"],
    description:
      "NFS exports or SMB shares can be listed and read without authentication, and contain sensitive files such as backups, scripts, configuration files and documents. NFS exports open to any host trust whatever user ID the client claims.",
    impact:
      "An attacker on the network can read the files, which commonly include passwords, keys and personal or business data. Where shares are writable, they can also change files that other users or systems open or run.",
    remediation:
      "- Remove anonymous and guest access, and grant share and file permissions only to the groups that need them.\n- Restrict NFS exports to named hosts, squash root access, and use Kerberos authentication where possible.\n- Remove credentials and other sensitive files from shares, and review share permissions regularly.",
    references: `${cweLink(732, "Incorrect Permission Assignment for Critical Resource")}\n- [MITRE ATT&CK: Data from Network Shared Drive (T1039)](https://attack.mitre.org/techniques/T1039/)`,
  },
  {
    id: "unauthenticated-service",
    title: "Service accessible without authentication",
    kind: "Network",
    category: "Infrastructure",
    cwe: cwe(306),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: [
      "no auth",
      "unauthenticated",
      "database",
      "redis",
      "mongodb",
      "elasticsearch",
      "docker api",
    ],
    description:
      "A database, cache, message queue or management API, such as Redis, MongoDB, Elasticsearch or a container engine API, accepts connections and commands from the network without any authentication.",
    impact:
      "Anyone who can reach the service can read and change all of its data. Many such services can also write files or run commands, which leads to compromise of the host.",
    remediation:
      "- Enable authentication on the service, with strong unique credentials or certificates.\n- Bind the service to localhost or an internal interface, and accept connections only from the hosts that use it.\n- Enable encryption in transit where the service supports it.",
    references: `${cweLink(306, "Missing Authentication for Critical Functionality")}`,
  },
  {
    id: "no-segmentation",
    title: "Insufficient network segmentation",
    kind: "Network",
    category: "Infrastructure",
    cwe: cwe(653),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:C/C:L/I:L/A:N",
    tags: ["segmentation", "flat network", "vlan", "firewall", "lateral movement"],
    description:
      "Workstations, servers, management interfaces and sensitive systems share a flat network, or the filtering between them allows far more than the services each needs. From the network position provided for testing, sensitive systems and administrative services were directly reachable.",
    impact:
      "An attacker who compromises any device on the network, such as a workstation through phishing, can reach and attack every other system directly. A single compromise can therefore spread quickly to critical servers and data.",
    remediation:
      "- Divide the network into zones by function and sensitivity, for example users, servers, management and production or payment systems.\n- Filter traffic between zones to the services each needs, and deny everything else by default.\n- Allow administrative access only from dedicated management hosts, and test the filtering regularly.",
    references: `${cweLink(653, "Improper Isolation or Compartmentalization")}\n- [CISA: Layering network security through segmentation](https://www.cisa.gov/resources-tools/resources/layering-network-security-through-segmentation-infographic)`,
  },
  {
    id: "wifi-weak-encryption",
    title: "Wireless network uses deprecated encryption",
    kind: "Network",
    category: "Wireless",
    cwe: cwe(327),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N",
    tags: ["wifi", "wireless", "wep", "wpa", "tkip"],
    description:
      "A wireless network is protected with WEP, or with WPA using TKIP. Both have known cryptographic weaknesses and are deprecated.",
    impact:
      "An attacker within radio range, which can extend outside the building, can recover a WEP key within minutes, or decrypt and inject some traffic on TKIP networks, to read traffic and join the network.",
    remediation:
      "- Move the network to WPA3, or to WPA2 with AES (CCMP) only, and disable WEP and TKIP.\n- Replace devices that cannot support WPA2 with AES.\n- Use WPA2 or WPA3 Enterprise with individual credentials for networks that reach internal systems.",
    references: `${cweLink(327, "Use of a Broken or Risky Cryptographic Algorithm")}\n- [NIST SP 800-153: Guidelines for Securing Wireless Local Area Networks](https://csrc.nist.gov/pubs/sp/800/153/final)`,
  },
  {
    id: "wifi-weak-psk",
    title: "Weak wireless pre-shared key",
    kind: "Network",
    category: "Wireless",
    cwe: cwe(1391),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N",
    tags: ["wifi", "wireless", "psk", "wpa2-psk", "handshake", "passphrase"],
    description:
      "A WPA2-Personal wireless network is protected by a short or guessable pre-shared key. A captured connection handshake lets an attacker test guesses offline, and the key was recovered this way during testing.",
    impact:
      "Anyone within radio range who recovers the key can join the network and reach the systems on it, and can decrypt the traffic of other clients whose handshakes they capture. Because the key is shared, every past user and visitor also knows it.",
    remediation:
      "- Use WPA2 or WPA3 Enterprise with individual credentials for networks that reach internal systems.\n- Where a pre-shared key must be used, set a random passphrase of at least 20 characters, prefer WPA3-Personal, and change the key when staff leave.\n- Place guest and device networks on segments that cannot reach internal systems.",
    references: `${cweLink(1391, "Use of Weak Credentials")}\n- [NIST SP 800-153: Guidelines for Securing Wireless Local Area Networks](https://csrc.nist.gov/pubs/sp/800/153/final)`,
  },

  // Active Directory
  {
    id: "smb-signing",
    title: "SMB signing not required",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(294),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["smb", "signing", "ntlm relay", "relay", "active directory", "windows"],
    description: "Hosts on the internal network do not require SMB message signing.",
    impact:
      "An attacker on the internal network can relay captured NTLM authentication to these hosts and execute commands as the relayed user, a common path to domain compromise.",
    remediation:
      "- Require SMB signing on all servers and workstations through Group Policy.\n- Disable NTLM where possible, and LLMNR and NBT-NS, which are used to capture authentication.",
    references: `${cweLink(294, "Authentication Bypass by Capture-replay")}\n- [Microsoft: Overview of Server Message Block signing](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/overview-server-message-block-signing)`,
  },
  {
    id: "llmnr-poisoning",
    title: "LLMNR and NBT-NS poisoning",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(923),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["llmnr", "nbt-ns", "netbios", "mdns", "poisoning", "responder", "ntlm", "relay"],
    description:
      "Hosts fall back to Link-Local Multicast Name Resolution (LLMNR) and NetBIOS Name Service (NBT-NS) when DNS cannot resolve a name. Both protocols send the request to the whole local network and trust any host that answers.",
    impact:
      "An attacker on the same network segment can answer these requests and make the victim authenticate to them, capturing NTLMv2 password hashes to crack offline or relaying the authentication to other hosts. This is a common first step towards domain compromise.",
    remediation:
      '- Disable LLMNR through Group Policy with the "Turn off multicast name resolution" setting.\n- Disable NetBIOS over TCP/IP on every network interface, through DHCP options or configuration management.\n- Require SMB and LDAP signing, which stop captured authentication being relayed, and enforce strong passwords so captured hashes cannot be cracked.',
    references: `${cweLink(923, "Improper Restriction of Communication Channel to Intended Endpoints")}\n- [MITRE ATT&CK: LLMNR/NBT-NS Poisoning and SMB Relay (T1557.001)](https://attack.mitre.org/techniques/T1557/001/)`,
  },
  {
    id: "ipv6-dns-takeover",
    title: "DNS takeover through rogue DHCPv6",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(923),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["ipv6", "dhcpv6", "mitm6", "dns", "wpad", "relay"],
    description:
      "Windows hosts have IPv6 enabled and ask for configuration over DHCPv6, but the network neither provides nor protects DHCPv6. Windows prefers IPv6, so any host on the segment that answers can become the victims' DNS server.",
    impact:
      "An attacker on the same network segment can answer DHCPv6 requests and redirect the name lookups of hosts on it. This lets them capture or relay authentication, for example to LDAP or AD CS, which commonly leads to compromise of hosts or the domain.",
    remediation:
      "- Block rogue DHCPv6 and router advertisements on the network switches (DHCPv6 Guard and RA Guard).\n- Where IPv6 is not used, block inbound DHCPv6 and router advertisements in the Windows firewall through Group Policy.\n- Require LDAP signing and channel binding and SMB signing, which stop captured authentication being relayed.",
    references: `${cweLink(923, "Improper Restriction of Communication Channel to Intended Endpoints")}\n- [MITRE ATT&CK: DHCP Spoofing (T1557.003)](https://attack.mitre.org/techniques/T1557/003/)`,
  },
  {
    id: "ldap-signing",
    title: "LDAP signing and channel binding not enforced",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(294),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["ldap", "ldaps", "signing", "channel binding", "ntlm relay", "relay"],
    description:
      "Domain controllers do not require LDAP signing and do not enforce channel binding for LDAP over TLS, so they accept NTLM authentication relayed from another connection.",
    impact:
      "An attacker who captures or coerces authentication from a user or computer, for example through name resolution poisoning, can relay it to LDAP and change Active Directory objects as that account. This is commonly used to grant rights, add computer accounts or configure delegation, leading to compromise of hosts or the domain.",
    remediation:
      '- Require LDAP signing on domain controllers with the "Domain controller: LDAP server signing requirements" policy.\n- Set LDAP channel binding to "Always" on domain controllers.\n- Before enforcing, find clients that bind without signing in the domain controller event logs, and reduce NTLM use overall.',
    references: `${cweLink(294, "Authentication Bypass by Capture-replay")}\n- [Microsoft: LDAP channel binding and LDAP signing requirements for Windows](https://support.microsoft.com/en-us/topic/2020-2023-and-2024-ldap-channel-binding-and-ldap-signing-requirements-for-windows-kb4520412-ef185fb8-00f7-167d-744c-f299a66fc00a)`,
  },
  {
    id: "ntlmv1",
    title: "NTLMv1 authentication allowed",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(327),
    owasp: "",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["ntlmv1", "ntlm", "lm", "lmcompatibilitylevel", "net-ntlmv1"],
    description:
      "The LAN Manager authentication level on domain controllers or hosts allows NTLMv1 or LM responses. NTLMv1 uses DES-based cryptography weak enough that a captured response can be turned back into the account's NTLM hash.",
    impact:
      "An attacker who captures or coerces NTLMv1 authentication, including from a domain controller's computer account, can recover the NTLM hash and authenticate as that account. For a domain controller, this allows them to replicate every password hash in the domain.",
    remediation:
      '- Set "Network security: LAN Manager authentication level" to "Send NTLMv2 response only. Refuse LM & NTLM" on domain controllers and all hosts.\n- Audit NTLMv1 use in the domain controller event logs first, and update or replace systems that still need it.\n- Reduce NTLM use overall in favour of Kerberos.',
    references: `${cweLink(327, "Use of a Broken or Risky Cryptographic Algorithm")}\n- [Microsoft: Network security: LAN Manager authentication level](https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/network-security-lan-manager-authentication-level)`,
  },
  {
    id: "null-session",
    title: "Anonymous enumeration through null sessions",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(306),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["null session", "anonymous", "smb", "rpc", "ipc$", "rid cycling", "enumeration"],
    description:
      "Domain controllers or other Windows hosts accept anonymous (null) SMB sessions and answer RPC queries over them. Without credentials, it is possible to list domain users, groups, shares or the password policy.",
    impact:
      "An attacker with network access but no account can build a full list of domain users and learn the lockout policy, which makes password spraying effective and helps them target privileged accounts.",
    remediation:
      '- Restrict anonymous access through Group Policy: enable "Network access: Do not allow anonymous enumeration of SAM accounts and shares" and "Network access: Restrict anonymous access to Named Pipes and Shares", and disable "Network access: Allow anonymous SID/Name translation".\n- Remove Anonymous Logon and Everyone from the Pre-Windows 2000 Compatible Access group.\n- Repeat the anonymous queries to confirm the change.',
    references: `${cweLink(306, "Missing Authentication for Critical Functionality")}\n- [Microsoft: Network access: Do not allow anonymous enumeration of SAM accounts and shares](https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/network-access-do-not-allow-anonymous-enumeration-of-sam-accounts-and-shares)`,
  },
  {
    id: "ad-password-policy",
    title: "Weak domain password policy",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(521),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:L/A:N",
    tags: ["password policy", "domain", "minimum length", "spraying", "fine-grained"],
    description:
      "The domain password policy allows short passwords, such as a minimum of 7 or 8 characters, and does not block common or breached passwords. Passwords like `Summer2024!` meet its complexity rules but are guessed quickly.",
    impact:
      "Attackers can find valid domain passwords by trying a few common passwords against every account (password spraying), which stays under the lockout threshold. Weak passwords also make captured hashes and Kerberos tickets quick to crack.",
    remediation:
      "- Require a minimum length of at least 14 characters, and more for privileged and service accounts, using fine-grained password policies where needed.\n- Block common, breached and organisation-specific passwords, for example with Microsoft Entra Password Protection for Active Directory.\n- Require multi-factor authentication for remote access and privileged accounts.",
    references: `${cweLink(521, "Weak Password Requirements")}\n- [NIST SP 800-63B: Memorized secrets](https://pages.nist.gov/800-63-4/sp800-63b.html)\n- [Microsoft: Enforce on-premises Microsoft Entra Password Protection](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-password-ban-bad-on-premises)`,
  },
  {
    id: "kerberoast",
    title: "Kerberoastable service accounts with weak passwords",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(521),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
    tags: ["kerberoast", "spn", "service account", "tgs", "kerberos", "rc4"],
    description:
      "Any domain user can request a Kerberos service ticket for a user account that has a service principal name (SPN). Part of the ticket is encrypted with a key derived from the account's password, so the password can be guessed offline. The passwords of one or more such accounts were recovered this way during testing.",
    impact:
      "Any domain user can obtain the passwords of the affected service accounts without triggering account lockout. Service accounts are often highly privileged, sometimes domain administrators, so this commonly leads to compromise of the servers they run on or of the whole domain.",
    remediation:
      "- Replace user-based service accounts with group managed service accounts (gMSA), whose long random passwords are rotated automatically.\n- Where a user account must hold an SPN, give it a random password of at least 25 characters and rotate it.\n- Remove SPNs that are no longer used, and remove unnecessary privileges from service accounts.\n- Disable RC4 for Kerberos, so tickets use AES, which is much slower to crack.",
    references: `${cweLink(521, "Weak Password Requirements")}\n- [MITRE ATT&CK: Kerberoasting (T1558.003)](https://attack.mitre.org/techniques/T1558/003/)\n- [Microsoft: Group Managed Service Accounts overview](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/group-managed-service-accounts-overview)`,
  },
  {
    id: "asrep-roast",
    title: "Accounts without Kerberos pre-authentication (AS-REP roasting)",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(1390),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N",
    tags: ["as-rep", "asrep", "kerberos", "pre-authentication", "dontreqpreauth"],
    description:
      'Domain accounts have Kerberos pre-authentication disabled ("Do not require Kerberos preauthentication"). Anyone who knows the account name can request authentication data for it from a domain controller without credentials, and part of the reply is encrypted with a key derived from the account\'s password.',
    impact:
      "An attacker can guess the passwords of the affected accounts offline, without any credentials of their own and without triggering lockout. A recovered password gives the attacker that account's access to the domain.",
    remediation:
      "- Enable Kerberos pre-authentication on every account, unless a documented legacy system requires otherwise.\n- Where it must stay disabled, give the account a long random password and only the privileges it needs.\n- Review accounts with this setting regularly.",
    references: `${cweLink(1390, "Weak Authentication")}\n- [MITRE ATT&CK: AS-REP Roasting (T1558.004)](https://attack.mitre.org/techniques/T1558/004/)`,
  },
  {
    id: "gpp-passwords",
    title: "Passwords in SYSVOL or file shares",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(522),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
    tags: [
      "sysvol",
      "gpp",
      "cpassword",
      "group policy preferences",
      "netlogon",
      "scripts",
      "shares",
    ],
    description:
      "Passwords are stored in files every domain user can read: Group Policy Preferences files in SYSVOL with a `cpassword` attribute, logon scripts in NETLOGON, or scripts and configuration files on file shares. Group Policy Preferences passwords are encrypted with a key Microsoft has published, so they are effectively cleartext.",
    impact:
      "Any domain user can read the passwords. They commonly belong to local administrator or service accounts, which gives administrative access to many hosts and often a path to domain compromise.",
    remediation:
      "- Remove the passwords from SYSVOL, scripts and shares, and change every exposed password, since copies may already have been taken.\n- Install the MS14-025 update, which stops new passwords being saved in Group Policy Preferences, and delete existing preference items that hold them.\n- Use Windows LAPS for local administrator passwords and group managed service accounts for services.",
    references: `${cweLink(522, "Insufficiently Protected Credentials")}\n- [Microsoft Security Bulletin MS14-025](https://learn.microsoft.com/en-us/security-updates/securitybulletins/2014/ms14-025)\n- [MITRE ATT&CK: Group Policy Preferences (T1552.006)](https://attack.mitre.org/techniques/T1552/006/)`,
  },
  {
    id: "local-admin-reuse",
    title: "Local administrator password reused across hosts",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(1391),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H",
    tags: ["local admin", "laps", "pass the hash", "password reuse", "lateral movement"],
    description:
      "The built-in local administrator account, or another local administrative account, has the same password on many workstations or servers. The NTLM hash of that password works on every host that shares it.",
    impact:
      "An attacker with administrative access to one host can extract the hash and log in as administrator to every other host with the same password, without cracking it (pass the hash). One compromised workstation becomes control of large parts of the network.",
    remediation:
      '- Deploy Windows LAPS, so every host has a unique, random local administrator password that is rotated automatically.\n- Stop local accounts logging on over the network by assigning "Deny access to this computer from the network" to the Local account group.\n- Disable the built-in administrator account where it is not needed.',
    references: `${cweLink(1391, "Use of Weak Credentials")}\n- [Microsoft: Windows LAPS overview](https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-overview)`,
  },
  {
    id: "lsass-credentials",
    title: "Credentials in LSASS memory readable by local administrators",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(522),
    owasp: "",
    vector: "CVSS:3.1/AV:L/AC:L/PR:H/UI:N/S:C/C:H/I:H/A:N",
    tags: ["lsass", "credential dumping", "credential guard", "runasppl", "wdigest", "mimikatz"],
    description:
      "Windows hosts run without LSA protection or Credential Guard. Any local administrator can read the memory of the LSASS process, which holds the NTLM hashes, Kerberos tickets and sometimes cleartext passwords of users who have logged on.",
    impact:
      "An attacker with administrative access to one host can collect the credentials of every user and service that has logged on to it, including administrators, and reuse them on other hosts. This is one of the main ways a single compromised host leads to domain compromise.",
    remediation:
      "- Enable Credential Guard where the hardware supports it, and LSA protection (RunAsPPL) on all hosts.\n- Disable WDigest authentication, so cleartext passwords are not kept in memory.\n- Limit where privileged accounts log on and add them to the Protected Users group, so their credentials are not left on less trusted hosts.\n- Enable the Microsoft Defender attack surface reduction rule that blocks credential stealing from LSASS.",
    references: `${cweLink(522, "Insufficiently Protected Credentials")}\n- [Microsoft: Configure added LSA protection](https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/configuring-additional-lsa-protection)\n- [MITRE ATT&CK: LSASS Memory (T1003.001)](https://attack.mitre.org/techniques/T1003/001/)`,
  },
  {
    id: "unconstrained-delegation",
    title: "Unconstrained Kerberos delegation",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(250),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:H/UI:N/S:C/C:H/I:H/A:H",
    tags: ["delegation", "unconstrained", "kerberos", "tgt", "coercion", "printerbug"],
    description:
      "Computer or user accounts other than domain controllers are trusted for unconstrained delegation. Any user who authenticates to such a host leaves a copy of their Kerberos ticket-granting ticket in its memory, which the host can use to act as that user anywhere in the domain.",
    impact:
      "An attacker with administrative access to one of these hosts can extract the tickets of every user who connects to it. By forcing a domain controller to authenticate to the host, which any domain user can usually do, they can obtain the domain controller's ticket and compromise the whole domain.",
    remediation:
      '- Remove unconstrained delegation from every account that is not a domain controller, and use constrained or resource-based constrained delegation where delegation is needed.\n- Mark privileged accounts as "Account is sensitive and cannot be delegated" and add them to the Protected Users group.\n- Disable the Print Spooler service on domain controllers and servers that do not need it, which removes a common way to force authentication.',
    references: `${cweLink(250, "Execution with Unnecessary Privileges")}\n- [Microsoft: Kerberos constrained delegation overview](https://learn.microsoft.com/en-us/windows-server/security/kerberos/kerberos-constrained-delegation-overview)\n- [Microsoft: Protected Users security group](https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/protected-users-security-group)`,
  },
  {
    id: "adcs-esc1",
    title: "Certificate template allows impersonation (AD CS ESC1)",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(863),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
    tags: ["adcs", "ad cs", "esc1", "certificate template", "pki", "san"],
    description:
      "An Active Directory Certificate Services template lets low-privileged users, such as Domain Users, enrol; lets the requester supply the subject, including the subject alternative name; and issues certificates valid for client authentication, without manager approval. A user can therefore request a certificate in the name of any other account.",
    impact:
      "Any domain user can obtain a certificate for a domain administrator and authenticate as that account, compromising the whole domain. The certificate stays valid until it expires or is revoked, even if the account's password changes.",
    remediation:
      '- Switch the template\'s subject name setting from "Supply in the request" to "Build from this Active Directory information".\n- Restrict enrolment rights on the template to the groups that need it, and require CA certificate manager approval where a requester-supplied subject must remain.\n- Revoke certificates already issued from the template that name a different account from the requester.\n- Audit all certificate templates and CA settings regularly for the other known misconfigurations.',
    references: `${cweLink(863, "Incorrect Authorization")}\n- [SpecterOps: Certified Pre-Owned](https://specterops.io/wp-content/uploads/sites/3/2022/06/Certified_Pre-Owned.pdf)\n- [MITRE ATT&CK: Steal or Forge Authentication Certificates (T1649)](https://attack.mitre.org/techniques/T1649/)`,
  },
  {
    id: "adcs-esc8",
    title: "NTLM relay to AD CS web enrolment (ESC8)",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(294),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
    tags: [
      "adcs",
      "ad cs",
      "esc8",
      "web enrollment",
      "certsrv",
      "ntlm relay",
      "petitpotam",
      "coercion",
    ],
    description:
      "The Active Directory Certificate Services web enrolment pages or enrolment web services accept NTLM authentication over HTTP, or over HTTPS without Extended Protection for Authentication. Authentication relayed from another connection is accepted, and a certificate is issued to the relayed account.",
    impact:
      "An attacker who makes a domain controller authenticate to them, which any domain user can usually do, can relay that authentication to the enrolment service and obtain a certificate for the domain controller. With it they can authenticate as the domain controller and compromise the whole domain.",
    remediation:
      "- Remove the web enrolment roles if they are not needed.\n- Otherwise require HTTPS, enable Extended Protection for Authentication and disable NTLM on the enrolment endpoints, as described in KB5005413.\n- Restrict NTLM on domain controllers, and install the updates that close known ways to force authentication.",
    references: `${cweLink(294, "Authentication Bypass by Capture-replay")}\n- [Microsoft KB5005413: Mitigating NTLM relay attacks on AD CS](https://support.microsoft.com/en-us/topic/kb5005413-mitigating-ntlm-relay-attacks-on-active-directory-certificate-services-ad-cs-3612b773-4043-4aa9-b23d-b87910cd3429)\n- [SpecterOps: Certified Pre-Owned](https://specterops.io/wp-content/uploads/sites/3/2022/06/Certified_Pre-Owned.pdf)`,
  },
  {
    id: "excess-domain-admins",
    title: "Excessive membership of privileged domain groups",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(250),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:L/UI:R/S:U/C:H/I:H/A:H",
    tags: ["domain admins", "enterprise admins", "privileged groups", "tiering", "least privilege"],
    description:
      "Many accounts are members of Domain Admins, Enterprise Admins, Administrators or other groups that control the domain, including service accounts and accounts used for daily work. Privileged accounts are also used to log on to workstations and member servers.",
    impact:
      "Each privileged account is a route to full domain compromise. Their credentials are left on every host they log on to, so an attacker who compromises any of those hosts or accounts, through phishing, password guessing or credential theft, gains control of the domain.",
    remediation:
      "- Reduce privileged group membership to the few administrators who need it, and delegate narrower rights for other tasks.\n- Give administrators separate accounts for privileged work, used only from dedicated administrative workstations, following a tiered administration model.\n- Add privileged accounts to the Protected Users group, and review privileged group membership regularly.",
    references: `${cweLink(250, "Execution with Unnecessary Privileges")}\n- [Microsoft: Implementing least-privilege administrative models](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/implementing-least-privilege-administrative-models)`,
  },
  {
    id: "machine-account-quota",
    title: "Domain users can add computers to the domain",
    kind: "Active Directory",
    category: "Active Directory",
    cwe: cwe(1188),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:N",
    tags: ["machineaccountquota", "maq", "computer account", "domain join", "rbcd"],
    description:
      "The domain's `ms-DS-MachineAccountQuota` attribute keeps its default value of 10, so every authenticated user can create up to ten computer accounts without administrative approval.",
    impact:
      "An attacker with any domain account can create computer accounts they control. These are a building block in several privilege escalation techniques, such as resource-based constrained delegation abuse and relay attacks.",
    remediation:
      "- Set `ms-DS-MachineAccountQuota` to 0.\n- Delegate the right to join computers to the domain only to the administrators or service accounts that need it, on the organisational units they manage.",
    references: `${cweLink(1188, "Initialization of a Resource with an Insecure Default")}\n- [Microsoft: Default limit to number of workstations a user can join to the domain](https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/default-workstation-numbers-join-domain)`,
  },

  // Cloud
  {
    id: "public-bucket",
    title: "Publicly accessible storage bucket",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(732),
    owasp: OWASP_TOP10.A01,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["s3", "blob", "gcs", "bucket", "storage"],
    description: "A cloud storage bucket allows anonymous listing and reading of its objects.",
    impact:
      "Anyone can download the bucket's contents. If write access is also public, attackers can replace files served to users.",
    remediation:
      "- Remove public access and enable the provider's account-level public access block.\n- Serve public content through a CDN with an origin access identity.\n- Review bucket policies with automated configuration scanning.",
    references: `${cweLink(732, "Incorrect Permission Assignment for Critical Resource")}`,
  },
  {
    id: "iam-overprivileged",
    title: "Overprivileged cloud identity",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(250),
    owasp: OWASP_TOP10.A01,
    vector: "CVSS:3.1/AV:N/AC:H/PR:L/UI:N/S:C/C:H/I:H/A:H",
    tags: ["iam", "role", "policy", "least privilege", "aws", "azure"],
    description:
      "A role attached to a workload has administrative or wildcard permissions far beyond what the workload uses.",
    impact:
      "Any compromise of the workload, for example through SSRF or code execution, becomes a compromise of the whole cloud account.",
    remediation:
      "- Replace wildcard policies with least-privilege policies scoped to the resources and actions used.\n- Use access analysis tooling to generate policies from observed usage.",
    references: `${cweLink(250, "Execution with Unnecessary Privileges")}`,
  },
  {
    id: "cloud-access-keys",
    title: "Cloud access keys exposed in code or images",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(798),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
    tags: ["access key", "secrets", "aws", "azure", "gcp", "container image", "repository"],
    description:
      "Long-lived cloud access keys or service account keys are stored in source code, configuration files, container image layers or machine images. Anyone who can read the repository or pull the image can extract them, and deleting the file in a later commit or layer does not remove it from history.",
    impact:
      "An attacker can use the keys from anywhere to act with the permissions of the identity they belong to, which often allows reading data, creating resources or changing the cloud environment.",
    remediation:
      "- Deactivate and rotate the exposed keys, then review the provider's audit logs for their use.\n- Replace long-lived keys with roles or workload identities that issue short-lived credentials automatically.\n- Keep any remaining secrets in a secrets manager and inject them at runtime.\n- Scan repositories and images for secrets before they are published.",
    references: `${cweLink(798, "Use of Hard-coded Credentials")}\n- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)\n- [AWS: Security best practices in IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)`,
  },
  {
    id: "imdsv1",
    title: "Instance metadata service version 1 enabled",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(1188),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:C/C:H/I:N/A:N",
    tags: ["imds", "imdsv1", "metadata", "169.254.169.254", "ssrf", "ec2", "aws"],
    description:
      "Compute instances allow version 1 of the instance metadata service, which answers plain unauthenticated GET requests to `169.254.169.254`. Version 2 requires a session token obtained with a PUT request, which most request forgery and proxy flaws cannot send.",
    impact:
      "Any server-side request forgery, open proxy or similar flaw in software on the instance can be used to read the metadata service, including the temporary credentials of the instance's role, and so gain access to the cloud account with that role's permissions.",
    remediation:
      "- Require IMDSv2 on all instances, and make it the default for new instances in the account.\n- Set the metadata response hop limit to 1 where containers on the instance do not need the metadata service.\n- Keep the permissions of instance roles to the minimum the workload needs.",
    references: `${cweLink(1188, "Initialization of a Resource with an Insecure Default")}\n- [AWS: Configure the instance metadata service options](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html)`,
  },
  {
    id: "cloud-open-security-group",
    title: "Security group allows administrative access from the internet",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(732),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["security group", "nsg", "firewall", "0.0.0.0/0", "ingress", "ssh", "rdp"],
    description:
      "A security group or network security group allows inbound traffic from any address (`0.0.0.0/0` or `::/0`) to administrative or internal services, such as SSH, RDP, databases or management consoles.",
    impact:
      "The services are exposed to continuous password guessing and to any vulnerability in them, from the whole internet. Compromise gives direct access to the instance or its data.",
    remediation:
      "- Remove rules that open administrative and internal ports to any address.\n- Reach instances through the provider's session management service, a bastion host or a VPN instead.\n- Where public access is needed, restrict it to known address ranges, and check rules continuously with configuration scanning.",
    references: `${cweLink(732, "Incorrect Permission Assignment for Critical Resource")}\n- [AWS: Control traffic to your resources using security groups](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html)`,
  },
  {
    id: "cloud-admin-no-mfa",
    title: "Privileged cloud accounts without multi-factor authentication",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(308),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H",
    tags: ["mfa", "2fa", "root", "global administrator", "console", "iam"],
    description:
      "Accounts with administrative rights over the cloud environment, including the root or global administrator account, can sign in to the console with a password alone.",
    impact:
      "A password obtained through phishing, reuse from another breach or guessing is enough to take full control of the cloud environment and everything in it.",
    remediation:
      "- Require multi-factor authentication for every human user, starting with the root account and administrators, through a policy users cannot opt out of.\n- Prefer phishing-resistant methods, such as security keys, for privileged accounts.\n- Sign in through single sign-on from the central identity provider rather than separate cloud user accounts.",
    references: `${cweLink(308, "Use of Single-factor Authentication")}\n- [AWS: Multi-factor authentication in IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa.html)\n- [Microsoft: How Microsoft Entra multifactor authentication works](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mfa-howitworks)`,
  },
  {
    id: "public-snapshot",
    title: "Publicly shared disk or database snapshot",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(732),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["snapshot", "public", "ebs", "rds", "ami", "backup"],
    description:
      "A disk snapshot, database snapshot or machine image is shared publicly, so any account with the provider can copy and restore it.",
    impact:
      "Anyone can restore the snapshot and read everything it holds, which often includes databases, application secrets, credentials and private keys.",
    remediation:
      "- Make the snapshot private, and check the provider's logs for copies already made.\n- Rotate any secrets the snapshot contained.\n- Enable the provider's account-level block on public snapshot sharing, and check sharing settings with configuration scanning.",
    references: `${cweLink(732, "Incorrect Permission Assignment for Critical Resource")}\n- [AWS: Block public access for Amazon EBS snapshots](https://docs.aws.amazon.com/ebs/latest/userguide/block-public-access-snapshots.html)`,
  },
  {
    id: "cloud-unencrypted-storage",
    title: "Cloud storage not encrypted at rest",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(312),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:H/UI:N/S:U/C:H/I:N/A:N",
    tags: ["encryption", "at rest", "kms", "ebs", "rds", "disk"],
    description:
      "Disk volumes, database instances or their snapshots that hold sensitive data are not encrypted at rest. Encryption is usually a per-resource setting, and resources created before it was made the default stay unencrypted.",
    impact:
      "Anyone who obtains a copy of the underlying storage, such as a snapshot shared by mistake or a backup copied to another account, can read the data directly, without needing access to an encryption key.",
    remediation:
      "- Enable encryption at rest for every volume, database and snapshot that holds sensitive data, and turn on encryption by default for new resources.\n- Migrate existing unencrypted resources by restoring them from an encrypted copy.\n- Use customer-managed keys where you need to control and audit who can decrypt the data.",
    references: `${cweLink(312, "Cleartext Storage of Sensitive Information")}\n- [AWS: Amazon EBS encryption](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-encryption.html)`,
  },
  {
    id: "cloud-audit-logging",
    title: "Cloud audit logging disabled or incomplete",
    kind: "Cloud",
    category: "Cloud",
    cwe: cwe(778),
    owasp: "",
    vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:L/A:N",
    tags: ["audit log", "cloudtrail", "activity log", "logging", "monitoring"],
    description:
      "Audit logging of management activity in the cloud environment is disabled, covers only some regions or accounts, or is kept for too short a time. Access to sensitive storage is not logged.",
    impact:
      "Actions taken with stolen credentials, such as creating users, changing policies or reading data, go unnoticed and cannot be investigated afterwards.",
    remediation:
      "- Enable audit logging of management events in every region and account, for example with an organisation-wide trail.\n- Send logs to a separate, locked-down account or project, and keep them as long as incident response needs.\n- Enable data access logging for sensitive storage, and alert on high-risk events such as root sign-in or policy changes.",
    references: `${cweLink(778, "Insufficient Logging")}\n- [AWS CloudTrail User Guide](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html)`,
  },

  // Mobile
  {
    id: "mobile-insecure-storage",
    title: "Sensitive data stored insecurely on the device",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(922),
    owasp: "MASVS-STORAGE",
    vector: "CVSS:3.1/AV:P/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["mobile", "android", "ios", "shared preferences", "keychain"],
    description:
      "The application stores tokens or personal data in plaintext files, shared preferences or an unencrypted database on the device.",
    impact:
      "Anyone with access to the device, a backup of it or malware on it can read the data and reuse the tokens.",
    remediation:
      "- Store secrets in the Android Keystore or iOS Keychain.\n- Encrypt sensitive local data and exclude it from backups.\n- Store as little as possible on the device.",
    references: `${cweLink(922, "Insecure Storage of Sensitive Information")}\n- [OWASP MASVS](https://mas.owasp.org/MASVS/)`,
  },
  {
    id: "mobile-no-pinning",
    title: "TLS certificate pinning not implemented",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(295),
    owasp: "MASVS-NETWORK",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["mobile", "pinning", "mitm", "tls"],
    description:
      "The mobile application trusts any certificate signed by a certificate authority in the device trust store, including user-installed ones.",
    impact:
      "An attacker who can get a certificate trusted on the device, or a malicious network operator, can intercept and modify the application's traffic.",
    remediation:
      "- Pin the server's public key or an intermediate certificate, with a backup pin.\n- On Android, use a network security configuration that does not trust user certificates.",
    references: `${cweLink(295, "Improper Certificate Validation")}\n- [OWASP MASVS](https://mas.owasp.org/MASVS/)`,
  },
  {
    id: "mobile-hardcoded-secrets",
    title: "Secrets embedded in the application package",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(798),
    owasp: "MASVS-STORAGE",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N",
    tags: ["mobile", "android", "ios", "apk", "ipa", "api key", "hardcoded", "secrets"],
    description:
      "The application package contains secrets such as API keys, client secrets, private keys or service credentials, in its code, resources or configuration files. Anyone can download the package from the store and extract them; obfuscation only slows this down.",
    impact:
      "An attacker can call the back end or third-party services directly as the application, which can expose data, run up usage costs or allow actions the application itself would not permit.",
    remediation:
      "- Remove the secrets from the package, and rotate every one that has shipped.\n- Keep secrets on a back-end service that the app calls with the user's own session, and let that service call third parties.\n- Where a key must ship, restrict it at the provider to the minimum scope, and to the app's package name and signing certificate where supported.",
    references: `${cweLink(798, "Use of Hard-coded Credentials")}\n- [OWASP MASWE-0004: Sensitive Data Hardcoded in the App Package](https://mas.owasp.org/MASWE/MASVS-STORAGE/MASWE-0004/)`,
  },
  {
    id: "mobile-sensitive-logs",
    title: "Sensitive data written to device logs",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(532),
    owasp: "MASVS-STORAGE",
    vector: "CVSS:3.1/AV:P/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["mobile", "android", "ios", "logcat", "logs", "nslog"],
    description:
      "The application writes sensitive data, such as access tokens, credentials or personal data, to the system log. Logging calls from development remain in the release build.",
    impact:
      "Anyone with access to the unlocked device or a computer it is connected to, or to crash and diagnostic reports that include the log, can read the data and reuse any tokens in it.",
    remediation:
      "- Remove logging of sensitive data from release builds, for example by stripping debug logging calls at build time.\n- Log through a wrapper that disables verbose logging in release builds and masks sensitive fields.\n- Check that crash reporting and analytics tools do not collect the same data.",
    references: `${cweLink(532, "Insertion of Sensitive Information into Log File")}\n- [OWASP MASWE-0005: Insertion of Sensitive Data into Logs](https://mas.owasp.org/MASWE/MASVS-STORAGE/MASWE-0005/)`,
  },
  {
    id: "mobile-backup",
    title: "Sensitive data included in device backups",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(212),
    owasp: "MASVS-STORAGE",
    vector: "CVSS:3.1/AV:P/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
    tags: ["mobile", "android", "ios", "backup", "allowbackup", "icloud"],
    description:
      "The application lets its private data, including tokens or personal data, be included in device backups. On Android, backup is allowed without rules that exclude sensitive files; on iOS, sensitive files are not excluded from iCloud and computer backups.",
    impact:
      "Anyone who obtains a backup of the device, from a computer, a cloud backup account or by making one from an unlocked device, can extract the data outside the app's sandbox and reuse the tokens.",
    remediation:
      "- Exclude sensitive files and databases from backups: on Android with backup rules or by disabling backup, on iOS by marking the files as excluded from backup.\n- Keep secrets in the Android Keystore or iOS Keychain, with an accessibility setting that keeps them on this device only.\n- Store as little sensitive data on the device as possible.",
    references: `${cweLink(212, "Improper Removal of Sensitive Information Before Storage or Transfer")}\n- [OWASP MASWE-0006: Sensitive Data Not Excluded From Backup](https://mas.owasp.org/MASWE/MASVS-STORAGE/MASWE-0006/)`,
  },
  {
    id: "mobile-exported-components",
    title: "Exported Android components without protection",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(926),
    owasp: "MASVS-PLATFORM",
    vector: "CVSS:3.1/AV:L/AC:L/PR:N/UI:R/S:U/C:H/I:L/A:N",
    tags: ["mobile", "android", "exported", "intent", "activity", "content provider", "receiver"],
    description:
      "Activities, services, broadcast receivers or content providers are exported, so other apps on the device can start or query them, but they are not protected by a permission and do not check who is calling. Some perform sensitive actions or return private data when invoked directly.",
    impact:
      "A malicious app on the same device can invoke these components to read the application's data, skip screens such as login or PIN entry, or trigger actions on the user's behalf.",
    remediation:
      '- Set `android:exported="false"` on every component that other apps do not need to reach.\n- Protect components that must be exported with a signature-level permission, and validate all data received in intents.\n- Do not return sensitive data from exported content providers without a permission check.',
    references: `${cweLink(926, "Improper Export of Android Application Components")}\n- [OWASP MASWE-0018: Lack of Authentication or Authorization on App Components](https://mas.owasp.org/MASWE/MASVS-AUTH/MASWE-0018/)\n- [Android Developers: android:exported](https://developer.android.com/privacy-and-security/risks/android-exported)`,
  },
  {
    id: "mobile-cleartext",
    title: "Cleartext traffic allowed by the mobile application",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(319),
    owasp: "MASVS-NETWORK",
    vector: "CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:L/A:N",
    tags: ["mobile", "android", "ios", "cleartext", "http", "ats", "network security config"],
    description:
      "The application's network configuration allows unencrypted HTTP, through `usesCleartextTraffic` or a network security configuration that permits cleartext on Android, or App Transport Security exceptions on iOS. Some requests were sent over plain HTTP during testing.",
    impact:
      "An attacker on the same network, such as public Wi-Fi, can read and change this traffic, exposing the data and tokens it carries and injecting content into the app.",
    remediation:
      "- Send all traffic over HTTPS, and disallow cleartext in the network configuration: set `cleartextTrafficPermitted` to false on Android and remove App Transport Security exceptions on iOS.\n- Where a third-party domain only supports HTTP, limit the exception to that domain and send nothing sensitive to it.",
    references: `${cweLink(319, "Cleartext Transmission of Sensitive Information")}\n- [OWASP MASWE-0026: Network Traffic Not Encrypted](https://mas.owasp.org/MASWE/MASVS-NETWORK/MASWE-0026/)\n- [Android Developers: Network security configuration](https://developer.android.com/privacy-and-security/security-config)`,
  },
  {
    id: "mobile-no-root-detection",
    title: "No root or jailbreak detection",
    kind: "Mobile",
    category: "Mobile",
    cwe: cwe(693),
    owasp: "MASVS-RESILIENCE",
    vector: "CVSS:3.1/AV:P/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N",
    tags: ["mobile", "android", "ios", "root", "jailbreak", "tamper", "resilience"],
    description:
      "The application runs without any check on rooted or jailbroken devices, where the operating system's sandbox no longer protects its data. It does not detect or respond to signs of a compromised device or of runtime instrumentation.",
    impact:
      "On a compromised device, malware or a user with root access can read the application's private data and memory and change its behaviour at runtime, for example to bypass client-side checks. Detection raises the effort required but cannot stop a determined attacker.",
    remediation:
      "- Where the application's risk justifies it, such as for banking or payments, detect rooted or jailbroken devices and instrumentation, and respond by warning the user, limiting features or informing the back end.\n- Use the platform's device integrity attestation, verified on the server, rather than client-side checks alone.\n- Keep security decisions on the server, so a modified client cannot bypass them.",
    references: `${cweLink(693, "Protection Mechanism Failure")}\n- [OWASP MASWE-0051: Root/Jailbreak Detection Not Implemented](https://mas.owasp.org/MASWE/MASVS-RESILIENCE/MASWE-0051/)`,
  },
];
