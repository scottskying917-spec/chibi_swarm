/**
 * The page's one way to the main process: `window.chibi` with `ask`, `listen` and `hand` (`contracts/app-api.ts`). It passes
 * on and nothing else: what is asked is checked where it arrives. Only a file's place is found here, for the main process alone. A page in a sandbox takes only a CommonJS script here.
 */
const { contextBridge, ipcRenderer, webUtils } = require('electron') as typeof import('electron');

contextBridge.exposeInMainWorld('chibi', {
  ask: (ask: unknown): Promise<unknown> => ipcRenderer.invoke('chibi:ask', ask),
  hand: (file: File): Promise<unknown> => ipcRenderer.invoke('chibi:hand', webUtils.getPathForFile(file)),
  listen(told: (news: unknown) => void): () => void {
    const hear = (_event: unknown, news: unknown): void => told(news);
    ipcRenderer.on('chibi:news', hear);
    return () => void ipcRenderer.removeListener('chibi:news', hear);
  },
});
