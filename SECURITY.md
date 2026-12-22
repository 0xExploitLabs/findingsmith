# Security policy

Findingsmith handles sensitive material: findings, credentials in screenshots and client names.
We take reports about it seriously.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**.
Do not open a public issue for a security problem.

Include what you found, the steps to reproduce it and the impact you expect.

## Scope

In scope are flaws in this code, for example:

- Script injection through Markdown, images or imported project files.
- Report data leaking out of the browser.
- The local server that the npm package starts for AI agents. Another website, another program on the network or another user of the same computer must not be able to read or change reports through it.
- The tools an agent calls over the Model Context Protocol (MCP), for example a call that writes outside the data folder or replaces text it should not.

Out of scope:

- Attacks on hosting infrastructure. The website serves static files and receives no report content.
- A program that runs as you, or as root. It can read the reports in `~/.findingsmith` without the server.
- What the provider of an agent's model does with the text it receives.

Data stored in a browser is only as safe as that browser profile and device.
