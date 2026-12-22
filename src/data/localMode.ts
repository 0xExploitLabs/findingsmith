import { LOCAL_MARK } from "./localApi";

/** Whether the local server served this page, and keeps its projects as files on this computer. */
export const isLocal =
  typeof document !== "undefined" && document.documentElement.hasAttribute(LOCAL_MARK);
