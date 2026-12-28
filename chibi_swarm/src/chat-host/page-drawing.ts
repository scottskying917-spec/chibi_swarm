import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { NotOnPage, OnPage, PageDrawing } from '../contracts/drawing.ts';
import type { HostFacts } from '../contracts/host.ts';
import { saidAtPage, toldAtPage } from '../domain/page-words.ts';
import { Unusable, type Adapter, type StartAdapter } from './adapter.ts';
import { shutFor, type OwnGate } from './own.ts';
import { pageSteps, WORDS_HERE } from './page-steps.ts';
import { within } from './program.ts';
import { whyNone } from './team.ts';

/**
 * One picture made on Gemini's page on the web, which Claude uses for the person in their own browser: its program is
 * started for it alone, with the tools for the browser and none besides, and each step it takes there is judged
 * (`page-steps.ts`). The picture itself is not seen here: it comes down into the person's own folder for that.
 */

/** Longer than drawing one with a program takes: the page has to be opened, filled in and waited for besides. */
export const PAGE_TIME = 15 * 60_000;
/** Whom of Claude's is sent there: it only has to find its way about a page. */
const GUIDE = { model: 'sonnet', effort: 'medium' } as const;
const TEXT_MOST = 50_000;

/** How long one that is told to stop has for it before its program is ended. */
const LEAVES_WITHIN = 1500;
/** Has it stop in its own way: so its vendor is told as well, and does not go on for nobody. `turn`: resolves when it has. */
export async function leave(adapter: Adapter, turn: Promise<unknown>): Promise<void> {
  adapter.stop();
  await within(turn, LEAVES_WITHIN);
}

export type PageDrawingParts = {
  facts(): HostFacts;
  readonly ownSettings: OwnGate;
  readonly claude: StartAdapter;
  own(vendorSession: string): void;
  allowance(said: Extract<Parameters<Parameters<StartAdapter>[0]['say']>[0], { type: 'quota' }>): void;
};

/** `folder`: one of its own, with nothing in it. `ended`: why it is given up, once it is. */
export async function drawOnPage(parts: PageDrawingParts, { words, pictures, shape }: PageDrawing, folder: string, ended: Promise<NotOnPage>): Promise<OnPage> {
  const facts = parts.facts();
  const program = facts.programs.claude;
  if (program === null) return { why: whyNone(facts, 'claude') };
  const files = await Promise.all(
    pictures.map(async ({ type, bytes }, i) => {
      const path = join(folder, `picture-${i + 1}.${type === 'png' ? 'png' : 'jpg'}`);
      await writeFile(path, bytes);
      return path;
    }),
  );
  let said = '';
  let adapter: Adapter | null = null;
  const unwanted = new AbortController();
  void ended.then(() => adapter ?? unwanted.abort());
  let turnOver!: (how: NotOnPage | 'done') => void;
  const turn = new Promise<NotOnPage | 'done'>((settle) => (turnOver = settle));
  try {
    const shut = await shutFor(parts.ownSettings, 'claude', folder);
    adapter = await parts.claude({
      program,
      folder,
      env: facts.env.claude,
      vendorSession: null,
      once: true,
      ...GUIDE,
      access: 'page',
      mode: 'ask',
      shut,
      told: toldAtPage({ pictures: files, shape, type: WORDS_HERE }),
      tools: null,
      steps: pageSteps({ words, files }),
      gives: files.length > 0,
      say(what) {
        if (what.type === 'session' && what.vendorSession !== null) parts.own(what.vendorSession);
        if (what.type === 'quota') parts.allowance(what);
        if (what.type === 'text') said = (said + what.text).slice(-TEXT_MOST);
        if (what.type === 'message-completed') said += '\n';
        if (what.type === 'permission' || what.type === 'question') adapter?.refuse(what.request);
        if (what.type === 'turn-ended') turnOver(what.reason === 'completed' ? 'done' : (what.trouble ?? 'page-lost'));
      },
      withdrawn: () => undefined,
      gone: turnOver,
      signal: unwanted.signal,
    });
    adapter.send(words);
    const how = await Promise.race([turn, ended]);
    if (how === 'stopped' || how === 'too-long') await leave(adapter, turn);
    if (how !== 'done') return { why: how };
    const came = saidAtPage(said);
    return came === 'done' ? { downloaded: true } : { why: came ?? 'page-lost' };
  } catch (error) {
    const why = await Promise.race([ended, Promise.resolve(null)]);
    return { why: why ?? (error instanceof Unusable ? error.trouble : 'unknown') };
  } finally {
    await adapter?.close().catch(() => undefined);
  }
}
