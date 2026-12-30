import { posix, win32 } from 'node:path';

type Env = Readonly<Record<string, string | undefined>>;

/** Where everything the main process reads or keeps is. Whole paths: they never leave the main process. */
export type Places = {
  /** This app's own folder, and what is in it. */
  readonly own: string;
  /** The person's own folder, in which their rules and skills for the four are; in an isolated run one of its own. */
  readonly home: string;
  readonly projects: string;
  readonly boards: string;
  /** Where the one board was kept before there were several: read once, when there is nothing in `boards` yet. */
  readonly oldBoard: string;
  readonly settings: string;
  /** The sentences the person says often. */
  readonly phrases: string;
  /** The projects' rooms as the person arranged them, and the arrangements they saved under a name. */
  readonly rooms: string;
  readonly templates: string;
  /** The looks the person made for the four and who wears which, and the folder with the looks' pictures. */
  readonly looks: string;
  readonly lookPictures: string;
  /** What was drawn for the person of characters they gave, and the folder with the pictures. */
  readonly drawings: string;
  readonly drawnPictures: string;
  /** The furniture that was drawn for them, and the folder with its pictures. */
  readonly pieces: string;
  readonly piecePictures: string;
  readonly chats: string;
  /** What the person has said for later in the conversations. */
  readonly queue: string;
  /** The folder of what is for this computer alone, and does not go along with the person to another. */
  readonly here: string;
  /** What was in the projects' files before a turn of a conversation: on this computer alone, it does not go along with the person to another. */
  readonly undo: string;
  /** What the person said of the settings the projects bring along: of the folders on this computer, so it stays on it as well. */
  readonly ownSettings: string;
  /** Which of the vendors' models the person has been told of. */
  readonly models: string;
  /** A folder with nothing in it: where the vendors' programs are run when what they are asked is about no project. */
  readonly empty: string;
  /**
   * What the app's hook is run by, and where it writes: not among what goes along with the person to another computer,
   * since it leads to where the app is on this one.
   */
  readonly hook: string;
  /** What was said in the terminals, until it is in the conversations it belongs to: beside the hook, which writes a part of it. */
  readonly said: string;
  /** Where the program is put that installs a newer one of the app. */
  readonly updates: string;
  /** Where the person's browser puts what they download: looked into only while they wait for a picture from there. */
  readonly downloads: string;
  /** The person's documents: the folder for talking without a project is made in there when they ask for it. */
  readonly documents: string;
  /** In an isolated run: the one folder the vendors' programs are looked for in. Null: they are where the person has them. */
  readonly bin: string | null;
};

/** A variable of the environment by its name, however it is written: on Windows `PATH` and `Path` are one. */
export function valueOf(env: Env, name: string): string | undefined {
  return Object.entries(env).find(([key]) => key.toUpperCase() === name.toUpperCase())?.[1];
}

/**
 * With `dataDir` (an isolated run) every place is inside it, so that nothing of the person's is looked at. Without it,
 * the places this app has on this computer.
 */
export function placesOf({ env, home, platform, dataDir, downloads, documents }: { env: Env; home: string; platform: NodeJS.Platform; dataDir: string | undefined; /** Both as the system says it. */ downloads?: string | undefined; documents?: string | undefined }): Places {
  const { join } = platform === 'win32' ? win32 : posix;
  const kept =
    platform === 'win32' ? valueOf(env, 'APPDATA') || join(home, 'AppData', 'Roaming') : platform === 'darwin' ? join(home, 'Library', 'Application Support') : env.XDG_CONFIG_HOME || join(home, '.config');
  const own = dataDir || join(kept, 'chibi_swarm');
  const here = dataDir || (platform === 'win32' ? join(valueOf(env, 'LOCALAPPDATA') || join(home, 'AppData', 'Local'), 'chibi_swarm') : own);
  return {
    own,
    home: dataDir ? join(dataDir, 'home') : home,
    projects: join(own, 'projects.json'),
    boards: join(own, 'boards.json'),
    oldBoard: join(own, 'board.json'),
    settings: join(own, 'settings.json'),
    phrases: join(own, 'phrases.json'),
    rooms: join(own, 'rooms.json'),
    templates: join(own, 'room-templates.json'),
    looks: join(own, 'looks.json'),
    lookPictures: join(own, 'looks'),
    drawings: join(own, 'drawings.json'),
    drawnPictures: join(own, 'drawings'),
    pieces: join(own, 'own-furniture.json'),
    piecePictures: join(own, 'own-furniture'),
    chats: join(own, 'chats'),
    queue: join(own, 'queue.json'),
    here,
    undo: join(here, 'undo'),
    ownSettings: join(here, 'own-settings.json'),
    models: join(own, 'models.json'),
    empty: join(own, 'empty'),
    hook: join(here, 'hook'),
    said: join(here, 'hook', 'said'),
    updates: join(here, 'updates'),
    downloads: dataDir ? join(dataDir, 'downloads') : (downloads ?? join(home, 'Downloads')),
    documents: dataDir ? join(dataDir, 'documents') : (documents ?? join(home, 'Documents')),
    bin: dataDir ? join(dataDir, 'bin') : null,
  };
}
