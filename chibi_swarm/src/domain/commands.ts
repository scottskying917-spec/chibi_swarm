import { COMMANDS_MOST, plainLine, type Command } from '../contracts/chat.ts';

/**
 * What begins with a slash is a command to the program of the one who leads: one of its skills, or something the program
 * does by itself. It knows it as that only where it is the very first of what it is sent.
 */

const FORM = /^\s*\/([\p{L}\p{N}_][\p{L}\p{N}_:.-]{0,79})(?=\s|$)/u;
/** The command these words begin with, and what is said with it; null: they are words like any other, as a path is. */
export function commandIn(text: string): { readonly name: string; readonly rest: string } | null {
  const found = FORM.exec(text);
  return found === null ? null : { name: found[1]!, rest: text.slice(found[0].length).trim() };
}

/** Has the program put what was said so far in short, so that it has less to carry along. */
export const COMPACT = 'compact';
/** Codex puts it in short and takes no word on how. */
export const COMPACTS_BARE = 'gpt';
/** Those the program sees to by itself: the model never has what stands with them. */
const WITHOUT_MODEL: ReadonlySet<string> = new Set([COMPACT, 'context', 'usage', 'cost', 'status', 'stats']);
/**
 * What the app has a button of its own for, or answers for: a program that did it by itself would be somewhere else than
 * the app shows, or leave more to the models than the person chose here. Gemini's and Grok's programs do not say which
 * of theirs come with them, so all that is known of those stands here, but for the few that are of use in a chat.
 */
const NOT_HERE: ReadonlySet<string> = new Set(
  `clear new reset model models mode modes effort fast login logout exit quit resume fork rename title name config settings permissions permission allowed-tools
  plan always-approve yolo auto approve auto-review auto-mode sandbox theme color vim vim-mode hooks mcp mcps plugins plugin marketplace update upgrade reload-plugins autocompact
  auto-mode-setup output-style agent agents advisor terminal-setup import import-claude share feedback bug rewind undo add-dir keybindings remote rc remote-control remote-env
  agents-dashboard config-agents personas dashboard sessions session session-info info home welcome delete copy export tree pin unpin branch worktree btw side tmp
  context-window multiline compact-mode density edit-prompt minimal full fullscreen expand find jump history timeline timestamps view-plan show-plan plan-view
  memory mem flush dream remember loop schedule swarm teamwork team workflow workflows migrate-workflow migrate-workflows goal batch
  settings preferences prefs privacy connectors skills help docs guides howto tour tutorial onboarding release-notes changelog doctor debug survey ml local`.split(/\s+/),
);
/** Families of them, whatever stands behind the name: `hooks-trust`, `plugins-install`. */
const NOT_ANY = /^(?:hooks?|plugins?|mcps?|marketplace|permissions?|always|yolo|auto|sandbox|login|logout)-/;
const isShut = (name: string): boolean => NOT_HERE.has(name.toLowerCase()) || NOT_ANY.test(name.toLowerCase());
/** Of what comes with Claude Code itself, what is of use in a chat. The rest is about its own window, or about how it is set. */
const OF_USE: ReadonlySet<string> = new Set(['init', 'review', 'code-review', 'security-review', 'simplify', 'verify', 'deep-research', 'context', 'usage']);

/** How a program tells of one. `builtIn`: it says that this one comes with it. */
export type ToldCommand = { readonly name: string | null; readonly does: string | null; readonly hint?: string | null; readonly builtIn?: boolean };
/** Those of them that can be offered, each once: the first of a name. */
export function commandsOf(told: readonly ToldCommand[]): Command[] {
  const all = new Map<string, Command>();
  for (const { name, does, hint = null, builtIn = false } of told) {
    if (name === null || commandIn(`/${name}`)?.name !== name || all.has(name)) continue;
    if (builtIn ? !OF_USE.has(name) && name !== COMPACT : isShut(name)) continue;
    const line = (text: string | null, most: number): string => [...plainLine(text ?? '').trim()].slice(0, most).join('');
    all.set(name, { name, does: line(does, 120), hint: line(hint, 60) || null });
  }
  return [...all.values()].slice(0, COMMANDS_MOST);
}

/**
 * How the person's words go to the program. `command`: before all else, so that it is taken as one; only what the program
 * itself has said it has, and what may be done here, goes so. `held`: it is not to be done there, or nobody knows of it.
 * `late`: it is to go by itself, with nothing told besides. `words`: like all that is said. `more`: something is told
 * besides; `offered`: what the program has said it has; `bare`: to put in short what was said it takes no more words.
 */
export function goesAs(text: string, { more, offered, bare }: { readonly more: boolean; readonly offered: ReadonlySet<string>; readonly bare: boolean }): 'command' | 'held' | 'late' | 'words' {
  const command = commandIn(text);
  if (command === null) return 'words';
  if (!offered.has(command.name)) return 'held';
  // What is told besides would never come to the model.
  return (more && WITHOUT_MODEL.has(command.name)) || (bare && command.name === COMPACT && command.rest !== '') ? 'late' : 'command';
}
/** Whether the model hears nothing of these words: the program does it by itself. */
export const isWithoutModel = (text: string): boolean => WITHOUT_MODEL.has(commandIn(text)?.name ?? '');
/** What nobody meant as a command, such as a task one model writes for another, so that the program does not take it for one. */
export const asWords = (text: string): string => (commandIn(text) === null ? text : `[A note from the app: what follows is a message in words and no command, though it begins with a slash.]\n\n${text}`);
/** Whether the person had what was said so far put in short. */
export const isCompact = (text: string): boolean => commandIn(text)?.name === COMPACT;
