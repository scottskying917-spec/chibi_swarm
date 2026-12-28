import type { Vendor } from '../../contracts/activity.ts';
import type { SetupRow } from '../../contracts/app-api.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { SetupSide } from './setup-screens.ts';
import { languageNow, sentences, tr } from '../../words/tr.ts';

/** Its program is there, and nobody is signed in. */
const isOut = (step: SetupStep): boolean => step === 'signed-out' || step === 'lapsed';
/** How far one of the four is on its way to working here, and what the person is told and can do about it. */
export type SetupStep = 'checking' | 'missing' | 'installing' | 'failed' | 'signed-out' | 'lapsed' | 'signing-in' | 'unsure' | 'cut-off' | 'ready' | 'updating' | 'not-updated';

/** `sides`: what the screens tell, where that is known: a program can be there while its installer is still at work. */
export function stepOf(vendor: Vendor, vendors: readonly VendorState[], setups: readonly SetupRow[], sides?: ReadonlyMap<string, SetupSide>): SetupStep {
  const state = vendors.find((one) => one.vendor === vendor);
  const row = setups.find((one) => one.vendor === vendor);
  // One whose newer one did not get into its place still has the one it had, as a rule.
  if (row?.does === 'update') return row.stands === 'going' ? 'updating' : state?.installed === false ? 'failed' : 'not-updated';
  if (state?.signedIn === 'yes' && row?.renews !== true) return 'ready';
  if (row?.stands === 'going') return state?.installed === true && sides?.get(row.terminal)?.isIn !== false ? 'signing-in' : 'installing';
  if (state === undefined || state.checkedAt === null) return 'checking';
  if (!state.installed) return row === undefined ? 'missing' : 'failed';
  return state.signedIn === 'no' ? (state.lapsed === true ? 'lapsed' : 'signed-out') : state.cutOff === true ? 'cut-off' : 'unsure';
}

/** `chip`: in two or three words. `pose`: the picture of the character that goes with it; `wave`: it waves to the person, which it does once it is signed in and not before. `does`: what the button over the words begins. */
export type StepShown = { readonly chip: string; readonly words: string; readonly pose: string; readonly does: SetupRow['does'] | null };
export const STEPS: Readonly<Record<SetupStep, StepShown>> = {
  checking: { chip: tr`檢查中…`, words: tr`正在看這台電腦有沒有裝好、登入了沒。`, pose: 'search', does: null },
  missing: { chip: tr`還沒安裝`, words: tr`會自動從官方網站安裝，裝好接著登入你的帳號。`, pose: 'sleep', does: 'install' },
  installing: { chip: tr`安裝中…`, words: tr`正在安裝，裝好會接著登入。`, pose: 'lift1', does: null },
  failed: { chip: tr`沒裝成功`, words: tr`安裝沒有完成，可能是網路，或防毒軟體擋住了。`, pose: 'oops', does: 'install' },
  'signed-out': { chip: tr`只差登入`, words: tr`程式已經裝好了，再登入你的帳號就能用。`, pose: 'stand', does: 'sign-in' },
  lapsed: { chip: tr`登入失效了`, words: tr`之前登入過，現在不能用了。再登入一次你的帳號就好。`, pose: 'oops', does: 'sign-in' },
  'signing-in': { chip: tr`等你登入…`, words: tr`在瀏覽器登入好，這裡會自己打勾。`, pose: 'wish', does: null },
  unsure: { chip: tr`裝好了`, words: tr`看不出登入了沒，先當作可以用。不能用的話，再登入一次。`, pose: 'stand', does: 'sign-in' },
  'cut-off': { chip: tr`連不上`, words: tr`登入過了，但連不到它的服務，可能是這個網路擋住了。換個網路，再按上面的「再檢查一次」。`, pose: 'think', does: 'sign-in' },
  ready: { chip: tr`✓ 可以用`, words: '', pose: 'wave', does: null },
  updating: { chip: tr`更新中…`, words: tr`正在換成新版，好了會自己接著用。`, pose: 'lift1', does: null },
  'not-updated': { chip: tr`沒更新成功`, words: tr`可能是它還在別的視窗裡開著、網路斷了，或安裝來源還沒有這一版。原本的通常還能用。`, pose: 'oops', does: 'update' },
};
/** What is said and shown in place of that while the program asks something, or when nothing new came from it for a while. */
export const NEEDS: Readonly<Record<'asks' | 'quiet', { readonly chip: string; readonly pose: string }>> = {
  asks: { chip: tr`要你回答`, pose: 'raise' },
  quiet: { chip: tr`有點久了`, pose: 'think' },
};
export const DOES_WORDS: Readonly<Record<SetupRow['does'], string>> = { install: tr`安裝`, 'sign-in': tr`登入`, 'sign-in-code': tr`換一種方式登入`, update: tr`更新` };
/** Who can be signed in to by a code as well, and may have to be: Grok's own page can say that all is done while its program never hears of it. */
export const BY_CODE: readonly Vendor[] = ['grok'];
/** Whether something is under way that the person has to see to. */
export const isWaiting = (step: SetupStep): boolean => step === 'installing' || step === 'signing-in' || step === 'updating';

/** An installation that nothing new came from for this long may be waiting for the person, in words the app does not know. */
export const QUIET_MS = 90_000;
/** The same while something is being fetched, of which the installers say nothing until it is there. */
export const LOADING_MS = 5 * 60_000;
/** How long an installation takes as a rule, at the most. */
const USUAL_MS = 3 * 60_000;
/** Whether the person has to look at the screen of what is under way, and why. */
export function needOf(step: SetupStep, row: SetupRow | undefined, side: SetupSide | undefined, now: number): keyof typeof NEEDS | null {
  if (row?.stands !== 'going' || !isWaiting(step)) return null;
  if (side?.asks === true) return 'asks';
  return step !== 'signing-in' && now - (side?.heardAt ?? row.began) >= (side?.loads === false ? QUIET_MS : LOADING_MS) ? 'quiet' : null;
}

/** As on a clock that counts up: 0:42. */
export const clockWords = (ms: number): string => `${Math.floor(Math.max(0, ms) / 60_000)}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, '0')}`;
const quietWords = (ms: number): string => (ms < 120_000 ? tr`1 分半` : tr`${Math.floor(ms / 60_000)} 分鐘`);

/** What is said on a card while something is under way there. */
export function underWay(step: SetupStep, row: SetupRow, side: SetupSide | undefined, now: number): string {
  const need = needOf(step, row, side, now);
  if (need === 'asks') return tr`官方程式在問你問題。按「看細節」，照它問的回答。`;
  if (need === 'quiet') return sentences(tr`已經 ${quietWords(now - (side?.heardAt ?? row.began))}沒有新動靜。按「看細節」看看它是不是在等你回答。`, step === 'updating' && tr`按「取消」會停在一半，可能要再更新一次才能用。`);
  const spent = now - row.began;
  if (step === 'installing') return spent < USUAL_MS ? tr`通常 1 到 3 分鐘，已經過 ${clockWords(spent)}。可以先去做別的事。` : tr`已經過 ${clockWords(spent)}。網路慢的時候會比較久，可以先去做別的事。`;
  const { vendor } = row;
  if (step === 'updating') return tr`通常不到 3 分鐘，已經過 ${clockWords(spent)}。${NAMES[vendor]} 更新好才會再接工作。你可以先去做別的事，只要先別關掉 App。`;
  if (row.does === 'sign-in-code') return tr`按「打開登入頁」，確認代碼和下面畫面裡的一樣再登入，這裡會自己打勾。`;
  const more = vendor === 'grok' ? tr`瀏覽器說好了卻沒打勾，就換一種方式。` : vendor === 'claude' ? tr`跳到選方案的頁面，表示這個帳號是免費版，Claude Code 不能用。要你貼代碼的話，按「看細節」貼在那裡。` : '';
  return tr`瀏覽器會打開 ${NAMES[vendor]} 的登入頁。登入好，這裡會自己打勾。${more}`;
}
/** Why something could not even be begun. */
export type NoStart = 'busy' | 'at-work' | 'cannot';
export const NO_START: Readonly<Record<NoStart, string>> = {
  busy: tr`開著的終端機太多了。先到聊天室，把不用的終端機結束（在裡面輸入 /exit），再按一次。`,
  'at-work': tr`它還在做事，或它的終端機還開著。等它做完、把終端機結束，再按一次更新。`,
  cannot: tr`在 App 裡開不了安裝。請照官方說明自己裝，裝好再按「再檢查一次」。`,
};
const NO_UPDATE = tr`在 App 裡開不了更新。請照官方說明自己更新，再按「再檢查一次」。`;
/** What is said where this could not be begun. */
export const noStart = (why: NoStart, does: SetupRow['does']): string => (why === 'cannot' && does === 'update' ? NO_UPDATE : NO_START[why]);
const DAY = 24 * 60 * 60_000;
/** A sign-in that ends is told of this many days before. */
const DAYS_BEFORE = 3;
/** When a sign-in ends, in words, for one that soon does; null for every other. */
export function endsSoon({ signedIn, until }: Pick<VendorState, 'signedIn' | 'until'>, now: number): string | null {
  if (signedIn !== 'yes' || until === undefined) return null;
  const days = Math.ceil((Date.parse(until) - now) / DAY);
  return days > DAYS_BEFORE ? null : days <= 1 ? tr`一天內到期` : tr`再 ${days} 天到期`;
}

/** What is said on a card where the last try came to nothing; null where what the step says is all. */
export function afterTry(step: SetupStep, row: SetupRow | undefined): string | null {
  if (row === undefined || row.stands === 'going') return null;
  if (row.stands === 'never') return noStart('cannot', row.does);
  if (!isOut(step)) return null;
  return row.vendor === 'claude' ? tr`沒有登入成功。Claude 的免費版不能用 Claude Code，要付費方案才行；沒有的話，先接 GPT 或 Gemini，免費版就能用。` : tr`剛才沒有登入成功。程式已經裝好了，不用重裝，再登入一次就好。`;
}

/** What is said over the screen of one, for a person who does not know what it is. */
export function overScreen(step: SetupStep, row: SetupRow, side: SetupSide | undefined, now: number): string {
  const name = NAMES[row.vendor];
  if (step === 'not-updated') return tr`${name} 沒更新成功，原因通常在最後幾行。`;
  if (row.stands !== 'going') return step === 'failed' ? tr`${name} 沒裝成功，原因通常在最後幾行。` : isOut(step) ? tr`${name} 沒有登入成功，原因通常在最後幾行。` : step === 'cut-off' ? tr`${name} 裝好了，但連不到它的服務。` : tr`${name} 裝好了。`;
  if (step === 'ready') return tr`${name} 可以用了，正在收尾。`;
  const need = needOf(step, row, side, now);
  if (need === 'asks') return tr`${name} 在等你回答：點一下下面的畫面，照它問的打字，再按 Enter。`;
  if (need === 'quiet') return tr`${name} 有一陣子沒有新動靜。它如果在問問題，點一下下面的畫面，打字回答再按 Enter。`;
  if (step === 'installing' || step === 'updating')
    return sentences(step === 'updating' ? tr`${name} 正在更新，先別關掉 App，其他什麼都不用做。` : tr`${name} 正在安裝，不用做任何事。`, tr`這裡是官方程式自己說的話，點裡面不會讓它停下來。`);
  if (row.does === 'sign-in-code') return tr`打開 ${name} 的登入頁，確認代碼和下面的一樣再登入。`;
  return sentences(tr`在瀏覽器登入 ${name}，登入好這裡會自己打勾。`, row.vendor === 'claude' && tr`要你貼代碼的話，點一下下面的畫面貼上，再按 Enter。`);
}

/** The two things there are to do, and how each stands. Null at a step where they say nothing. */
export type Mark = 'done' | 'now' | 'bad' | 'todo';
export const MARKS: Readonly<Record<SetupStep, readonly [Mark, Mark] | null>> = {
  checking: null,
  missing: null,
  unsure: null,
  'cut-off': null,
  installing: ['now', 'todo'],
  failed: ['bad', 'todo'],
  'signed-out': ['done', 'todo'],
  lapsed: ['done', 'bad'],
  'signing-in': ['done', 'now'],
  ready: ['done', 'done'],
  updating: null,
  'not-updated': null,
};
export const MARK_WORDS: Readonly<Record<Mark, string>> = { done: tr`完成`, now: tr`進行中`, bad: tr`沒有成功`, todo: tr`還沒開始` };

/** What the office says of them while the person is there, the one that needs the person first. Null when nothing goes on. */
export function awayWords(vendors: readonly VendorState[], setups: readonly SetupRow[], sides: ReadonlyMap<string, SetupSide>, now: number): { readonly row: SetupRow; readonly words: string } | null {
  const all = setups.map((row) => {
    const step = stepOf(row.vendor, vendors, setups, sides);
    const need = needOf(step, row, sides.get(row.terminal), now);
    const name = NAMES[row.vendor];
    if (need === 'asks') return { row, rank: 0, words: tr`${name} 在等你回答` };
    if (step === 'not-updated') return { row, rank: 1, words: tr`${name} 沒更新成功` };
    if (row.stands !== 'going') return { row, rank: 1, words: step === 'failed' ? tr`${name} 沒裝成功` : isOut(step) ? tr`${name} 還差登入` : step === 'cut-off' ? tr`${name} 裝好了，但連不上` : tr`${name} 裝好了` };
    if (step === 'ready') return { row, rank: 4, words: tr`${name} 可以用了` };
    if (need === 'quiet') return { row, rank: 2, words: step === 'updating' ? tr`${name} 更新得有點久` : tr`${name} 裝得有點久` };
    if (step === 'updating') return { row, rank: 4, words: tr`${name} 更新中…` };
    return step === 'signing-in' ? { row, rank: 3, words: tr`${name} 在等你登入` } : { row, rank: 4, words: tr`${name} 安裝中…` };
  });
  return all.toSorted((a, b) => a.rank - b.rank)[0] ?? null;
}

/** What is said on the card of one that can be used, in sentences none of which is to be broken where that can be helped. `updated`: what is said of the newer one that has just taken its place. Which one it is it says itself, unless there is a newer one: then that is said beside the other. */
export function readyWords({ models, version, newer }: Pick<VendorState, 'models' | 'version' | 'newer'>, first: boolean, updated: string | undefined): readonly string[] {
  const found = models.length === 0 ? [] : [tr`找到 ${models.length} 個模型。`];
  if (first) return [tr`醒來了！`, ...found];
  if (updated !== undefined) return [tr`${updated}。`, ...found];
  return [models.length === 0 ? tr`已經登入。` : tr`已經登入，找到 ${models.length} 個模型。`, ...(version === null || newer !== undefined ? [] : [tr`版本 ${version}。`])];
}
/** What is said of one that a newer one was put in the place of, once its row is gone; null when that is not how it went. */
export function updatedWords(gone: SetupRow, vendors: readonly VendorState[]): string | null {
  const state = vendors.find((one) => one.vendor === gone.vendor);
  return gone.does === 'update' && state?.installed === true && state.version !== null && state.newer === undefined ? tr`更新好了，現在是 ${state.version}` : null;
}
/** Those that a newer one is there for and nothing is being done about, but for the ones the person has been told of already (`put`: up to which version of each). */
export const newerOnes = (vendors: readonly VendorState[], setups: readonly SetupRow[], put: Readonly<Partial<Record<Vendor, string>>>): readonly VendorState[] =>
  vendors.filter(({ vendor, newer }) => newer !== undefined && newer !== put[vendor] && !setups.some((row) => row.vendor === vendor));
/** What the office says of them. */
export const newerWords = (them: readonly VendorState[]): string => tr`${them.map(({ vendor }) => NAMES[vendor]).join(tr`、`)} 有新版${them.length === 1 ? ` ${them[0]!.newer}` : ''}`;

/**
 * The account each of them is signed in to with, and whether one that costs nothing will do: Claude Code is no part of the
 * free plan, Codex and Antigravity are (their own pages, 2026-12-28). Of Grok's free one its pages say nothing for certain.
 */
/** What is said of a step where nothing was tried yet. Before signing in: with which account, for not every one will do. */
export const stepWords = (step: SetupStep, vendor: Vendor): string => (step === 'signed-out' ? sentences(STEPS[step].words, tr`需要：${ACCOUNTS[vendor]}`) : STEPS[step].words);
export const ACCOUNTS: Readonly<Record<Vendor, string>> = { claude: tr`Claude 付費方案，免費版不能用`, gpt: tr`ChatGPT 帳號，免費版也可以`, gemini: tr`Google 帳號，免費版也可以`, grok: tr`X 或 Grok 帳號，免費版可能只能少量試用` };
/** Where the vendor itself says how it is done. */
export const DOCS: Readonly<Record<Vendor, string>> = {
  claude: `https://code.claude.com/docs/${{ zh: 'zh-TW', en: 'en', ja: 'ja' }[languageNow()]}/setup`,
  gpt: 'https://developers.openai.com/codex/cli',
  gemini: 'https://antigravity.google/docs/getting-started',
  grok: 'https://docs.x.ai/build/overview',
};
