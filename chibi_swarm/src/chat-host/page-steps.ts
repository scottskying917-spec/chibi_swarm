import { resolve } from 'node:path';
import { PAGE_ADDRESS } from '../contracts/drawing.ts';
import { pathKey } from '../storage/safe-file.ts';

/**
 * What Claude may do with the person's browser while it has a picture made on Gemini's page: each single step is asked
 * for, and judged here. It gets to that one site and no other, gives it the pictures of the app's, two at the most, and nothing else
 * of this computer, and types the app's words and none of its own: so whatever a page tells it, that is all it can do.
 */

/** Its tools for the browser, as its program names them. */
export const BROWSER = 'mcp__claude-in-chrome__';
export const PAGE_HOST = 'gemini.google.com';
/** What Claude types for the app's words: they are put in its place here, so that it need not say a thousand signs over, and none of them is another. */
export const WORDS_HERE = '[[WORDS]]';

/** Whether a step may be done: as it was asked for or with something put right in it, or why not, which Claude is told. */
export type Step = { readonly goes: Readonly<Record<string, unknown>> } | { readonly not: string };
type Input = Readonly<Record<string, unknown>>;

/** Which tabs of its own there are, one more, one less: that is about no page. */
const TABS: ReadonlySet<string> = new Set(['tabs_context_mcp', 'tabs_create_mcp', 'tabs_close_mcp']);
const LOOKS: ReadonlySet<string> = new Set([...TABS, 'find', 'read_page']);
/** Those that are for nothing a picture takes. They are off altogether, besides being refused. */
export const NOT_ON_PAGE = ['javascript_tool', 'form_input', 'get_page_text', 'read_network_requests', 'read_console_messages', 'upload_image', 'gif_creator', 'list_connected_browsers', 'select_browser', 'switch_browser', 'resize_window'].map((name) => `${BROWSER}${name}`);
const MOVES: ReadonlySet<unknown> = new Set(['screenshot', 'zoom', 'wait', 'scroll', 'scroll_to', 'hover', 'left_click']);
/** None that takes away signs: what is typed goes whole. Over what stands there already the words are typed, all of it chosen. */
const KEYS = /^(?:enter|return|escape|esc|tab|home|end|page_?up|page_?down|(?:arrow_?)?(?:up|down|left|right)|(?:ctrl|control|cmd|meta)\+a)$/i;
const inOneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Where a picture is made there, or something new begun: not one of the person's conversations, nor what is set there. */
const NEW_THERE = /^(?:\/u\/\d+)?\/(?:(?:images?|app)\/?)?$/;
function isPage(address: unknown): boolean {
  if (typeof address !== 'string') return false;
  const url = URL.parse(/^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`);
  if (url === null || url.protocol !== 'https:' || url.host !== PAGE_HOST || url.username !== '' || url.password !== '') return false;
  return NEW_THERE.test(url.pathname) && [...url.searchParams.keys()].every((key) => key === 'hl') && url.hash === '';
}

/** What it is told that asks for another file than ours, by how many those are. */
const UPLOADS = ['No picture goes along with this one: nothing may be uploaded.', 'Only the picture you were given may be uploaded, by its whole path.', 'Only the two pictures you were given may be uploaded, by their whole paths.'] as const;

/**
 * `words`: what is to be typed. `files`: the whole places of the pictures that go along, of which there may be none. What it gives judges a step: `sites` are
 * those the step is about. One that acts on a page is let go only where that is told: of an address to be opened the address itself tells.
 */
export function pageSteps({ words, files }: { readonly words: string; readonly files: readonly string[] }): (tool: string, input: Input, sites: readonly string[]) => Step {
  const line = inOneLine(words);
  const ours = new Map(files.map((file) => [pathKey(resolve(file)), file]));
  const only = (what: string): Step => ({ not: `The app did not allow this. ${what}` });
  const elsewhere = only(`Only the page at https://${PAGE_HOST} may be used.`);
  function one(name: string, input: Input): Step {
    if (LOOKS.has(name)) return { goes: input };
    // By the app's own word for it: an address is something that is told, down to the number of an account or a language.
    if (name === 'navigate') return isPage(input.url) ? { goes: { ...input, url: PAGE_ADDRESS } } : only(`Only ${PAGE_ADDRESS} may be opened.`);
    if (name === 'file_upload') {
      const { paths } = input;
      const which = Array.isArray(paths) ? paths.map((path: unknown) => (typeof path === 'string' ? ours.get(pathKey(resolve(path))) : undefined)) : [];
      // Each of them once, and by the app's own word for where it lies.
      const fits = which.length > 0 && !which.includes(undefined) && new Set(which).size === which.length;
      return fits ? { goes: { ...input, paths: which } } : only(UPLOADS[Math.min(files.length, 2)]!);
    }
    if (name !== 'computer') return only('Use only tabs_context_mcp, tabs_create_mcp, tabs_close_mcp, navigate, find, read_page, computer and file_upload.');
    const { action, text } = input;
    if (action === 'key') return typeof text === 'string' && KEYS.test(text.trim()) ? { goes: input } : only('Of the keys only Enter, Escape, Tab, ctrl+a and those that move about may be pressed. To clear a field press ctrl+a and type over it.');
    if (action === 'type') {
      // All of them or nothing: out of parts of them something else could be put together. On one line: a new line would send what is only half there.
      const all = typeof text === 'string' && [WORDS_HERE, line].includes(inOneLine(text));
      return all ? { goes: { ...input, text: line } } : only(`Only the words of the message may be typed, all at once: type ${WORDS_HERE} and the app puts them in.`);
    }
    if (!MOVES.has(action)) return only('Of the things to do with the mouse only left_click, scroll, scroll_to and hover are allowed, and to look and wait.');
    if (input.save_to_disk === true) return only('Nothing may be saved this way.');
    // With one held a link opens somewhere else, or what it leads to comes down.
    return action === 'left_click' && [text, input.modifiers].some((held) => held !== undefined && held !== '') ? only('Click without holding a key.') : { goes: input };
  }
  return (tool, input, sites) => {
    const name = tool.slice(BROWSER.length);
    if (!tool.startsWith(BROWSER) || (!TABS.has(name) && sites.some((site) => site !== PAGE_HOST))) return elsewhere;
    if (sites.length === 0 && (name === 'browser_batch' || (name !== 'navigate' && !TABS.has(name)))) return only(`It could not be told which page this is about. Look with tabs_context_mcp, and do it on your own tab at https://${PAGE_HOST}.`);
    if (name !== 'browser_batch') return one(name, input);
    const all = Array.isArray(input.actions) ? (input.actions as readonly unknown[]) : [];
    const goes: unknown[] = [];
    for (const each of all) {
      const { name: its, input: given } = (each ?? {}) as { name?: unknown; input?: unknown };
      const step = typeof its === 'string' && typeof given === 'object' && given !== null ? one(its.replace(BROWSER, ''), given as Input) : only('A step of these has no name.');
      if ('not' in step) return step;
      goes.push({ ...(each as object), input: step.goes });
    }
    return goes.length === 0 ? only('There were no steps.') : { goes: { ...input, actions: goes } };
  };
}
