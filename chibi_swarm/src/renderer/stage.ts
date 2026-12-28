import 'pixi.js/unsafe-eval';
import { Application, Assets, Container, Sprite, type Texture } from 'pixi.js';
import { parseAssetManifest } from '../contracts/asset-manifest.ts';
import { sheetGrid } from './sheet-grid.ts';
import { pickPictures } from './stage-load.ts';

/** What the page says about its stage, for a test or a person at the console. Nothing reads it back. */
export type StageReport = {
  /** `ready` once every picture asked for is in a drawn frame; `failed` when any is not, or the stage did not start. */
  phase: 'loading' | 'ready' | 'failed';
  /** The keys whose pictures are drawn, in the order asked. */
  loaded: string[];
  /** The keys with no picture: unknown, not loadable, or of another size than the manifest records. */
  wrong: string[];
  error?: string;
};

declare global {
  interface Window {
    __chibi?: StageReport;
    /** An isolated run only: shows these pictures in place of the ones shown, then lets go of those no longer shown. */
    __chibiShow?: (keys: readonly string[]) => Promise<StageReport>;
    /** An isolated run only: where on the stage each loaded picture is drawn, in the order of `loaded`, as x, y, width, height. */
    __chibiCells?: Cell[];
  }
}

type Stage = { attach(host: HTMLElement): void; detach(host: HTMLElement): void };
export type Cell = [x: number, y: number, width: number, height: number];

const MARGIN = 2;

const publish = (report: StageReport): StageReport => (window.__chibi = report);
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Lays the pictures out as a contact sheet that fits the stage. `cells` is where each one lands. */
function contactSheet(textures: readonly Texture[], width: number, height: number): { sheet: Container; cells: Cell[] } {
  const sheet = new Container();
  const { columns, side } = sheetGrid(textures.length, width, height);
  const cells = textures.map((texture, at): Cell => {
    const sprite = new Sprite(texture);
    const scale = Math.min(1, Math.max(1, side - 2 * MARGIN) / Math.max(texture.width, texture.height));
    sprite.scale.set(scale);
    sprite.position.set((at % columns) * side + MARGIN, Math.floor(at / columns) * side + MARGIN);
    sheet.addChild(sprite);
    return [sprite.x, sprite.y, texture.width * scale, texture.height * scale];
  });
  return { sheet, cells };
}

/**
 * Lets a picture go for good, once nothing draws it. PixiJS drops the decoded picture without closing it, and its
 * memory then waits for a garbage collector that does not see how large it is: closing it here halved what the page
 * kept after each room change (measured 2026-12-20). It is closed even when the unloading fails.
 */
async function letGo(file: string, texture: Texture): Promise<void> {
  const decoded: unknown = texture.source.resource;
  try {
    await Assets.unload(file);
  } finally {
    if (decoded instanceof ImageBitmap) decoded.close();
  }
}

/**
 * The stage as it stands is a contact sheet for measuring: it proves the pictures load, and what loading and
 * letting go of them costs. The room replaces it.
 */
async function startStage(): Promise<Stage> {
  const params = new URLSearchParams(location.search);
  const isolated = params.has('isolated');
  // Pictures are fetched on the page's own thread (decoding is off it either way). PixiJS would by default fetch
  // them in a worker, and that worker never gives back what it fetched: 72 room changes left 127 MB behind, against
  // 24 MB this way, which then stays level (measured 2026-12-20, garbage collected before each reading).
  Assets.setPreferences({ preferWorkers: false });
  const app = new Application();
  await app.init({ background: '#1d1b26', autoDensity: true, resolution: window.devicePixelRatio });
  const { images } = parseAssetManifest(await (await fetch('./manifest.json')).json());

  /** The textures in memory, by key. */
  let held = new Map<string, Texture>();
  let sheet: Container | undefined;

  async function showNow(keys: readonly string[]): Promise<StageReport> {
    publish({ phase: 'loading', loaded: [], wrong: [] });
    const asked = [...new Set(keys)];
    const next = new Map<string, Texture>();
    /** Pictures that loaded but are not what the manifest records: they are let go at once. */
    const unfit: [file: string, texture: Texture][] = [];
    await Promise.all(
      asked.map(async (key) => {
        const image = images[key];
        if (!image) return;
        const texture = held.get(key) ?? (await Assets.load<Texture>(image.file).catch(() => null));
        if (!texture) return;
        if (texture.width === image.w && texture.height === image.h) next.set(key, texture);
        else unfit.push([image.file, texture]);
      }),
    );
    const loaded = asked.filter((key) => next.has(key));
    const wrong = asked.filter((key) => !next.has(key));

    const before = sheet;
    const drawn = contactSheet(loaded.map((key) => next.get(key)!), app.screen.width, app.screen.height);
    sheet = drawn.sheet;
    if (isolated) window.__chibiCells = drawn.cells;
    app.stage.addChild(sheet);
    before?.destroy({ children: true });
    app.render();
    // Only now, with the new frame drawn and no sprite left on them, are the pictures no longer shown let go.
    const leaving = [...held].filter(([key]) => !next.has(key)).map(([key, texture]) => [images[key]!.file, texture] as const);
    held = next;
    await Promise.all([...unfit, ...leaving].map(([file, texture]) => letGo(file, texture)));

    return publish(wrong.length ? { phase: 'failed', loaded, wrong, error: `${wrong.length} of ${asked.length} pictures did not load` } : { phase: 'ready', loaded, wrong });
  }

  /** One request at a time: a later one starts when the earlier one has drawn and let go. */
  let line: Promise<unknown> = Promise.resolve();
  function show(keys: readonly string[]): Promise<StageReport> {
    const turn = line.then(() => showNow(keys)).catch((error: unknown) => publish({ phase: 'failed', loaded: [], wrong: [], error: messageOf(error) }));
    line = turn;
    return turn;
  }

  if (isolated) window.__chibiShow = show;

  let begun = false;
  return {
    attach(host) {
      host.appendChild(app.canvas);
      app.resizeTo = host;
      app.resize();
      // The first pictures wait for the stage to be on the page: only then does it have its size.
      if (!begun) {
        begun = true;
        void show(pickPictures(Object.keys(images), params.get('load')));
      }
    },
    detach(host) {
      if (app.canvas.parentElement === host) app.canvas.remove();
    },
  };
}

/** One PixiJS application for the window's whole life: the page may mount the host more than once, the stage starts once. */
let stage: Promise<Stage> | undefined;

/** Puts the stage inside `host`. The returned function takes it out again; the stage itself lives on. */
export function mountStage(host: HTMLElement): () => void {
  if (!stage) {
    publish({ phase: 'loading', loaded: [], wrong: [] });
    stage = startStage();
    stage.catch((error: unknown) => publish({ phase: 'failed', loaded: [], wrong: [], error: messageOf(error) }));
  }
  const started = stage;
  let mounted = true;
  void started.then(
    (s) => {
      if (mounted) s.attach(host);
    },
    () => {},
  );
  return () => {
    mounted = false;
    void started.then(
      (s) => s.detach(host),
      () => {},
    );
  };
}
