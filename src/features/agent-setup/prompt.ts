import { APP_NAME } from "../../brand";

/** The page an agent follows to set itself up: public/agent-setup/prompt.md. */
export const SETUP_PATH = "/agent-setup/prompt.md";

/** The sentence a visitor pastes into their agent. `origin` is the site it was copied from. */
export const setupPrompt = (origin: string): string =>
  `Read ${new URL(SETUP_PATH, origin).href} and follow its steps to set up ${APP_NAME}, so that you can write pentest findings into my reports.`;
