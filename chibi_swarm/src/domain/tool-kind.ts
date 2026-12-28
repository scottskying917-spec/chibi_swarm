import type { ToolKind } from '../contracts/activity.ts';

/**
 * The tools the office tells apart, by what they do. Claude Code's names first, then agy's (its snake_case names, with
 * the older ones it may still send), then Codex's `apply_patch`, then Grok's, then context-mode's: it stops a large Read, WebFetch
 * or curl and has the model call its own tools in their place, so those count as what they stand in for.
 * (Carried over from the old app's `src/shared/plain-text.ts` at 7e10a64, with context-mode's added.)
 */
const KINDS = {
  read: ['Read', 'NotebookRead', 'read_file', 'view_file', 'list_dir', 'ctx_index'],
  search: ['Grep', 'Glob', 'LS', 'grep', 'ctx_search'],
  web: ['WebFetch', 'WebSearch', 'search_web', 'read_url_content', 'web_search', 'web_fetch', 'x_keyword_search', 'x_semantic_search', 'x_user_search', 'x_thread_fetch', 'XSearch', 'ctx_fetch_and_index'],
  edit: ['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'edit_file', 'write_file', 'write_to_file', 'replace_file_content', 'apply_patch', 'search_replace'],
  shell: ['Bash', 'PowerShell', 'run_command', 'run_terminal_command', 'ctx_execute', 'ctx_execute_file', 'ctx_batch', 'ctx_batch_execute'],
  agent: ['Agent', 'Task', 'invoke_subagent', 'spawn_subagent', 'spawn_agent', 'define_subagent', 'manage_subagents'],
  ask: ['AskUserQuestion', 'ask_question'],
} as const satisfies Partial<Record<ToolKind, readonly string[]>>;

/** A Map, never an object literal: a tool named `constructor` must not find a prototype key. */
const KIND_OF: ReadonlyMap<string, ToolKind> = new Map((Object.entries(KINDS) as [ToolKind, readonly string[]][]).flatMap(([kind, names]) => names.map((name) => [name, kind] as const)));

/** A tool an MCP server offers is named `mcp__<server>__<tool>`: what counts is the last part. */
export const bareToolName = (name: string): string => (name.startsWith('mcp__') ? name.slice(name.lastIndexOf('__') + 2) || name : name);

/**
 * What a call of this tool does. `verifies` is the hook's own word that the call tests, builds or checks (it has seen
 * the command; the office never does): such a call is a check whatever the tool. A tool the office does not know is `other`.
 */
export function toolKindOf(name: string | null, verifies: boolean = false): ToolKind {
  if (verifies) return 'verify';
  return (name !== null && KIND_OF.get(bareToolName(name))) || 'other';
}

/** The tools a model sends a helper out with, one with each call. The others of their kind look after those that are out. */
const SENDS: ReadonlySet<string | null> = new Set(['Agent', 'Task', 'invoke_subagent', 'spawn_subagent', 'spawn_agent']);
export const sendsHelper = (name: string | null): boolean => SENDS.has(name);

/** The same for the kinds the Agent Client Protocol gives its tool calls. Its `think` is no tool of the office's. */
export function toolKindOfAcp(kind: string | null): ToolKind {
  switch (kind) {
    case 'read':
      return 'read';
    case 'search':
      return 'search';
    case 'fetch':
      return 'web';
    case 'edit':
    case 'delete':
    case 'move':
      return 'edit';
    case 'execute':
      return 'shell';
    default:
      return 'other';
  }
}
