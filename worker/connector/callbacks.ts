/** Where claude.ai, the desktop app and the phone app all finish signing in. */
const HOSTED = "https://claude.ai/api/mcp/auth_callback";

/** Claude Code listens on the user's own computer, on a different port each time. */
const CLAUDE_CODE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/callback$/;

/** Whether this is one of Claude's own callback addresses, the only places access is ever sent. */
export const isClaudeCallback = (address: string): boolean =>
  address === HOSTED || CLAUDE_CODE.test(address);
