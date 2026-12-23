/** The product name lives here only, so renaming the tool is a one-line change. */
export const APP_NAME = "Findingsmith";
/** What starts Findingsmith on a computer of one's own, as it is typed in a terminal. */
export const LOCAL_COMMAND = "npx -y @0xexploitlabs/findingsmith";
/** What an agent starts the MCP server with: the command of public/agent-setup/prompt.md. */
export const MCP_COMMAND = "npx --fetch-retries=0 -y @0xexploitlabs/findingsmith@latest mcp";
/** The package's page on npm. */
export const NPM_URL = "https://www.npmjs.com/package/@0xexploitlabs/findingsmith";
export const ORG_NAME = "0xExploitLabs";
export const ORG_URL = "https://0xexploitlabs.org";
/** Where the site is served, without a trailing slash. */
export const SITE_URL = "https://findingsmith.0xexploitlabs.org";
/** The source code. */
export const REPO_URL = "https://github.com/0xExploitLabs/findingsmith";
/** Where the organisation can be found and written to, in the order the footer lists them. */
export const ORG_LINKS = [
  { label: "GitHub", url: "https://github.com/0xExploitLabs" },
  { label: "LinkedIn", url: "https://www.linkedin.com/company/144596930/" },
  { label: "X", url: "https://x.com/0xExploitLabs" },
  { label: "Instagram", url: "https://www.instagram.com/0xexploitlabs/" },
] as const;
export const ORG_EMAIL = "hello@0xexploitlabs.org";
