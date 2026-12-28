/** The tools the leading model has for its team, by name, and the form one is told in. */

/** A tool as `tools/list` of the Model Context Protocol names it. */
export type ToolWords = { readonly name: string; readonly description: string; readonly inputSchema: object; readonly annotations: object };
export const TEAM_SERVER = 'team';
export const ASK_TOOL = 'ask_teammate';
export const WAIT_TOOL = 'wait_teammate';
export const TALK_TOOL = 'discuss';
export const CONCLUDE_TOOL = 'conclude';
export const PROPOSE_TOOL = 'propose_board';
export const BETTER_TOOL = 'propose_changes';
export const CHANGE_TOOL = 'change_board';
export const LATER_TOOL = 'send_later';
/** The most teammates at work at once, over all conversations; the others wait their turn. */
export const JOBS_MOST = 4;

/**
 * Read-only as far as a call by itself goes: whatever a teammate would change, the person is asked about on its own.
 * It is also what lets the vendors' programs run several calls at once.
 */
export const ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
