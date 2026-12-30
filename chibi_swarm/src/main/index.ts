// First of all: what is loaded after it says some of its words as it is loaded.
import { BEGUN_IN } from './own-language.ts';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, powerSaveBlocker, protocol, screen, shell, utilityProcess, type IpcMainInvokeEvent } from 'electron';
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, realpathSync } from 'node:fs';
import { mkdir, readFile, rename, statfs } from 'node:fs/promises';
import { homedir, release, tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { AppAsk, ASK_CHANNEL, HAND_CHANNEL, NEWS_CHANNEL, type AppNews } from '../contracts/app-api.ts';
import type { FromHost } from '../contracts/host.ts';
import { LANGUAGE_ENV, LANGUAGE_QUERY } from '../contracts/language.ts';
import type { FromTerminals } from '../contracts/terminal.ts';
import { barHeight, FIRST_BAR, windowColours } from '../domain/window-colour.ts';
import { fitOn, LEAST, within } from '../domain/window-fit.ts';
import { NAMES } from '../domain/name-tags.ts';
import { closeGuard } from './close-guard.ts';
import { giveWay, startAlone } from './give-way.ts';
import type { HostProcess } from './host-link.ts';
import { bringToFront, noticeOf } from './notices.ts';
import { createOfficeApp, type OfficeApp } from './office-app.ts';
import { placesOf } from './places.ts';
import type { Program } from './programs.ts';
import { ownNewest, type NewestAt } from './newest.ts';
import { createPageAnew } from './page-anew.ts';
import { scriptProgram } from './setup.ts';
import type { TerminalProcess } from './term-link.ts';
import { GITHUB, sourceAt, type UpdateSource } from './updates.ts';
import { openVoiceTyping } from './voice-typing.ts';
import { languageNow, tr } from '../words/tr.ts';

/** This file runs from `dist/node/main`. */
const APP_ROOT = resolve(import.meta.dirname, '..', '..', '..');
const PAGES = join(APP_ROOT, 'dist', 'renderer');
const PAGE = 'app://chibi/index.html';
/** The head of each of the four, as Windows can show it in a notification: it reads no picture of the page's form. */
const FACES = join(APP_ROOT, 'build', 'faces');
const PRELOAD = join(import.meta.dirname, '..', 'preload', 'index.cjs');
const CHAT_HOST = join(import.meta.dirname, '..', 'chat-host', 'index.js');
const TERM_HOST = join(import.meta.dirname, '..', 'term-host', 'index.js');
const TOOL_SERVER = join(import.meta.dirname, '..', 'chat-host', 'tool-server.js');
/** The hook that the vendors' programs run by themselves. */
const HOOK = join(import.meta.dirname, '..', 'hook', 'index.js');
/** What Windows knows the app by, as in electron-builder.yml. One started from its source is another app to it. */
const APP_ID = app.isPackaged ? 'com.chibi-swarm.app' : 'com.chibi-swarm.app.dev';

/** Tests set CHIBI_SWARM_DATA_DIR so a run never shares a profile or the single-window lock with the user's window. */
const dataDir = process.env.CHIBI_SWARM_DATA_DIR;
/** Which pictures the measuring stage loads at start (`all`, or `3/10`). Read in an isolated run only, and only in that form. */
const askedLoad = dataDir ? process.env.CHIBI_SWARM_STAGE_LOAD : undefined;
const stageLoad = askedLoad !== undefined && /^(all|none|\d{1,4}\/\d{1,4})$/.test(askedLoad) ? askedLoad : undefined;
/** Whether the page shows the room alone, with nothing around it: for what is asked of the stage itself, and for measuring. Read in an isolated run only. */
const bare = dataDir !== undefined && process.env.CHIBI_SWARM_BARE === '1';

/** Whether the page meets a new person, as it does a user. An isolated run has a new person every time, so there only where it is asked for. */
const welcome = dataDir !== undefined && process.env.CHIBI_SWARM_WELCOME === '1';

/**
 * What an isolated run's stand-ins run in where they are in a terminal: this app itself, which runs them elsewhere, is no
 * program for a terminal on Windows and can neither read nor write there. Read in an isolated run only.
 */
const terminalNode = dataDir ? process.env.CHIBI_SWARM_TERMINAL_NODE : undefined;

/** An isolated run looks for a newer one of the app at an address of this computer's alone, and nowhere unless it is given one. One run from its sources is none that a newer one could replace. */
const askedUpdates = dataDir ? process.env.CHIBI_SWARM_UPDATES : undefined;
const ownUpdates = askedUpdates !== undefined && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(askedUpdates) ? sourceAt(askedUpdates) : null;
const updateSource: UpdateSource | null = dataDir ? ownUpdates : app.isPackaged ? GITHUB : null;
/** The same for where the vendors tell which of their own programs is the newest. */
const askedNewest = dataDir ? process.env.CHIBI_SWARM_NEWEST : undefined;
const newest: NewestAt | null = dataDir === undefined ? ownNewest(process.arch) : askedNewest !== undefined && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(askedNewest) ? (vendor) => `${askedNewest}/${vendor}` : null;
/** Whether the app was put here by the program that installs it, which leaves the one that takes it off again beside it. */
const installed = dataDir ? process.env.CHIBI_SWARM_INSTALLED === '1' : process.platform === 'win32' && existsSync(join(dirname(process.execPath), `Uninstall ${basename(process.execPath)}`));

/** The pages of the stage alone have no office behind them: nothing is read, and they can ask for nothing. */
const stageOnly = bare || stageLoad !== undefined;

/**
 * Tests and measurements start the app in an isolated run with `--out-of-the-way`, so that a round of them can run while the person works
 * on the same computer: the window is wholly see-through, the mouse goes through it to what is behind, it never takes
 * the keyboard and is not in the taskbar, and it draws as it would in sight. (Not a place beyond the screens: there
 * Windows makes a window with this title bar 16 by 8 points too large once its size is set.) A switch and not a
 * setting: nothing left behind in the environment can hide a user's window. And in an isolated run only: a window
 * nobody can see, beside the person's own, would work on the same conversations as that one.
 */
const outOfTheWay = Boolean(dataDir) && app.commandLine.hasSwitch('out-of-the-way');

/** `fetch` refuses `file:` pages, so the window's pages come through a scheme of the app's own. */
// What the browser makes of the page's scripts is kept, so that it need not read through all of them at each start: it
// shows the page in 0.4 s and not 0.75 s (measured 2026-12-29).
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);

const notFound = () => new Response('not found', { status: 404 });

/** What the pages are made of. A module script is only run when it is served as JavaScript. */
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
};

/** Whether `to` is a file or folder under `root`, going by the two names. */
function isUnder(root: string, to: string): boolean {
  const path = relative(root, to);
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
}

let pagesOnDisk: string | undefined;
/** The folder with the pictures of the looks the person made: set once it is known where the app keeps its things. */
let lookPictures: string | undefined;
/** And the one with what was drawn for them. */
let drawnPictures: string | undefined;
/** And the one with the furniture that was. */
let piecePictures: string | undefined;
/** What the page asks such a picture by: what is in it, and nothing else that could be part of a path. */
const OWN_PICTURE = /^\/(own|drawn|made)\/([0-9a-f]{64}\.(?:webp|png|jpg))$/;

/** The PDF that is looked at, and what the page asks for it by. */
let heldPdf: { readonly at: string; readonly bytes: Uint8Array<ArrayBuffer> } | null = null;

/** Serves the files under `dist/renderer`, the pictures of the person's own looks, what was drawn for them and their own furniture, and nothing outside these; and the PDF that is looked at. */
async function servePage(request: Request): Promise<Response> {
  try {
    const { host, pathname } = new URL(request.url);
    if (host !== 'chibi') return notFound();
    if (pathname === heldPdf?.at) return new Response(heldPdf.bytes, { headers: { 'content-type': 'application/pdf', 'x-content-type-options': 'nosniff' } });
    const [, whose, name] = OWN_PICTURE.exec(pathname) ?? [];
    if (name !== undefined) {
      const folder = whose === 'own' ? lookPictures : whose === 'made' ? piecePictures : drawnPictures;
      if (folder === undefined) return notFound();
      const file = realpathSync(join(folder, name));
      if (!isUnder(realpathSync(folder), file)) return notFound();
      return new Response(await readFile(file), { headers: { 'content-type': CONTENT_TYPES[extname(name)]! } });
    }
    const named = resolve(PAGES, `.${decodeURIComponent(pathname)}`);
    if (!isUnder(PAGES, named)) return notFound();
    // A link or junction inside the folder can point out of it, so the check that counts is on where the file really is.
    pagesOnDisk ??= realpathSync(PAGES);
    const file = realpathSync(named);
    if (!isUnder(pagesOnDisk, file)) return notFound();
    // Read here and handed over whole, as it is: a copy of each lay about after the start, 25 MB in all. Passing the
    // request on to `net.fetch` left about 2 MB behind in this process for every forty pictures served, and never gave
    // it back (measured 2026-12-20 over 72 room changes).
    const body = extname(file) === '.html' ? pageAnew.withLook(await readFile(file, 'utf8')) : await readFile(file);
    return new Response(body, { headers: { 'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' } });
  } catch {
    return notFound();
  }
}

/** An isolated run can be told how much room the screen has, as `1280x672`: what a smaller one shows is looked at on any. */
const askedRoom = dataDir ? /^(\d{3,4})x(\d{3,4})$/.exec(process.env.CHIBI_SWARM_ROOM ?? '') : null;
const roomOf = (display: Electron.Display): Electron.Rectangle => (askedRoom === null ? display.workArea : { ...display.workArea, width: Number(askedRoom[1]), height: Number(askedRoom[2]) });

/** The window as its screen has room for it: when it opens, when it is moved to another by hand or by keys, and when that one changes, as it does for whoever sees it from afar. */
function fitScreen(window: BrowserWindow, fitted: (zoom: number) => void): void {
  let last = 0;
  /** The screen it was fitted for, by its id. */
  let on: number | null = null;
  let isDragged = false;
  const fit = (): void => {
    if (window.isDestroyed()) return;
    const display = screen.getDisplayMatching(window.getBounds());
    on = display.id;
    const room = roomOf(display);
    const { zoom, least } = fitOn(room);
    if (zoom !== last) {
      last = zoom;
      window.setMinimumSize(least.width, least.height);
      window.webContents.setZoomFactor(zoom);
      fitted(zoom);
    }
    if (window.isMaximized() || window.isMinimized() || window.isFullScreen()) return;
    const place = within(window.getBounds(), room, least);
    if (place !== null) window.setBounds(place);
  };
  // Only what is moved by hand is told of beforehand, and it is left alone until it is let go.
  window.on('will-move', () => (isDragged = true));
  window.on('moved', () => {
    isDragged = false;
    fit();
  });
  // By Win+Shift and an arrow it is on another screen at once, and nothing says that it has been moved but this.
  window.on('move', () => {
    if (!isDragged && screen.getDisplayMatching(window.getBounds()).id !== on) fit();
  });
  // As large as the whole screen, or put away, it is left as it is: its own size is seen to when it has that again.
  window.on('unmaximize', fit);
  window.on('restore', fit);
  screen.on('display-metrics-changed', fit);
  screen.on('display-removed', fit);
  window.once('closed', () => {
    screen.off('display-metrics-changed', fit);
    screen.off('display-removed', fit);
  });
  // The page has the size of its address: a page opened anew, or the first once it is there, is told again.
  window.webContents.on('dom-ready', () => window.webContents.setZoomFactor(last));
  fit();
}

/**
 * On Windows the page's top bar is the window's title bar: the window's own bar is hidden, and its three buttons are
 * drawn over the top bar's right end in the bar's colours and at its height. The page says its bar's colour as its
 * theme colour; the buttons start in the colours of the look the app opens with, so that no white bar flashes first.
 * Gives what is to be told how much smaller the page is drawn, for the buttons to be as high as its bar still.
 */
function joinTopBar(window: BrowserWindow): (zoom: number) => void {
  window.webContents.on('did-change-theme-color', (_event, said) => {
    const colours = windowColours(said);
    if (colours) window.setTitleBarOverlay(colours);
  });
  let zoom = 1;
  let height = barHeight(LEAST.width);
  const fits = (): void => {
    const now = Math.round(barHeight(window.getContentBounds().width / zoom) * zoom);
    if (now === height) return;
    height = now;
    window.setTitleBarOverlay({ height });
  };
  window.on('resize', fits);
  // It may have begun as wide as it was left.
  fits();
  return (now) => {
    zoom = now;
    fits();
  };
}

let window: BrowserWindow | null = null;
const tell = (news: AppNews): void => {
  if (window !== null && !window.isDestroyed()) window.webContents.send(NEWS_CHANNEL, news);
};

/** The chat host, in a process of its own: a vendor's program that says too much, or a fault there, never holds up the window. */
function forkHost(): HostProcess {
  const child = utilityProcess.fork(CHAT_HOST, [], { serviceName: 'Chibi Swarm chat', stdio: 'ignore', env: { ...process.env, [LANGUAGE_ENV]: languageNow() } });
  return {
    post: (message) => child.postMessage(message),
    heard: (told) => void child.on('message', (message: FromHost) => told(message)),
    ended: (told) => void child.once('exit', told),
    kill: () => void child.kill(),
  };
}

/** The terminals in the window, in a process of their own. */
function forkTerminals(): TerminalProcess {
  const child = utilityProcess.fork(TERM_HOST, [], { serviceName: 'Chibi Swarm terminals', stdio: 'ignore' });
  return {
    post: (message) => child.postMessage(message),
    heard: (told) => void child.on('message', (message: FromTerminals) => told(message)),
    ended: (told) => void child.once('exit', told),
    kill: () => void child.kill(),
  };
}

/** What gives the program that puts a newer one of the app in this one's place, once the person had the app closed for that. */
let newer: (() => Promise<string | null>) | null = null;

/** The files a look is given and taken in by. */
const lookFiles = () => [{ name: tr`造型`, extensions: ['chibi'] }];

/** Where the system says that downloads go, or documents are. It throws where it knows of none, as in a home that has no such folder: the app begins all the same. */
function personsAt(name: 'downloads' | 'documents'): string | undefined {
  try {
    return dataDir ? undefined : app.getPath(name);
  } catch {
    return undefined;
  }
}

function createOffice(): OfficeApp {
  const places = placesOf({ env: process.env, home: homedir(), platform: process.platform, dataDir, downloads: personsAt('downloads'), documents: personsAt('documents') });
  ({ lookPictures, drawnPictures, piecePictures } = places);
  /** In an isolated run nothing leaves the app: what it would have opened or shown is written down for the test to read. */
  const outside = (file: string, what: object, really: () => void): void => (dataDir ? appendFileSync(join(dataDir, file), `${JSON.stringify(what)}\n`) : really());
  /** Opens a folder where the person looks at theirs; whether that worked. */
  const openPlace = async (path: string): Promise<boolean> => {
    let failed: Promise<string> | undefined;
    outside('shown.jsonl', { path }, () => (failed = shell.openPath(path)));
    return ((await failed) ?? '') === '';
  };
  const inTerminal = (program: Program): Program => (terminalNode === undefined ? program : { ...program, file: terminalNode });
  /** What keeps the computer awake just now. */
  let blocker: number | null = null;
  return createOfficeApp({
    places,
    env: process.env,
    home: homedir(),
    platform: process.platform,
    arch: process.arch,
    self: process.execPath,
    current: process.cwd(),
    toolServer: TOOL_SERVER,
    // A run from the sources that is not isolated would have the person's own programs lead there.
    hookScript: process.platform === 'win32' && (app.isPackaged || dataDir !== undefined) ? HOOK : null,
    now: Date.now,
    later(run, ms) {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    },
    newId: randomUUID,
    tell,
    forkHost,
    async pickFolder() {
      const asked = { title: tr`選你的專案資料夾`, buttonLabel: tr`就是這個`, properties: ['openDirectory' as const] };
      const { canceled, filePaths } = await (window === null ? dialog.showOpenDialog(asked) : dialog.showOpenDialog(window, asked));
      return canceled ? null : (filePaths[0] ?? null);
    },
    async saveLook(name) {
      const asked = { title: tr`分享造型`, buttonLabel: tr`存起來`, defaultPath: name, filters: lookFiles() };
      const { canceled, filePath } = await (window === null ? dialog.showSaveDialog(asked) : dialog.showSaveDialog(window, asked));
      return canceled || filePath === '' ? null : filePath;
    },
    async pickLook() {
      const asked = { title: tr`選別人給你的造型`, buttonLabel: tr`加入`, properties: ['openFile' as const], filters: lookFiles() };
      const { canceled, filePaths } = await (window === null ? dialog.showOpenDialog(asked) : dialog.showOpenDialog(window, asked));
      return canceled ? null : (filePaths[0] ?? null);
    },
    async pickSkill(what) {
      const asked =
        what === 'folder'
          ? { title: tr`選技能的資料夾`, buttonLabel: tr`就是這個`, properties: ['openDirectory' as const] }
          : { title: tr`選技能的檔案`, buttonLabel: tr`就是這個`, properties: ['openFile' as const], filters: [{ name: tr`技能`, extensions: ['md', 'markdown', 'txt'] }] };
      const { canceled, filePaths } = await (window === null ? dialog.showOpenDialog(asked) : dialog.showOpenDialog(window, asked));
      return canceled ? null : (filePaths[0] ?? null);
    },
    async trash(path) {
      // An isolated run has a bin of its own, for the test to look into.
      if (dataDir !== undefined) {
        const bin = join(dataDir, 'bin-of-the-system', randomUUID());
        await mkdir(bin, { recursive: true });
        return rename(path, join(bin, basename(path))).then(() => true, () => false);
      }
      return shell.trashItem(path).then(() => true, () => false);
    },
    notify({ project, chat, ...ring }) {
      // Whoever has the window before them hears the sound and sees the tab.
      if (window?.isFocused()) return;
      // The app has a sound of its own, or the person wants none.
      const notice = { ...noticeOf({ ...ring, project: project.label, chat: chat?.title ?? null }), silent: true };
      outside('notices.jsonl', notice, () => {
        const shown = new Notification({ ...notice, icon: nativeImage.createFromPath(join(FACES, `${ring.vendor}.png`)) });
        shown.on('click', () => {
          bringToFront(window);
          tell({ type: 'show', project: project.key, vendor: ring.vendor, chat: chat?.chat ?? null });
        });
        shown.show();
      });
    },
    forkTerminals,
    inTerminal,
    build: process.platform === 'win32' ? Number(release().split('.')[2]) || null : null,
    setupProgram(script, about) {
      if (dataDir === undefined) return scriptProgram(script, process.env, process.platform);
      // Nothing is fetched or put on the computer in an isolated run: a stand-in is told what it was to be.
      outside('setups.jsonl', { ...about, script }, () => undefined);
      return inTerminal({ file: process.execPath, before: [join(dataDir, 'bin', 'setup.mjs'), about.vendor, about.does] });
    },
    stayAwake(on) {
      outside('awake.jsonl', { on }, () => {
        if (on) blocker ??= powerSaveBlocker.start('prevent-app-suspension');
        else if (blocker !== null) {
          powerSaveBlocker.stop(blocker);
          blocker = null;
        }
      });
    },
    async openVoiceTyping() {
      let opened: Promise<boolean> | undefined;
      outside('voice.jsonl', {}, () => {
        // The keys go to whatever is in front: the person may have gone to another window since the press.
        const front = BrowserWindow.getFocusedWindow();
        opened = front === null ? Promise.resolve(false) : openVoiceTyping(process.env, front.getNativeWindowHandle());
      });
      return (await opened) ?? true;
    },
    async openLink(url) {
      let opened: Promise<void> | undefined;
      outside('links.jsonl', { url }, () => (opened = shell.openExternal(url)));
      await opened;
    },
    showFile: (path) => outside('shown.jsonl', { path }, () => shell.showItemInFolder(path)),
    holdPdf(bytes) {
      const at = `/shown/${randomUUID()}.pdf`;
      heldPdf = { at, bytes };
      return `app://chibi${at}`;
    },
    async openFolder(folder) {
      // The licences are beside the packed app; from the sources there is no such folder.
      const path = { kept: places.own, here: places.here, licences: join(process.resourcesPath, 'licenses') }[folder];
      // It is there from the first thing that is put in it.
      if (folder === 'here') await mkdir(path, { recursive: true });
      return openPlace(path);
    },
    openPlace,
    version: app.getVersion(),
    language: BEGUN_IN,
    openPage: () => void pageAnew.open(),
    updates: {
      source: updateSource,
      installed,
      // By the system's own way to the web, which a company's may lead through a server of its own. It is told nothing of the person, nor which one of the app asks.
      fetch: (url, { signal }) => net.fetch(url, { signal, credentials: 'omit', cache: 'no-store', headers: { 'user-agent': 'Chibi-Swarm' } }),
      room: async () => Math.min(...(await Promise.all([places.here, tmpdir()].map(async (folder) => statfs(folder)))).map(({ bavail, bsize }) => bavail * bsize)),
    },
    newest,
    giveWay(program) {
      newer = program;
      app.quit();
    },
  });
}

/** Answers what the app's own page asks, and nobody else: not a frame inside it, not a page of another address. */
function answerPage(office: OfficeApp): void {
  const isOurs = ({ sender, senderFrame: frame }: IpcMainInvokeEvent): boolean => window !== null && sender === window.webContents && frame !== null && frame === sender.mainFrame && frame.url.startsWith('app://chibi/');
  ipcMain.handle(ASK_CHANNEL, (event, raw: unknown) => {
    const asked = isOurs(event) ? AppAsk.safeParse(raw) : null;
    return asked?.success ? office.ask(asked.data) : { ok: false, why: 'refused' };
  });
  ipcMain.handle(HAND_CHANNEL, (event, path: unknown) => (isOurs(event) && typeof path === 'string' ? office.hand(path) : null));
}

/** The program shows how far it is and then opens the newer one. In an isolated run it is written down and not started. */
const startNewer = async (program: string): Promise<void> => {
  const how = ['--updated'];
  if (dataDir) appendFileSync(join(dataDir, 'updates.jsonl'), `${JSON.stringify({ program, how })}\n`);
  else await startAlone(program, how);
};

/** How far the app is with ending. Everything it started is ended first, which can take some seconds. */
let ended: 'no' | 'ending' | 'yes' = 'no';
/** The person started it again in that time: it is to be there, and not to be gone once more. */
let isWantedAgain = false;
/** Everything the app started is ended before the app itself is. */
function endWith(office: OfficeApp): void {
  app.on('before-quit', (event) => {
    if (ended === 'yes') return;
    event.preventDefault();
    if (ended === 'ending') return;
    ended = 'ending';
    for (const open of BrowserWindow.getAllWindows()) open.hide();
    void giveWay({ stop: office.stop, program: newer, start: startNewer, comeBack: () => app.relaunch() }).finally(() => {
      ended = 'yes';
      if (isWantedAgain) app.relaunch();
      app.quit();
    });
  });
}

/** Closing the app while a newer one of a vendor's program is put in its place would leave that one half done: the person is asked first. */
function askBeforeClosing(own: BrowserWindow, office: OfficeApp): void {
  const mayClose = closeGuard({
    busy: office.updating,
    async ask(vendors) {
      const { response } = await dialog.showMessageBox(own, {
        type: 'warning',
        title: 'Chibi Swarm',
        message: tr`${vendors.map((one) => NAMES[one]).join(tr`、`)} 正在更新`,
        detail: tr`現在關掉，更新會停在一半，可能要重新安裝才能用。通常不到 3 分鐘就好。`,
        buttons: [tr`等它更新好`, tr`還是關掉`],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      return response === 1;
    },
    close: () => own.close(),
  });
  own.on('close', (event) => {
    if (!mayClose()) event.preventDefault();
  });
}

/** The page's address, in the language of now. Only an isolated run's page is told that it is one, and only it offers the measuring stage's controls. */
const pageNow = (): string =>
  `${PAGE}?${LANGUAGE_QUERY}=${languageNow()}${dataDir ? `&isolated=1${stageLoad ? `&load=${encodeURIComponent(stageLoad)}` : ''}${bare ? '&bare=1' : ''}${welcome ? '&welcome=1' : ''}` : ''}`;

const pageAnew = createPageAnew({
  look: async () => (await window!.webContents.capturePage()).toJPEG(92),
  open: () => {
    if (window !== null && !window.isDestroyed()) void window.loadURL(pageNow());
  },
  later: (ms) => new Promise((done) => setTimeout(done, ms, null)),
});

/** All that is not the app's own. */
const OUT_OF_THE_WINDOW = ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*', 'file:///*'];
/** The PDF the page shows, and the viewer for it that is a part of the browser the app is made with. */
const PDF_FRAMES = /^(?:app:\/\/chibi\/shown\/[\da-f-]+\.pdf|chrome-extension:\/\/mhjfbmdgcfjbbpaeojofohoefgiehjai\/)/;

function createWindow(): BrowserWindow {
  const ownBar = process.platform === 'win32';
  const { zoom, least } = fitOn(roomOf(screen.getPrimaryDisplay()));
  const window = new BrowserWindow({
    ...least,
    minWidth: least.width,
    minHeight: least.height,
    useContentSize: true,
    title: 'Chibi Swarm',
    // Where it was, how large, and whether it filled the screen when it was closed: Electron keeps that under this name, and finds it another place where that screen is gone.
    name: 'office',
    windowStatePersistence: true,
    backgroundColor: FIRST_BAR,
    ...(ownBar && { titleBarStyle: 'hidden', titleBarOverlay: { ...windowColours(FIRST_BAR)!, height: barHeight(LEAST.width) } }),
    ...(outOfTheWay && { opacity: 0, show: false, focusable: false }),
    webPreferences: { zoomFactor: zoom, ...(!stageOnly && { preload: PRELOAD }), contextIsolation: true, nodeIntegration: false, sandbox: true, ...(outOfTheWay && { backgroundThrottling: false }) },
  });
  if (outOfTheWay) {
    window.setIgnoreMouseEvents(true);
    window.showInactive();
  }
  fitScreen(window, ownBar ? joinTopBar(window) : () => undefined);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  // What is looked at in a frame of the page leads nowhere either: a PDF goes to the browser's own viewer, and that is all.
  window.webContents.on('will-frame-navigate', (event) => {
    if (!event.isMainFrame && !PDF_FRAMES.test(event.url)) event.preventDefault();
  });
  // While such a frame has the keyboard the page hears of no key: Escape, which closes what is looked at, is told to it.
  window.webContents.on('before-input-event', (_event, { type, key }) => {
    if (type === 'keyDown' && key === 'Escape' && (window.webContents.focusedFrame?.parent ?? null) !== null) tell({ type: 'escape' });
  });
  // Nothing in the window reaches the network or a file by itself: what the app fetches is fetched by this process, which no window's number stands with.
  window.webContents.session.webRequest.onBeforeRequest({ urls: OUT_OF_THE_WINDOW }, ({ webContentsId }, answer) => answer({ cancel: webContentsId !== undefined }));
  // The page has films to be saved, and nothing else: what it saves is its own, and never something from the net.
  window.webContents.session.on('will-download', (event, item) => {
    const name = item.getFilename();
    if (!item.getURL().startsWith('blob:app://')) return event.preventDefault();
    if (dataDir) item.setSavePath(join(dataDir, 'saved', name));
    else item.setSaveDialogOptions({ title: tr`把影片存到電腦`, buttonLabel: tr`存起來`, defaultPath: name, filters: [{ name: tr`影片`, extensions: [name.split('.').at(-1)!] }] });
  });
  window.on('page-title-updated', (event) => event.preventDefault());
  void window.loadURL(pageNow());
  return window;
}

app.setAppUserModelId(APP_ID);
// Whether things move is the app's own setting 「動畫效果」 to say. Windows' own is off on many a company's computer,
// and wherever the screen is seen from afar: a person who had the app's on would see nothing move, and not know why.
app.commandLine.appendSwitch('force-prefers-no-reduced-motion');
// The keys for music on a keyboard stay with what the person hears their own music in.
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService');
if (dataDir) app.setPath('userData', join(dataDir, 'electron-user-data'));

if (dataDir || app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    // One that ends for a newer one of the app is opened again by that.
    if (ended !== 'no' && newer === null) isWantedAgain = true;
    else bringToFront(window);
  });
  app.on('window-all-closed', () => app.quit());
  // Without one of its own, Electron gives the app a menu nobody sees, whose keys open the page anew (Ctrl+R) or close the window (Ctrl+W) in the middle of the work.
  Menu.setApplicationMenu(null);
  void app.whenReady().then(() => {
    protocol.handle('app', servePage);
    const office = stageOnly ? null : createOffice();
    if (office !== null) {
      answerPage(office);
      endWith(office);
      app.on('browser-window-focus', () => office.cameBack());
      // What was to go out while the computer slept is looked at at once.
      powerMonitor.on('resume', () => office.cameBack());
      void office.start();
    }
    window = createWindow();
    if (office !== null) askBeforeClosing(window, office);
  });
} else {
  app.quit();
}
