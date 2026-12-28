import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import type { Vendor } from '../contracts/activity.ts';
import { isNewer, VERSION } from '../contracts/update.ts';
import { valueOf } from './places.ts';

/**
 * Which version of each vendor's own program is the newest, as the vendor itself tells it to its own updater. It is
 * only looked at: nothing is fetched to be run, and the number is only ever shown and compared. The addresses are the
 * ones the four programs use themselves (looked at 2026-12-25).
 */

/** Which of the two lines of its versions Claude Code follows: every one, or those of about a week ago. */
export type Follows = 'latest' | 'stable';
/** Where a vendor tells it; null: there is nowhere to look. */
export type NewestAt = (vendor: Vendor, follows: Follows) => string | null;

export const ownNewest =
  (arch: string): NewestAt =>
  (vendor, follows) =>
    ({
      claude: `https://downloads.claude.ai/claude-code-releases/${follows}`,
      gpt: 'https://releases.openai.com/codex/channels/latest',
      gemini: `https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/windows_${arch === 'arm64' ? 'arm64' : 'amd64'}.json`,
      grok: 'https://x.ai/cli/stable',
    })[vendor];

/** How each of them writes it. */
const READS: Readonly<Record<Vendor, (text: string) => string>> = {
  claude: (text) => text,
  gpt: (text) => z.object({ tag_name: z.string() }).parse(JSON.parse(text)).tag_name.replace(/^(?:rust-)?v/, ''),
  gemini: (text) => z.object({ version: z.string() }).parse(JSON.parse(text)).version,
  grok: (text) => text,
};
/** The version in what a vendor answered; null when there is none in it. */
export function versionIn(vendor: Vendor, text: string): string | null {
  try {
    const version = READS[vendor](text).trim();
    return VERSION.test(version) ? version : null;
  } catch {
    return null;
  }
}

const ClaudeSettings = z.object({ autoUpdatesChannel: z.unknown().optional(), env: z.record(z.string(), z.unknown()).optional().catch(undefined) });
const isSet = (value: unknown): boolean => /^(?:1|true|yes|on)$/i.test(String(value ?? ''));
/** Which versions the person has their Claude Code follow; null: it is to stay as it is, which its own updater keeps to as well. Of its settings only this is looked at. */
export async function claudeFollows(env: Readonly<Record<string, string | undefined>>, home: string): Promise<Follows | null> {
  const text = await readFile(join(valueOf(env, 'CLAUDE_CONFIG_DIR') || join(home, '.claude'), 'settings.json'), 'utf8').catch(() => '{}');
  let settings: z.infer<typeof ClaudeSettings> = { autoUpdatesChannel: undefined };
  try {
    settings = ClaudeSettings.parse(JSON.parse(text));
  } catch {
    // Settings nobody can read say nothing.
  }
  if (isSet(valueOf(env, 'DISABLE_UPDATES')) || isSet(settings.env?.DISABLE_UPDATES)) return null;
  return settings.autoUpdatesChannel === 'stable' ? 'stable' : 'latest';
}

export type NewestOnes = {
  /** The newest one of this vendor's program, where that is newer than `version`; null when it is not, or not known. */
  than(vendor: Vendor, version: string | null): string | null;
  /** Looks now and then by itself, or not any more. */
  byItself(on: boolean): void;
  look(): Promise<void>;
  stop(): void;
};

/** A little after the start, which has enough to do, and after the look for a newer one of the app itself. */
export const FIRST_NEWEST = 20_000;
export const NEWEST_EVERY = 6 * 60 * 60_000;
/** An answer that is not there by then is not waited for. */
export const ANSWER_MOST = 20_000;
/** The longest of them, Codex's, is 58,000 characters long. */
const TEXT_MOST = 400_000;

export function createNewest({ at, there, follows, fetch, later, told }: {
  /** Null: there is nowhere to look. */
  readonly at: NewestAt | null;
  /** Those whose program is on this computer: no other vendor is asked anything. */
  there(): readonly Vendor[];
  follows(): Promise<Follows | null>;
  fetch(url: string, how: { readonly signal: AbortSignal }): Promise<Response>;
  later(run: () => void, ms: number): () => void;
  /** Something of it is another than before. */
  told(): void;
}): NewestOnes {
  const known = new Map<Vendor, string>();
  const ending = new AbortController();
  let looking: Promise<void> | null = null;
  let cancel: (() => void) | null = null;

  async function read(url: string): Promise<string> {
    const giveUp = new AbortController();
    const done = later(() => giveUp.abort(), ANSWER_MOST);
    try {
      const reply = await fetch(url, { signal: AbortSignal.any([giveUp.signal, ending.signal]) });
      if (!reply.ok || reply.body === null) return '';
      const words = new TextDecoder();
      let text = '';
      for (const pieces = reply.body.getReader(); ; ) {
        const { done: over, value } = await pieces.read();
        if (over) return text;
        text += words.decode(value, { stream: true });
        if (text.length > TEXT_MOST) return '';
      }
    } finally {
      done();
      // Whatever has not come yet is of no use.
      giveUp.abort();
    }
  }

  async function lookNow(where: NewestAt): Promise<void> {
    const line = await follows();
    const before = JSON.stringify([...known]);
    await Promise.all(
      there().map(async (vendor) => {
        if (vendor === 'claude' && line === null) return void known.delete(vendor);
        const url = where(vendor, line ?? 'latest');
        // One that cannot be reached just now leaves what was known of it.
        const version = url === null ? null : versionIn(vendor, await read(url).catch(() => ''));
        if (version !== null) known.set(vendor, version);
      }),
    );
    if (!ending.signal.aborted && JSON.stringify([...known]) !== before) told();
  }

  const look = (): Promise<void> => {
    if (at === null || ending.signal.aborted) return Promise.resolve();
    looking ??= lookNow(at).catch(() => undefined).finally(() => (looking = null));
    return looking;
  };
  const again = (ms: number): void => {
    cancel = later(() => {
      void look();
      again(NEWEST_EVERY);
    }, ms);
  };
  const halt = (): void => {
    cancel?.();
    cancel = null;
  };

  return {
    than(vendor, version) {
      const newest = known.get(vendor);
      return newest !== undefined && version !== null && isNewer(newest, version) ? newest : null;
    },
    byItself(on) {
      if (!on) halt();
      else if (at !== null && cancel === null && !ending.signal.aborted) again(FIRST_NEWEST);
    },
    look,
    stop() {
      halt();
      ending.abort();
    },
  };
}
