import { isNewer, type About, type Looked, type UpdateNow, type UpdateTrouble } from '../contracts/update.ts';
import { languageNow, tr } from '../words/tr.ts';

/** What the person is told of a newer one of the app, and what they can do about it. */

/** `does`: what the button does, as the page asks for it (`contracts/app-api.ts`). */
export type UpdateShown = { readonly name: string; readonly words: string; readonly button: { readonly name: string; readonly does: 'take' | 'go' | 'page' } | null };

const STILL = tr`現在還是原本的版本，可以照常用。`;
const TROUBLES: Readonly<Record<UpdateTrouble, { readonly name: string; readonly words: string }>> = {
  net: { name: tr`新版沒有下載完`, words: tr`可能是網路斷了一下。${STILL}` },
  file: { name: tr`新版下載壞了`, words: tr`下載到的檔案不對，已經丟掉，沒有用它。${STILL}` },
  disk: { name: tr`新版存不下來`, words: tr`看看硬碟還有沒有空間，至少要有 1.5 GB。${STILL}` },
  start: { name: tr`新版沒有裝成功`, words: tr`可能被防毒軟體擋住了。${STILL}` },
};

/** What is new in it, in the language of now, or as it was first written where it is not told in that. */
export function newsNow({ news, elsewhere }: About): readonly string[] {
  const language = languageNow();
  return (language === 'zh' ? undefined : elsewhere?.[language]) ?? news;
}

/** Whether the person is to be shown what is new in the app itself. `seen`: of which version they were shown it last, or began with; null: that was not kept yet, as before 1.0.1. */
export const newsDue = (version: string, seen: string | null, isFirstStart: boolean): boolean => !isFirstStart && (seen === null || isNewer(version, seen));

/** `busy`: something goes on that ends when the app is closed. Null: there is none. */
export function updateShown(update: UpdateNow, busy: boolean): UpdateShown | null {
  switch (update.is) {
    case 'none':
      return null;
    case 'there':
      return update.byItself
        ? { name: tr`有新版 ${update.version}`, words: tr`在背後下載，下載時可以繼續用。`, button: { name: tr`更新`, does: 'take' } }
        : { name: tr`有新版 ${update.version}`, words: tr`你用的是壓縮檔版，要自己換：下載後解壓縮到新的資料夾，關掉這個，再打開新的。對話和設定都會留著。`, button: { name: tr`打開下載頁`, does: 'page' } };
    case 'taking':
      return { name: tr`正在下載新版 ${update.version}`, words: tr`可以繼續用，下載好再告訴你。`, button: null };
    case 'ready':
      return {
        name: tr`新版 ${update.version} 下載好了`,
        words: busy ? tr`還有事情在進行，或終端機還開著，現在更新會中斷。可以等做完再按，這裡會一直等你。` : tr`會先關掉，裝好後自己打開，大約半分鐘。對話、設定和聊天裡還沒送出的字都會留著，分工板還沒儲存的修改不會。`,
        button: { name: tr`關掉並更新`, does: 'go' },
      };
    case 'failed':
      return { ...TROUBLES[update.why], button: { name: tr`再試一次`, does: 'take' } };
  }
}

/** What is said when the person looked for one themselves and there was none. */
export const LOOKED: Readonly<Record<Exclude<Looked, 'newer'>, string>> = { newest: tr`已經是最新的了。`, unknown: tr`現在問不到有沒有新版，晚點再試。` };
