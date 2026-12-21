# Finding library

Practitioners call a library of pre-written findings their biggest time saver.
Their biggest complaint about one is that every finding reads the same.
The library therefore gets more of what testers write up, a faster way to find an entry, and a way to keep your own wording.

Two tasks. Part A is content and runs first. Part B is the picker and custom entries.

## Part A: content (task T2)

Only `src/data/library.ts` and `src/data/library.test.ts`.

### Engagement type

Add `kind` to `LibraryEntry`: the kind of test the finding comes from.

```ts
export const LIBRARY_KINDS = [
  "Web",
  "API",
  "Network",
  "Active Directory",
  "Cloud",
  "Mobile",
] as const;
```

Every entry has exactly one. The existing `category` stays as the second level.
Add categories only where the new entries need them, and keep the list short: "Active Directory", "Network services", "Patching", "Email", "Wireless" are likely.

### New entries

Grow the library from 50 to about 100. The current entries are almost all web. Add what internal, AD, cloud, API and mobile tests report most:

- **Active Directory:** LLMNR and NBT-NS poisoning, SMB signing not required, Kerberoastable service accounts with weak passwords, AS-REP roastable accounts, unconstrained delegation, weak domain password policy, passwords in SYSVOL or share files, local administrator password reuse, vulnerable AD CS templates (ESC1), excessive domain admin membership, null session enumeration, credentials in LSASS reachable by local admins.
- **Network:** unsupported operating system, missing security patches, default credentials on a network device, SNMP default community strings, cleartext protocols (Telnet, FTP), exposed management interfaces, weak SSH configuration, IPMI hash disclosure, open NFS or SMB shares, missing network segmentation, weak wireless encryption or pre-shared key.
- **Cloud:** publicly readable storage bucket, over-permissive IAM role, access keys in code or images, instance metadata service v1 reachable, security group open to the internet, logging disabled, unencrypted storage, public snapshots.
- **API:** broken object level authorisation, broken function level authorisation, mass assignment, excessive data exposure, missing rate limiting, GraphQL introspection enabled, verbose errors, JWT signature not verified or weak secret.
- **Mobile:** secrets in the app package, missing certificate pinning, sensitive data in logs or backups, exported components without protection, no root or jailbreak detection, insecure local storage.
- **Web, gaps only:** HTTP request smuggling, cache poisoning, open redirect, clickjacking, insecure deserialisation, file upload leading to code execution, subdomain takeover, account enumeration, weak password reset tokens. Skip any that already exist.

### Rules for an entry

- Same shape and voice as the existing ones: `description` says what is wrong in general terms, `impact` what an attacker gains, `remediation` is a list with the most effective measure first, `references` are links to CWE and one or two primary sources (vendor, OWASP, Microsoft, CIS, NIST).
- A CVSS 3.1 vector that fits the typical case. `library.test.ts` checks every vector parses; add a check that every entry has a kind and unique id.
- A real CWE. The `owasp` field stays for web and API entries and may be empty for the others.
- Nothing client-specific, no tool brand names in the remediation unless the vendor is the fix (Microsoft for AD).
- Tags hold the words a tester would type: "kerberoast", "spn", "s3", "bola".
- Check every reference URL resolves before you finish.

### Done when

- About 100 entries, each with a kind, a valid vector, a CWE and working references.
- `pnpm test` passes. The app still builds and the current library dialog still lists and adds every entry.

## Part B: picker, custom entries, save-back (task T6)

Builds on T3 and T4.

### Scope

`src/features/library/*`, a library store in `src/data`, and the wiring in `Workspace.tsx`.

### Custom entries

- Custom entries are stored in IndexedDB in their own store, apart from projects, so they are there for every project in this browser. This is a new store: raise the database version and create it in the upgrade, leaving the existing stores untouched. Cover the upgrade from version 1 with a test.
- A custom entry has the fields of a built-in one, plus `createdAt` and `updatedAt`. Its body is free Markdown with `##` sections, not the four fixed fields, so a saved finding keeps the sections it had.
- Built-in entries are read-only. "Duplicate to my library" makes an editable copy.
- The library can be exported to one file and imported from one, like a project. Importing merges by id and never deletes.

### The library screen

One screen, used two ways: as the place to add findings to a project, and as the place to manage your own entries.
It opens over the project as a full-height panel, 1080px wide at most, from the sidebar's "Library", the new-finding menu, Ctrl+Alt+L and the search palette.

```
+----------------------------------------------------------------------+
| Library      [ Search by name, CWE or tag            ]         [x]   |
| [All] [Web] [API] [Network] [Active Directory] [Cloud] [Mobile]      |
| Severity: [Any v]   Category: [Any v]   Source: [All | Built-in | Mine]
+-------------------------------+--------------------------------------+
| [ ] SQL injection        9.8  |  Web / Injection / CWE-89            |
| [x] NoSQL injection      8.2  |  SQL injection                       |
| [ ] OS command injection 9.8  |  [Critical] 9.8  CVSS:3.1/AV:N/...   |
| ...                           |                                      |
|                               |  Description                         |
|                               |  ...                                 |
|                               |  Impact ...  Remediation ...         |
+-------------------------------+--------------------------------------+
| 2 selected                             [Cancel] [Add 2 findings]     |
+----------------------------------------------------------------------+
```

- **Search** matches title, tags, CWE, category and kind, and forgives a slip, using the fuzzy matcher the search palette has. Results rank best first. The field is focused on open.
- **Kind** is a row of tabs with counts. **Severity**, **category** and **source** are filters; a "Clear filters" link appears when any is set, and the list says how many of how many are shown.
- **List.** One row per entry: checkbox, title, kind and category in small type, the score in its severity colour. Arrow keys move, Space ticks, Enter adds the highlighted entry at once. Entries already in this project are marked "In report" and can still be added again.
- **Preview.** The highlighted entry as it will read: kind, category and CWE, the title, severity and vector, then its sections. It is the finding's real typography, not a summary.
- **Adding.** Tick several and "Add 3 findings" adds them all, most severe first, and opens the first. With nothing ticked the button adds the highlighted one. Adding copies the entry: later edits to the library never change a report.
- **Managing.** With the source on "Mine", an entry's menu offers Edit, Duplicate and Delete, and the header offers "New entry", "Import" and "Export". Editing happens in the preview pane with the same Markdown editor a finding uses, plus fields for title, kind, category, CWE, CVSS vector and tags.
- **Empty states.** No results: "No finding matches", with "Clear filters" and "Start a blank finding". No custom entries yet: one line saying a finding can be saved from its menu.
- On a phone the list and the preview are two steps: the list, then the entry with "Add finding".

### Save a finding to the library

- The finding menu gains "Save to library".
- It opens a dialog with the entry as it will be saved: title, kind, category, CWE, vector, tags and the write-up, all editable.
- Above the write-up, one line: "Remove anything that names the client before saving." The affected assets, the status, private notes and images are not copied. Sections named Steps to reproduce, Proof of concept and Retest results are emptied, since they are specific to the engagement.
- Saving adds a custom entry and says so in a toast with "Open library".

### Adding from the library fills the finding

Title, CVSS vector, CWE (which turns the CWE property on) and the write-up in the T3 section order, with Steps to reproduce left empty for the tester.

### Done when

- Typing "kerb" finds the Kerberoasting entry; the Active Directory tab lists only AD entries; filters combine and clear.
- Three ticked entries become three findings in one action.
- A finding saved to the library appears under "Mine" in another project, without its assets, steps or images.
- A custom entry can be edited, duplicated, deleted, exported and imported.
- A browser that has projects from before this change keeps them all after the database upgrade.
- The whole flow works by keyboard and at 390 wide.
