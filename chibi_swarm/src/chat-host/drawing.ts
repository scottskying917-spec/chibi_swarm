import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Vendor } from '../contracts/activity.ts';
import { EFFORTS, type Pick } from '../contracts/board.ts';
import { isFilm } from '../contracts/chat.ts';
import type { Drawn, GivenPicture, NoneDrawn, NotDrawn, OnPage, PageDrawing, Painter, ToDraw } from '../contracts/drawing.ts';
import { DRESSED_MOST, type Dressed, type ToDress } from '../contracts/dressing.ts';
import type { HostFacts } from '../contracts/host.ts';
import { toldArranger, toldChanger, toldDresser, toldPainter, toldPoser, toldReader } from '../domain/draw-words.ts';
import { picturesOf, readMarkdown } from '../domain/markdown.ts';
import { toldFurnisher } from '../domain/piece-words.ts';
import { picturesSpent } from '../domain/pictures-spent.ts';
import { isInside } from '../storage/real-place.ts';
import { pathKey } from '../storage/safe-file.ts';
import { cameAt, pictureAt, pictureWhere, picturesSince } from '../storage/shown-picture.ts';
import { isGrokManaged } from './acp.ts';
import { Unusable, type Adapter, type Picture, type Said, type StartAdapter } from './adapter.ts';
import type { Later } from './bridge.ts';
import { shutFor, type OwnGate } from './own.ts';
import { drawOnPage, leave, PAGE_TIME } from './page-drawing.ts';
import { outOf, whyNone } from './team.ts';

/**
 * One picture made by a model of the person's, out of two that go with it: a character they gave and one that shows the
 * way of drawing, one that was drawn and the character it is of, or a pose of the app's own and a look of theirs. The model's
 * program is started for it alone, in a folder of its own with nothing in it but the two pictures, and ended with it.
 * It may look at that folder and use its own tool for making pictures; nobody is asked for anything more.
 *
 * Or a character put together out of the wardrobe, or a room out of the furniture, in words: started in the same way, with
 * one picture or with none, and it may do nothing but see that and answer.
 */

/** Longer than any picture took so far; a model that goes on after it has lost its way. */
export const DRAW_TIME = 8 * 60_000;
/** The same for putting a character or a room together: most take one to two minutes, and some four. */
export const DRESS_TIME = 6 * 60_000;
/** All that one may say in its turn: far more than anything asked for here takes, and it is ended there. */
const SAID_MOST = 10 * DRESSED_MOST;
/** What could not be taken away is tried again after this, and so often: a file may still be held by something that is ending. */
const TIDY_AGAIN = 20_000;
const TIDIES_MOST = 5;

export type DrawingParts = {
  facts(): HostFacts;
  readonly ownSettings: OwnGate;
  readonly adapters: Readonly<Record<Vendor, StartAdapter>>;
  now(): number;
  readonly later: Later;
  newId(): string;
  own(vendorSession: string): void;
  allowance(vendor: Vendor, said: Extract<Said, { type: 'quota' }>): void;
};
export type Drawing = {
  /** One at a time, whatever it is: a second one is told that. */
  draw(what: ToDraw): Promise<Drawn>;
  /** Has a character or a room put together. */
  dress(what: ToDress): Promise<Dressed>;
  /** The same on Gemini's page on the web, by Claude. */
  onPage(what: PageDrawing): Promise<OnPage>;
  /** Ends the one under way, if there is one. */
  stop(): void;
  /** Whether this one draws just now, or is on its way out. */
  isBy(vendor: Vendor): boolean;
  /** Takes away what one that was cut short has left behind. */
  tidy(): Promise<void>;
  /** Resolves when nothing of it runs any more; none begins after this. */
  over(): Promise<void>;
};

/**
 * What came of the one turn of a model that was started for one thing. `cut-short`: it ended before its time, and there is
 * no telling why. `said`: its messages. `made`: where its own tool has put pictures.
 */
type Came = { readonly how: NotDrawn | 'done' | 'cut-short'; readonly said: readonly string[]; readonly made: readonly string[] };

/** Who draws, as the board has that one for making pictures, or for anything else: a model the person can use. */
export function painterOf({ board }: HostFacts, vendor: Vendor): Pick {
  const theirs = [...board.seats].sort((a, b) => Number(b.kind === 'picture') - Number(a.kind === 'picture')).flatMap((seat) => seat.picks).find((pick) => pick.vendor === vendor);
  return theirs ?? { vendor, model: null, effort: null };
}
/** As hard as one is asked to think about a character or a room, however hard it is to think in its seat. */
const DRESS_EFFORT = 'medium';
/**
 * Who puts a character or a room together: the first of theirs on the board, whatever for. It is a small thing to think about:
 * asked to think hard, as the board has them from the start, Gemini took five to six minutes for a room and Grok four for a character.
 * One with no such setting stays without; Gemini and Grok say themselves what they have, and are not given what they have not.
 */
export function dresserOf({ board }: HostFacts, vendor: Vendor): Pick {
  const theirs = board.seats.flatMap((seat) => seat.picks).find((pick) => pick.vendor === vendor);
  if (theirs === undefined) return { vendor, model: null, effort: DRESS_EFFORT };
  const { effort } = theirs;
  const isLess = effort === null ? vendor === 'claude' || vendor === 'gpt' : EFFORTS.indexOf(effort) < EFFORTS.indexOf(DRESS_EFFORT);
  return isLess ? theirs : { ...theirs, effort: DRESS_EFFORT };
}

/** The places of pictures in a model's words, however it wrote them: shown, linked to, or by themselves. The last one is the one it came to. */
export function placesIn(words: string): readonly string[] {
  const shown = picturesOf(readMarkdown(words));
  const linked = [...words.matchAll(/\]\(<?([^)<>\n]+?\.(?:png|jpe?g|webp|gif))>?\)/gi)].map((one) => one[1]!);
  const bare = [...words.matchAll(/(?:file:\/\/\/)?[A-Za-z]:[\\/][^\s"'`<>|*?()]+\.(?:png|jpe?g|webp|gif)/gi)].map((one) => one[0]);
  return [...new Set([...shown.toReversed(), ...linked.toReversed(), ...bare.toReversed()])];
}

/** Where each program keeps what is its own, and its tool for pictures what that made: the variable that says another place, and the folder in the person's own. */
const KEEPS: Readonly<Record<Painter, readonly [variable: string | null, folder: string]>> = { gemini: [null, '.gemini'], gpt: ['CODEX_HOME', '.codex'], grok: ['GROK_HOME', '.grok'] };
function keptBy(painter: Painter, env: Readonly<Record<string, string | undefined>>): string {
  const [variable, folder] = KEEPS[painter];
  return (variable === null ? undefined : env[variable]) ?? join(env.USERPROFILE ?? env.HOME ?? homedir(), folder);
}

export function createDrawing(parts: DrawingParts): Drawing {
  let end: ((why: NotDrawn) => void) | null = null;
  let by: Vendor | null = null;
  let givenUp = false;
  /** How often the person has given one up. */
  let stops = 0;
  let closed = false;
  let over: Promise<unknown> = Promise.resolve();
  /** Where each drawing has its folder. Whatever lies there when none is made was left behind by one that was cut short. */
  const clean = (again = TIDIES_MOST): Promise<void> =>
    rm(resolve(parts.facts().chats, '..', 'drawing'), { recursive: true, force: true, maxRetries: 3 }).catch(() => {
      // A picture of the person's may be in it. The next one to begin takes it away too, and so does the next start of the app.
      if (again > 0) parts.later(TIDY_AGAIN, () => void (end === null && !closed && (over = over.then(() => clean(again - 1)))));
    });

  /**
   * The first of these places at which there is a picture that came there since `began` and is none of the two that were
   * given. What the model says is not taken for it: any other picture on this computer would be shown as its work. One that
   * only its words tell of has to lie in one of `its` folders; where its own tool says it put one (`made`), there one is.
   */
  async function firstOf(folder: string, places: readonly string[], made: readonly string[], its: readonly string[], given: ReadonlySet<string>, began: number): Promise<Uint8Array<ArrayBuffer> | null> {
    for (const place of places) {
      const whole = await pictureWhere(folder, place);
      if (whole === null || given.has(pathKey(whole)) || (await cameAt(whole)) < began) continue;
      if (!made.includes(place) && !(await Promise.all(its.map((one) => isInside(one, whole).catch(() => false)))).includes(true)) continue;
      const found = await pictureAt(whole);
      // Nobody can wear a film.
      if (found !== null && !isFilm(found.type)) return new Uint8Array(found.bytes);
    }
    return null;
  }

  /** Puts a picture the person gave where the one at work finds it. */
  async function given(folder: string, name: string, { type, bytes }: GivenPicture): Promise<Picture> {
    const path = join(folder, `${name}.${type === 'png' ? 'png' : 'jpg'}`);
    await writeFile(path, bytes);
    return { path, type, bytes };
  }

  /**
   * Starts the program of the one picked for this alone, says `words` to it, and hands on what came of its one turn while
   * the program is still there. Nothing is handed on of one that was given up.
   */
  async function alone<T>(
    { pick, access, told, words, pictures }: { readonly pick: Pick; readonly access: 'draw' | 'see'; readonly told: string; readonly words: string; readonly pictures: readonly Picture[] },
    folder: string,
    ended: Promise<NotDrawn>,
    takes: (came: Came) => T | Promise<T>,
  ): Promise<T | NoneDrawn> {
    const facts = parts.facts();
    const { vendor } = pick;
    const program = facts.programs[vendor];
    if (program === null) return { why: whyNone(facts, vendor) };
    const texts = new Map<string, string>();
    let long = 0;
    const made: string[] = [];
    let adapter: Adapter | null = null;
    const unwanted = new AbortController();
    void ended.then(() => adapter ?? unwanted.abort());
    let turnOver!: (how: Came['how']) => void;
    const turn = new Promise<Came['how']>((settle) => (turnOver = settle));
    const say = (said: Said): void => {
      if (said.type === 'session' && said.vendorSession !== null) parts.own(said.vendorSession);
      if (said.type === 'quota') parts.allowance(vendor, said);
      if (said.type === 'text') {
        long += said.text.length;
        if (long > SAID_MOST) return turnOver('cut-short');
        texts.set(said.message, ((texts.get(said.message) ?? '') + said.text).slice(0, DRESSED_MOST));
      }
      // Whatever it still asks for is more than it may.
      if (said.type === 'permission' || said.type === 'question') adapter?.refuse(said.request);
      if (said.type === 'turn-ended') turnOver(said.reason === 'completed' ? 'done' : said.reason === 'refused' || said.reason === 'declined' ? 'declined' : (said.trouble ?? 'cut-short'));
    };
    try {
      const shut = await shutFor(parts.ownSettings, vendor, folder);
      const start = parts.adapters[vendor]({
        program,
        folder,
        env: facts.env[vendor],
        vendorSession: null,
        once: true,
        model: pick.model,
        effort: pick.effort,
        access,
        mode: 'ask',
        shut,
        told,
        tools: null,
        say,
        made: (path) => void made.push(path),
        withdrawn: () => undefined,
        gone: turnOver,
        signal: unwanted.signal,
      });
      adapter = await start;
      adapter.send(words, pictures);
      const how = await Promise.race([turn, ended]);
      if (how === 'stopped' || how === 'too-long') {
        await leave(adapter, turn);
        return { why: how };
      }
      return await takes({ how, said: [...texts.values()], made });
    } catch (error) {
      const why = await Promise.race([ended, Promise.resolve(null)]);
      return { why: why ?? (error instanceof Unusable ? error.trouble : 'unknown') };
    } finally {
      await adapter?.close().catch(() => undefined);
    }
  }

  async function make(what: ToDraw, folder: string, ended: Promise<NotDrawn>): Promise<Drawn> {
    const { vendor, words } = what;
    // In the order its words speak of them (圖一, 圖二).
    const [both, told] =
      'tiles' in what ? [{ tiles: what.tiles, room: what.room }, toldFurnisher] : 'pose' in what ? [{ pose: what.pose, character: what.character }, toldPoser] : 'drawn' in what ? [{ drawn: what.drawn, character: what.character }, toldChanger] : [{ character: what.character, style: what.style }, toldPainter];
    const began = parts.now();
    const pictures = await Promise.all(Object.entries(both).map(([name, picture]) => given(folder, name, picture)));
    const isGiven = new Set(await Promise.all(pictures.map(async ({ path }) => pathKey((await pictureWhere(folder, path)) ?? path))));
    return alone({ pick: painterOf(parts.facts(), vendor), access: 'draw', told: told(pictures[0]!.path, pictures[1]!.path), words, pictures }, folder, ended, async ({ how, said, made }): Promise<Drawn> => {
      const places = [...placesIn(said.at(-1) ?? ''), ...made.toReversed(), ...placesIn(said.join('\n\n')), ...(await picturesSince(folder, began)).toReversed()];
      const bytes = await firstOf(folder, places, made, [folder, keptBy(vendor, parts.facts().env[vendor])], isGiven, began);
      // One that is there is there, whatever went wrong after it.
      if (bytes !== null) return { bytes };
      if (how !== 'done') return { why: how === 'cut-short' ? 'no-picture' : how };
      const spent = picturesSpent(said.join('\n\n'), parts.now());
      return spent === null ? { why: 'no-picture' } : { why: 'none-left', ...spent };
    });
  }

  async function dress({ kind, vendor, words, picture }: ToDress, folder: string, ended: Promise<NotDrawn>): Promise<Dressed> {
    // What a stranger wrote is read by one that has nothing of the person's about it, or by none.
    if (kind === 'skill' && vendor === 'grok' && (await isGrokManaged(parts.facts().env.grok))) return { why: 'declined' };
    const pictures = picture === null ? [] : [await given(folder, 'picture', picture)];
    return alone({ pick: dresserOf(parts.facts(), vendor), access: 'see', told: { look: toldDresser, room: toldArranger, skill: toldReader }[kind](picture !== null), words, pictures }, folder, ended, ({ how, said }): Dressed => {
      if (kind === 'skill') {
        // Half a look at what may do harm is none, and what was said on the way to the end is not what came of it.
        const last = said.findLast((one) => one.trim() !== '');
        return how !== 'done' ? { why: how === 'cut-short' ? 'no-answer' : how } : last === undefined ? { why: 'no-answer' } : { text: last };
      }
      if (how !== 'done' && how !== 'cut-short') return { why: how };
      // Also of one that was cut short: whether there is a character or a room in it is seen where it is read, and the last one counts.
      // It may have said more after it, and that may look like one: all that could be are handed on, the last ones first to have room.
      let room = DRESSED_MOST;
      const could = said.toReversed().filter((one) => one.includes('{') && (room -= one.length + 2) >= 0).toReversed();
      const text = could.length > 0 ? could.join('\n\n') : said.findLast((one) => one.trim() !== '');
      return text === undefined ? { why: 'no-answer' } : { text };
    });
  }

  /** Has `vendor` at one, with a folder of its own and `most` time for it. */
  async function one<T>(vendor: Vendor, most: number, does: (folder: string, ended: Promise<NotDrawn>) => Promise<T>): Promise<T | NoneDrawn> {
    // The one the person gave up may still be on its way out; and this one may be given up before it is.
    const at = stops;
    if (givenUp) await over;
    if (stops !== at) return { why: 'stopped' };
    if (end !== null) return { why: 'busy' };
    if (closed) return { why: 'stopped' };
    const why = outOf(parts.facts(), vendor, parts.now());
    if (why !== null) return { why };
    givenUp = false;
    by = vendor;
    const tidied = over;
    const ended = new Promise<NotDrawn>((settle) => (end = settle));
    const cancel = parts.later(most, () => end?.('too-long'));
    const work = (async (): Promise<T | NoneDrawn> => {
      try {
        await tidied;
        await clean();
        // By a short name: Grok keeps what it draws in there under a name made of the whole path once more, and Windows has no more than 260 letters for all of it.
        const folder = join(resolve(parts.facts().chats, '..', 'drawing'), parts.newId().slice(-8));
        await mkdir(folder, { recursive: true });
        return await does(folder, ended);
      } catch {
        return { why: 'unknown' };
      } finally {
        cancel();
        await clean();
        end = null;
        by = null;
      }
    })();
    over = work;
    return work;
  }

  return {
    draw: (what) => one(what.vendor, DRAW_TIME, (folder, ended) => make(what, folder, ended)),
    dress: (what) => one(what.vendor, DRESS_TIME, (folder, ended) => dress(what, folder, ended)),
    onPage: (what) =>
      one('claude', PAGE_TIME, (folder, ended) =>
        drawOnPage({ facts: parts.facts, ownSettings: parts.ownSettings, claude: parts.adapters.claude, own: parts.own, allowance: (said) => parts.allowance('claude', said) }, what, folder, ended),
      ),
    stop() {
      stops++;
      givenUp = end !== null;
      end?.('stopped');
    },
    isBy: (vendor) => by === vendor,
    tidy: async () => void (await (over = clean())),
    async over() {
      closed = true;
      await over;
    },
  };
}
