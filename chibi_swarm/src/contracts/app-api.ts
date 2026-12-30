import * as z from 'zod';
import { TaskLine, VENDORS, type Vendor } from './activity.ts';
import { BoardSet, type Board } from './board.ts';
import { ChatCommand, ChatId, type ChatEvent, type ChatRecord, type ChatSummary, type TurnEnd } from './chat.ts';
import type { FileLook } from './file-look.ts';
import type { HostRefusal, HowMuch, ReadBack, Search, ShownNow } from './host.ts';
import { LANGUAGES } from './language.ts';
import { CharacterToDraw, DrawingId, DrawingToChange, FileThere, GivenPicture, NOT_WANTED_MOST, PageDrawing, PICTURE_THERE_MOST, PieceToDraw, PoseToDraw, type CameDown, type Drawn, type DrawnCharacter, type KeptDrawing, type OnPage } from './drawing.ts';
import { ToDress, type Dressed } from './dressing.ts';
import { FIRST_SLOTS, Fit, LookId, LookName, LookNature, MadeOf, NewPicture, Slot, type Look, type LookGiven, type LookTaken, type Worn } from './looks.ts';
import { NewPiece, PieceKindId, type OwnPiece } from './own-pieces.ts';
import { plainLine } from './plain-text.ts';
import type { OwnSettings } from './own-settings.ts';
import { Phrases, type Phrase } from './phrases.ts';
import { QUEUE_ASKS, type QueuedWith, type QueueNews } from './queue.ts';
import { SKILL_DOES_MOST, SKILL_FOR, type SkillCheck, type SkillLook, type SkillPut } from './skill.ts';
import { FILES_LISTED, type FileNow, type Went } from './undo.ts';
import { Arrangement, Arrangements, RoomPhoto, StyleName, TemplateId, TemplateName, type SavedRoom } from './rooms.ts';
import type { Looked, UpdateNow } from './update.ts';
import type { Allowance, VendorState } from './vendor-state.ts';

/**
 * What passes between the page and the main process. The page asks (`AppAsk`, checked here on its way in: the page is
 * the one part that shows other people's words) and is told (`AppNews`). Nothing the page is told holds a whole path,
 * an account, a vendor's own id of a conversation, or a program's raw words: a desk's sentence is the app's or a plain
 * one, and a folder goes by its bare name.
 */

/** The mood, pose and sign names are the character's own (`domain/character.ts`); they are only passed through here. */
const Name = z.string().regex(/^[\w-]{1,40}$/);
/** What a desk shows, as `DeskView` in `domain/office.ts`. */
const DeskShown = z.strictObject({
  mood: Name.nullable(),
  pose: Name.nullable(),
  sign: Name.nullable(),
  moodFor: z.number().nonnegative(),
  call: z.enum(['need', 'done']).nullable(),
  /** With `call` done: it ended without what was asked having been done. */
  failed: z.boolean(),
  waiting: z.number().int().nonnegative(),
  text: z.string().max(200).nullable(),
  allowanceGone: z.boolean(),
  model: z.string().max(64).nullable(),
  said: z.string().max(200).nullable(),
});

/** So many of the helpers of a desk are told of one by one: as many as the room draws around one. */
export const CREW_TOLD = 12;

export const DeskNews = z.strictObject({
  shown: DeskShown,
  helpers: z.number().int().min(0).max(200),
  /** The first of them that came, each by a mark that is the same for as long as it is there, and what it is to do, where that was said. Not there with none. */
  crew: z.array(z.strictObject({ id: z.string().regex(/^[0-9a-f]{16}$/), does: TaskLine.nullable() })).max(CREW_TOLD).optional(),
  /** The conversation of the app's own chat its work in front is from; null for work the person started elsewhere, or no work. */
  chat: ChatId.nullable(),
  /** Which result, or word that the allowance ran out, is in front, to be named in `desk-seen`; null when what is there is not over for having been seen. */
  result: z.number().nullable(),
});
export type DeskNews = z.infer<typeof DeskNews>;

/** What a project's tab says at a glance: someone waits for the person, something is done to look at, someone is at work, or nothing. */
export const ATTENTIONS = ['need', 'done', 'work'] as const;
export type Attention = (typeof ATTENTIONS)[number];

/** Where work goes on that is not of the app's own conversations: in a window of the person's, in a terminal in this one, or in one of the two and it cannot be told which. */
export const OUTSIDE_AT = ['window', 'terminal', 'either'] as const;
export type OutsideAt = (typeof OUTSIDE_AT)[number];
/** Who of the four is at work so just now, each once, in the order of the four. */
const Outside = z.array(z.strictObject({ vendor: z.enum(VENDORS), at: z.enum(OUTSIDE_AT) })).max(VENDORS.length);

export const RoomNews = z.strictObject({ project: z.string().min(1).max(80), desks: z.record(z.enum(VENDORS), DeskNews), attention: z.enum(ATTENTIONS).nullable(), outside: Outside });
export type RoomNews = z.infer<typeof RoomNews>;

/** `parent`: the name of the folder it is in, told only when another project has the same name. */
/** `was`: the key it had before its folder was found at another place, since the app was opened: what the page remembers by that one is this one's. */
/** `free`: it is the one for talking without a folder chosen (`project-free`). */
export type ProjectRow = { readonly key: string; readonly label: string; readonly parent: string | null; readonly style: string; readonly was?: string; readonly free?: true };
/** A folder where work was heard of lately and that is not a project of the person's yet. */
export type RecentRow = { readonly key: string; readonly label: string; readonly parent: string | null };

/** A project whose folder is not there any more, by the name it had, with how many conversations there are of it. `tab`: it is on one still. */
export type LeftRow = { readonly key: string; readonly label: string; readonly chats: number; readonly tab: boolean };

/** A conversation's line in the list: its summary without the folder and the vendor's own id. */
export type ChatRow = Pick<ChatSummary, 'chat' | 'vendor' | 'title' | 'createdAt' | 'lastAt' | 'model' | 'turns'> & { readonly project: string | null; readonly ended: TurnEnd | null };

/** The sets of sounds there are; each has one for 「要你決定」 and one for 「做完了」. */
export const SOUND_SETS = ['bubble', 'bell', 'wood'] as const;
export type SoundSet = (typeof SOUND_SETS)[number];
/** The pieces of background music there are, in the order they go on after one another: three bright ones, then three quiet ones. */
export const MUSIC = ['little-steps', 'pocket-game', 'cat-nap', 'milk-tea', 'after-class', 'night-light'] as const;
export type MusicPiece = (typeof MUSIC)[number];
/** Which of them is wanted; `all`: one after the other. */
export const MUSIC_CHOICES = ['all', ...MUSIC] as const;
export type MusicChoice = (typeof MUSIC_CHOICES)[number];

export const Settings = z.strictObject({
  v: z.literal(1),
  /** 省記憶體模式: the moving scenery, the light over a change of project and the turning over of the office are off, unless `effects` says otherwise. */
  saver: z.boolean(),
  /** Whether those effects are on; null: as `saver` has it. */
  effects: z.boolean().nullable(),
  sound: z.boolean(),
  soundSet: z.enum(SOUND_SETS),
  /** 0 to 1. */
  volume: z.number().min(0).max(1),
  /** Background music. Nobody has it who did not ask for it. */
  music: z.boolean().default(false),
  musicPiece: z.enum(MUSIC_CHOICES).default('all'),
  /** 0 to 1. */
  musicVolume: z.number().min(0).max(1).default(0.5),
  /** Windows' own notifications. */
  toast: z.boolean(),
  /** Whether what is left of the allowances is asked for by itself every few minutes; without it, only when the person asks. */
  quota: z.boolean().default(true),
  /** Whether a conversation in which the allowance ran out goes on by itself once there is some again. */
  resume: z.boolean().default(true),
  /** Whether the computer is kept from going to sleep while someone works, or something is to go out by itself soon. */
  awake: z.boolean().default(true),
  /** Whether the app looks by itself, now and then, for a newer one of itself; without it, only when the person asks. */
  updates: z.boolean().default(true),
  /** What the app speaks. Settings from before there was a choice have none: it was Chinese. */
  language: z.enum(LANGUAGES).default('zh'),
});
export type Settings = z.infer<typeof Settings>;
export const FIRST_SETTINGS: Settings = { v: 1, saver: false, effects: null, sound: true, soundSet: 'bubble', volume: 0.6, music: false, musicPiece: 'all', musicVolume: 0.5, toast: true, quota: true, resume: true, awake: true, updates: true, language: 'zh' };
/** Whether the effects are on, by the person's word or else by the mode. */
export const effectsOn = (settings: Pick<Settings, 'saver' | 'effects'>): boolean => settings.effects ?? !settings.saver;

export const SETUPS = ['install', 'sign-in', 'sign-in-code', 'update'] as const;
/**
 * What goes on in a terminal of the app's own to get one of the four ready: its program being put on this computer, or
 * someone signing in to it, or a newer one of its program taking the place of the one that is there. `stands`: `over` when the terminal ended without that having been done, and `never` when there was none to begin with.
 */
export type SetupRow = {
  readonly vendor: Vendor;
  readonly does: (typeof SETUPS)[number];
  readonly terminal: string;
  /** Which Windows its lines come from, as in `OpenTerminal`. */
  readonly build: number | null;
  /** When it began, in milliseconds. */
  readonly began: number;
  /** Someone is signed in already, and signs in anew before that ends. */
  readonly renews?: boolean;
  readonly stands: 'going' | 'over' | 'never';
};
/**
 * How a vendor's own settings stand with the app's entries, by which its program tells the app what it does in the
 * person's own terminals. `off`: there are none. `on`: they are there, as they are to be. `old`: some are missing, or
 * lead elsewhere. `unreadable`: the file is of no form the app knows, and is left alone. `locked`: it cannot be read or
 * written. `unsupported`: the app is in a folder whose name that program could not be told;
 * `left`: that too, with entries still there from before.
 */
export const HOOK_STATES = ['off', 'on', 'old', 'unreadable', 'locked', 'unsupported', 'left'] as const;
export type HookState = (typeof HOOK_STATES)[number];
/** `file`: where, as the person is told of it: from their own folder on. */
export type HookFile = { readonly state: HookState; readonly file: string };
/** `heardAt`: when its program last told of something. Null: never yet, or longer ago than is kept. */
export type HookRow = HookFile & { readonly vendor: Vendor; readonly heardAt: string | null };
/** A model that was not there before, of which the person has not been told yet. */
export type NewModel = { readonly vendor: Vendor; readonly id: string; readonly label: string };

/**
 * What a seat of the board is at in the work under way. `working`: at it. `leading`: the one who leads, while others or
 * another seat of its own are at it. `asking`: it waits for the person's word. `waiting`: as many as can work at once
 * are at work. `failed` and `done`: over, in the turn that still goes on.
 */
export const SEAT_DOINGS = ['asking', 'working', 'leading', 'waiting', 'failed', 'done'] as const;
export type SeatDoing = (typeof SEAT_DOINGS)[number];
/** By the seat's id, with the one of the four who is at it. A seat that has nothing to do with the work under way has none. */
export type SeatsAtWork = Readonly<Record<string, { readonly doing: SeatDoing; readonly by: Vendor }>>;

/** One of the four at a discussion. `ready`: it has said what it had to say. `stays`: it has other work in hand and is not pulled away from its place; it answers from there. `now`: they answer one another, and it is this one's turn, or it hears another. */
export type AtTalk = { readonly vendor: Vendor; readonly part: 'host' | 'voice'; readonly ready: boolean; readonly stays: boolean; readonly now?: 'speaks' | 'hears' };
/**
 * A discussion under way in a project, as the room shows it: who is at it, the one who leads first. One who could not
 * come is not among them. `meeting`: the person called it together. It is gone the moment the discussion is over, but
 * for a meeting that came to something: that one is `done` since `ended` until the conversation goes on, so that they
 * can stay where they are while the person looks at what it came to (`STAY_ON`).
 */
export type RoomTalk = {
  readonly chat: string;
  readonly talk: string;
  readonly meeting: boolean;
  /** When it began, in milliseconds. */
  readonly began: number;
  readonly state: 'talking' | 'summing' | 'done';
  /** When it was done, in milliseconds; with `done` alone. */
  readonly ended?: number;
  /** They answer one another: whose turn it is, and since when, in milliseconds. */
  readonly speaks?: { readonly vendor: Vendor; readonly since: number };
  readonly who: readonly AtTalk[];
};

export type AppState = {
  readonly projects: readonly ProjectRow[];
  /** By the project's key. A project nothing was heard of has none. */
  readonly rooms: Readonly<Record<string, RoomNews>>;
  readonly allowances: readonly Allowance[];
  readonly vendors: readonly VendorState[];
  readonly setups: readonly SetupRow[];
  /** None where the app cannot see to it: on another system than Windows. */
  readonly hooks: readonly HookRow[];
  readonly newModels: readonly NewModel[];
  /** A newer one of the app itself, and how far it is with taking this one's place. */
  readonly update: UpdateNow;
  /** The board the work goes by: the one in use of `boards`. */
  readonly board: Board;
  readonly boards: BoardSet;
  /** By the project's key. A project where nothing of the app's own chat is under way has none. */
  readonly atWork: Readonly<Record<string, SeatsAtWork>>;
  /** By the project's key: where several are talked over at once, the one that began last. A project with none has none. */
  readonly talks: Readonly<Record<string, RoomTalk>>;
  /** By the conversation: who is just now taking it over from the one whose allowance ran out in the middle of it. */
  readonly takenOver: Readonly<Record<string, Vendor>>;
  /** By the project's key: how the person arranged its rooms. A project whose rooms are as they came has none. */
  readonly arranged: Readonly<Record<string, Arrangements>>;
  /** The arrangements the person saved under a name, the oldest first. */
  readonly templates: readonly SavedRoom[];
  /** The looks the person made for the four, the oldest first; and which of them each wears. One that is not there wears the look it came with. */
  readonly looks: readonly Look[];
  readonly worn: Worn;
  /** What was drawn for the person of characters they gave, the newest first. */
  readonly drawings: readonly KeptDrawing[];
  /** The furniture that was drawn for the person, the newest first. */
  readonly pieces: readonly OwnPiece[];
  readonly settings: Settings;
  /** The sentences the person says often. */
  readonly phrases: readonly Phrase[];
  readonly chats: readonly ChatRow[];
  /** The conversations with something that waits for the person's answer. */
  readonly waiting: readonly string[];
  /** By the conversation: what the person has said for later there, and whether it goes on by itself once there is allowance again. */
  readonly queues: Readonly<Record<string, QueueNews>>;
  /** Some of what the tools said was lost on the way (a file changed under the reader): the room may be behind. */
  readonly missed: boolean;
};

export type AppNews =
  /** The parts that changed, each whole. */
  | { readonly type: 'state'; readonly state: Partial<AppState> }
  | { readonly type: 'record'; readonly record: ChatRecord }
  | { readonly type: 'passing'; readonly event: ChatEvent }
  /** `anew`: it is all that was said so far, in place of what the page has. */
  | { readonly type: 'terminal-said'; readonly terminal: string; readonly text: string; readonly anew?: true }
  /** What was said in it is in the chat. */
  | ({ readonly type: 'terminal-taken'; readonly terminal: string } & FromTerminal)
  /** `begun`: false when its program could not be started. */
  | { readonly type: 'terminal-ended'; readonly terminal: string; readonly begun: boolean }
  /** The person is to be called by a sound: for a decision, or because everything in the project is done. */
  | { readonly type: 'ring'; readonly ring: 'need' | 'done' }
  /** The person clicked a notification: show this project, and what waits there. */
  | { readonly type: 'show'; readonly project: string; readonly vendor: Vendor; /** The conversation it is about; null for work outside the app, which none here shows. */ readonly chat: string | null }
  /** Escape was pressed while a file that is looked at in a frame had the keyboard: the page heard nothing of it. */
  | { readonly type: 'escape' };

/** Looked for in all the projects, words are shown of so many conversations, those last spoken in first. */
export const SEARCHED_MOST = 30;

const Key = z.string().regex(/^[\w.:-]{1,80}$/);
const Cells = z.number().int().min(2).max(1000);
/** What is typed or pasted into a terminal goes there in pieces of at most this many characters. */
export const TYPED_MOST = 10_000;
/** The page sends no `open`: which program is started, where, and with what, is the main process's to say. */
const PageCommand = ChatCommand.refine((command) => command.type !== 'open', 'the page does not open a program').transform((command) => command as Exclude<ChatCommand, { type: 'open' }>);

const PaperId = z.string().regex(/^[0-9a-f]{32}$/);
/** Where a file is, as it is written in a conversation. */
const FilePlace = z.string().min(1).max(1200);

/** A file of rules, or a skill. `readBy`: who reads it. `everywhere`: in every project. `place`: from the project's folder, or from the person's own (`~`). */
export type Paper = {
  readonly id: string;
  readonly kind: 'rule' | 'skill';
  readonly name: string;
  readonly does: string | null;
  readonly readBy: readonly Vendor[];
  readonly everywhere: boolean;
  readonly place: string;
  /** A skill that the app can take away. */
  readonly removable: boolean;
};
/** So much of one is shown, in bytes. `cut`: there is more of it. */
export const PAPER_MOST = 200_000;
export type PaperText = { readonly text: string; readonly cut: boolean };
export type About = { readonly version: string };

export const AppAsk = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('hello') }),
  /** Opens the system's own dialog for a folder. */
  z.strictObject({ type: z.literal('project-pick') }),
  z.strictObject({ type: z.literal('project-recent') }),
  z.strictObject({ type: z.literal('project-add'), key: Key }),
  /** The app's own folder in the person's documents, for talking about nothing in particular: made where it is not there yet, and a project like any other from then on. */
  z.strictObject({ type: z.literal('project-free') }),
  z.strictObject({ type: z.literal('project-remove'), key: Key }),
  /** Opens the same dialog, for where the folder of this project is now: its conversations and its rooms go along. */
  z.strictObject({ type: z.literal('project-move'), key: Key }),
  /** Those there are but for this one. */
  z.strictObject({ type: z.literal('chats-left'), project: Key }),
  /** Puts the conversations of one of those, and its rooms, with this project; and takes away its tab. */
  z.strictObject({ type: z.literal('chats-take'), from: Key, project: Key }),
  z.strictObject({ type: z.literal('project-style'), key: Key, style: Name }),
  /** How the person arranged a project's rooms, all of them, and the style it has now. */
  z.strictObject({ type: z.literal('room-keep'), project: Key, style: StyleName, own: Arrangements }),
  /** Saves an arrangement under a name: as a new one, or (`id`) in the place of one there is. */
  z.strictObject({ type: z.literal('template-save'), id: TemplateId.nullable(), name: TemplateName, style: StyleName, ...Arrangement.shape, picture: RoomPhoto }),
  z.strictObject({ type: z.literal('template-rename'), id: TemplateId, name: TemplateName }),
  z.strictObject({ type: z.literal('template-remove'), id: TemplateId }),
  /** Whether it is kept for sure. */
  z.strictObject({ type: z.literal('template-there'), id: TemplateId }),
  /** Makes a look of a picture of one standing, and has `vendor` wear it; `from`: the drawing it is of, where it is of one. Then: a picture more, or another in its place; how one is set right; one taken out. */
  z.strictObject({ type: z.literal('look-make'), name: LookName, slot: z.enum(FIRST_SLOTS), picture: NewPicture, vendor: z.enum(VENDORS), from: DrawingId.optional() }),
  /** Keeps what was put together in the maker (`how`), with all its pictures, whole or not at all: as a new look, or (`id`) in the place of all there was of that one; worn at once by `vendor`, if one is named. */
  z.strictObject({ type: z.literal('look-save'), id: LookId.nullable(), name: LookName, how: MadeOf.shape.how, /** How the one with this id was when the person began to change it. */ was: MadeOf.optional(), pictures: z.partialRecord(Slot, NewPicture), vendor: z.enum(VENDORS).nullable() }),
  /** The same look as the maker of now draws it: put in only where it was put together just so (`how`), and nothing the person put in or set right themselves is touched. */
  z.strictObject({ type: z.literal('look-redraw'), id: LookId, how: MadeOf.shape.how, pictures: z.partialRecord(Slot, NewPicture) }),
  z.strictObject({ type: z.literal('look-put'), id: LookId, pictures: z.partialRecord(Slot, NewPicture) }),
  z.strictObject({ type: z.literal('look-fit'), id: LookId, slot: Slot, fit: Fit }),
  z.strictObject({ type: z.literal('look-take-out'), id: LookId, slot: Slot }),
  z.strictObject({ type: z.literal('look-rename'), id: LookId, name: LookName }),
  z.strictObject({ type: z.literal('look-nature'), id: LookId, nature: LookNature }),
  z.strictObject({ type: z.literal('look-remove'), id: LookId }),
  /** Opens the system's own dialog to save a look in a file for somebody else; and the one to choose such a file, which is then a look of theirs. */
  z.strictObject({ type: z.literal('look-give'), id: LookId }),
  z.strictObject({ type: z.literal('look-take') }),
  /** Null: the look it came with. */
  z.strictObject({ type: z.literal('look-wear'), vendor: z.enum(VENDORS), id: LookId.nullable() }),
  /**
   * Has one of theirs draw a character anew in the four's own way, which is kept, or a look doing one more thing; answered
   * when there is a picture, or none. Gives up whichever is under way. And away with a drawing that was kept.
   */
  z.strictObject({ type: z.literal('look-draw'), ...CharacterToDraw.shape }),
  z.strictObject({ type: z.literal('look-draw-change'), ...DrawingToChange.shape }),
  z.strictObject({ type: z.literal('look-draw-pose'), ...PoseToDraw.shape }),
  z.strictObject({ type: z.literal('look-draw-stop') }),
  /** Has one of theirs draw a piece of furniture; what the page has cut out of such a picture is kept; and one goes for good, also out of every room and template. */
  z.strictObject({ type: z.literal('piece-draw'), ...PieceToDraw.shape }),
  z.strictObject({ type: z.literal('piece-keep'), ...NewPiece.shape }),
  z.strictObject({ type: z.literal('piece-remove'), id: PieceKindId }),
  /** Has one of theirs put a character together out of the wardrobe, or a room out of the furniture, in words. Nothing of it is kept, and `look-draw-stop` gives it up as well. */
  z.strictObject({ type: z.literal('look-dress'), ...ToDress.shape }),
  /**
   * One made on Gemini's page on the web. `begin`: from now on the app looks for pictures that come into the person's folder
   * for what they download, and for none that was there before; `end`: no more, and whoever is at it is given up. `open`: that page, in
   * their browser. `draw`: Claude does it there for them. `came`: the latest picture that came since, but for those named; null: none yet.
   */
  z.strictObject({ type: z.literal('page-begin') }),
  z.strictObject({ type: z.literal('page-end') }),
  z.strictObject({ type: z.literal('page-open') }),
  z.strictObject({ type: z.literal('page-draw'), ...PageDrawing.shape }),
  z.strictObject({ type: z.literal('page-came'), not: z.array(FileThere).max(NOT_WANTED_MOST) }),
  /** The person has taken a picture of a character that was made there: it is kept as those are that were drawn here. Null: it could not be. */
  z.strictObject({ type: z.literal('drawing-keep'), drawn: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= PICTURE_THERE_MOST, 'a picture that is one, and not too heavy'), given: GivenPicture }),
  z.strictObject({ type: z.literal('drawing-remove'), id: DrawingId }),
  z.strictObject({ type: z.literal('allowance-refresh') }),
  z.strictObject({ type: z.literal('vendor-check'), byHand: z.boolean() }),
  /**
   * Has this vendor's program put on this computer and signed in to, or only signed in to, in a terminal of the app's own; `sign-in-code`: by a code the
   * terminal shows, for one that has that way too. `stop`: that ends, or is forgotten where it is over. There is one for each vendor at a time.
   */
  z.strictObject({ type: z.literal('vendor-setup'), vendor: z.enum(VENDORS), does: z.enum([...SETUPS, 'stop']) }),
  /** Puts the app's entries into this vendor's own settings, or takes them out; and has all four looked at again. */
  z.strictObject({ type: z.literal('hook-set'), vendor: z.enum(VENDORS), on: z.boolean() }),
  z.strictObject({ type: z.literal('hooks-look') }),
  /** The person has been told of every model there is now. */
  z.strictObject({ type: z.literal('models-seen') }),
  /** All the person's boards, as they are to be from now on. `instead`: only in the place of these; `gone` where they are others by now, and nothing is changed then. */
  z.strictObject({ type: z.literal('boards-save'), boards: BoardSet, instead: BoardSet.optional() }),
  z.strictObject({ type: z.literal('settings-save'), settings: Settings }),
  /** All the sentences the person says often, as they are to be from now on. */
  z.strictObject({ type: z.literal('phrases-save'), phrases: Phrases }),
  z.strictObject({ type: z.literal('chat-create'), project: Key, /** Led by this one instead of the board's first choice: for handing a conversation on. */ vendor: z.enum(VENDORS).nullable() }),
  /** Another conversation that has all that was said in this one up to the end of this turn. */
  z.strictObject({ type: z.literal('chat-branch'), chat: ChatId, turn: z.number().int().positive() }),
  z.strictObject({ type: z.literal('chat-read'), chat: ChatId }),
  z.strictObject({ type: z.literal('chat-rename'), chat: ChatId, title: z.string().min(1).max(120).refine((text) => plainLine(text) === text, 'one plain line') }),
  z.strictObject({ type: z.literal('chat-remove'), chat: ChatId }),
  z.strictObject({ type: z.literal('chat-command'), command: PageCommand }),
  ...QUEUE_ASKS,
  /** Has Windows listen to the person and write what they say where the keyboard is: its own voice typing, as by its own keys. `not-open`: it could not be asked to. */
  z.strictObject({ type: z.literal('voice-typing') }),
  /** What is in a picture that went with a message. */
  z.strictObject({ type: z.literal('chat-picture'), chat: ChatId, id: z.string().regex(/^[a-z0-9-]{1,64}$/) }),
  /** What is in a film a conversation tells of by this place and nothing was kept of. */
  z.strictObject({ type: z.literal('chat-film'), chat: ChatId, place: z.string().min(1).max(1000) }),
  /** What there is to see of a file of the project that the conversation tells of by this place; and to show it where it lies. */
  z.strictObject({ type: z.literal('file-look'), chat: ChatId, place: FilePlace }),
  z.strictObject({ type: z.literal('file-show'), chat: ChatId, place: FilePlace }),
  /** How the files a turn changed are now; and to put those the person ticked back to how they were before it, or forth again. */
  z.strictObject({ type: z.literal('chat-files'), chat: ChatId, turn: z.number().int().positive() }),
  /** A picture that was made on Gemini's page on the web where this turn could not make one, and that the person has said yes to: it goes into the conversation and into the project's folder. Where in there is not the page's to say. */
  z.strictObject({ type: z.literal('chat-page-picture'), chat: ChatId, turn: z.number().int().positive(), bytes: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= PICTURE_THERE_MOST, 'a picture that is one, and not too heavy') }),
  z.strictObject({
    type: z.literal('chat-files-go'),
    chat: ChatId,
    turn: z.number().int().positive(),
    way: z.enum(['back', 'forth']),
    files: z.array(z.strictObject({ path: z.string().min(1).max(1000), is: z.string().max(100) })).min(1).max(FILES_LISTED),
  }),
  /** What the project brings along that acts by itself; and what the person says of it, by the mark of what they were shown. */
  z.strictObject({ type: z.literal('own-settings'), project: Key }),
  z.strictObject({ type: z.literal('own-settings-say'), project: Key, say: z.enum(['use', 'leave']), mark: z.string().max(100).nullable() }),
  /** Where in the project's conversations these words were said; null: in those of every project on a tab, as far as `SEARCHED_MOST`. */
  z.strictObject({ type: z.literal('chat-search'), project: Key.nullable(), words: z.string().min(1).max(200) }),
  /** How much there is on record for a meeting over how the work could go better. */
  z.strictObject({ type: z.literal('chats-tally') }),
  /** The person has seen this one of the results one of the four has to show in this project (`result` of the desk). */
  z.strictObject({ type: z.literal('desk-seen'), project: Key, vendor: z.enum(VENDORS), result: z.number() }),
  /** Starts this vendor's program in a terminal in the window, in the project's folder; with a conversation of the project's led by that vendor, it goes on with that one. */
  z.strictObject({ type: z.literal('terminal-open'), project: Key, vendor: z.enum(VENDORS), chat: ChatId.nullable(), cols: Cells, rows: Cells }),
  /** What the person typed or pasted there. */
  z.strictObject({ type: z.literal('terminal-write'), terminal: Key, text: z.string().min(1).max(TYPED_MOST) }),
  z.strictObject({ type: z.literal('terminal-size'), terminal: Key, cols: Cells, rows: Cells }),
  z.strictObject({ type: z.literal('terminal-close'), terminal: Key }),
  /** The person turns back to the chat: what was said in the terminal so far is put in the conversation it belongs to. The terminal stays as it is. */
  z.strictObject({ type: z.literal('terminal-back'), terminal: Key }),
  /** To be told once more all that was said in a terminal in which one of the four is got ready: the page may have begun after it. */
  z.strictObject({ type: z.literal('terminal-again'), terminal: Key }),
  /** The rules and skills the four read by themselves: this project's and everybody's. */
  z.strictObject({ type: z.literal('papers'), project: Key.nullable() }),
  /** What is in one of them, by its id; and to have it shown in its folder. */
  z.strictObject({ type: z.literal('paper-read'), id: PaperId }),
  z.strictObject({ type: z.literal('paper-show'), id: PaperId }),
  /** Looks at a skill the person has: chosen in the system's own dialog, or handed over by them. */
  z.strictObject({ type: z.literal('skill-pick'), what: z.enum(['folder', 'file']) }),
  z.strictObject({ type: z.literal('skill-look'), file: Key }),
  /** Puts the one that was looked at last where the four read theirs: in this project, or, with null, for all of them. `instead`: in the place of one of that name. */
  z.strictObject({ type: z.literal('skill-put'), id: Key, project: Key.nullable(), for: z.enum(SKILL_FOR), does: z.string().max(SKILL_DOES_MOST).refine((text) => plainLine(text) === text, 'one plain line'), instead: z.boolean() }),
  /** Takes a skill of the list away, to the bin. */
  z.strictObject({ type: z.literal('skill-remove'), id: PaperId }),
  /** Has the one who leads read through what was looked at last, before it is put in; `look-draw-stop` gives it up. */
  z.strictObject({ type: z.literal('skill-check'), id: Key }),
  z.strictObject({ type: z.literal('about') }),
  /**
   * Looks now for a newer one of the app; fetches the one there is; closes the app and has the newer one, which is on
   * this computer already, take its place; and opens the page where it can be fetched by hand.
   */
  z.strictObject({ type: z.literal('update'), does: z.enum(['take', 'go', 'page']) }),
  z.strictObject({ type: z.literal('update-look') }),
  /** Opens the folder of what this app keeps on this computer, or the one with the licences of what it is made with. */
  z.strictObject({ type: z.literal('folder-show'), folder: z.enum(['kept', 'here', 'licences']) }),
  /** Shows where the pictures and films are that the models made: those of this conversation's project, or of all. */
  z.strictObject({ type: z.literal('works-show'), chat: ChatId.nullable() }),
  z.strictObject({ type: z.literal('link-open'), url: z.string().max(2000).regex(/^https?:\/\//) }),
]);
export type AppAsk = z.infer<typeof AppAsk>;

/** `build`: which Windows it is, as the page's side has to know to draw its lines the way that one breaks them; null elsewhere. */
export type OpenTerminal = { readonly terminal: string; readonly build: number | null; /** Whether it goes on with what was said in the chat; and whether what is said there comes into it. */ readonly goesOn: boolean; readonly heard: boolean };
/** The conversation that what was said in a terminal belongs to; null: nothing was said there, and there is none. `more`: the model is still at the last thing said there, and that follows (`terminal-taken`). `failed`: something said there could not be brought in; it is tried again. */
export type FromTerminal = { readonly chat: string | null; readonly more: boolean; readonly failed: boolean };

type Values = {
  hello: AppState;
  /** Null: the person chose none. */
  'project-pick': { readonly key: string } | null;
  'project-recent': readonly RecentRow[];
  'project-add': { readonly key: string };
  'project-free': { readonly key: string };
  /** Null: the person chose none. `left`: some of its conversations could not go along. `busy`: something is open there still. `taken`: that folder is on a tab of its own; `both`: and the one there was is there as well. */
  'project-move': { readonly key: string; readonly left: boolean } | 'busy' | 'taken' | 'both' | null;
  'chats-left': readonly LeftRow[];
  'look-make': { readonly id: string };
  'look-save': { readonly id: string };
  'look-give': LookGiven;
  'look-take': LookTaken;
  'look-draw': DrawnCharacter;
  'look-draw-change': DrawnCharacter;
  'look-draw-pose': Drawn;
  'piece-draw': Drawn;
  /** What it is kept as; null: it could not be. */
  'piece-keep': string | null;
  'look-dress': Dressed;
  'page-draw': OnPage;
  'page-came': CameDown | null;
  'drawing-keep': string | null;
  'chat-create': ChatRow;
  'chat-branch': ChatRow;
  /** `full`: as many wait there as can. `past`: that time is over. `not-kept`: it could not be written down, and does not wait there. */
  'queue-add': 'full' | 'past' | 'not-kept' | null;
  /** As `queue-add`; and nothing of what it asks for is done. */
  'queue-arrange': 'full' | 'past' | 'not-kept' | null;
  /** `isKept`: false, it is out, but the disk does not know that: as `unkept`. */
  'queue-take': { readonly text: string; readonly with: readonly QueuedWith[]; readonly isKept: boolean };
  /** `unkept`: it is so now, and with the app closed before the disk takes it, it is as it was. */
  'queue-remove': 'unkept' | null;
  'queue-goes-on': 'unkept' | null;
  'chat-read': ReadBack;
  'chat-picture': Uint8Array<ArrayBuffer>;
  'chat-film': { readonly type: ShownNow['type']; readonly bytes: Uint8Array<ArrayBuffer> };
  'file-look': FileLook;
  'chat-files': readonly FileNow[];
  'chat-files-go': Went;
  'own-settings': OwnSettings;
  'own-settings-say': OwnSettings;
  /** Null: something else was looked for before that was over. */
  'chat-search': readonly Search[] | null;
  'chats-tally': HowMuch;
  papers: readonly Paper[];
  'paper-read': PaperText;
  /** Null: the person chose none. */
  'skill-pick': SkillLook | null;
  'skill-look': SkillLook;
  'skill-put': SkillPut;
  'skill-check': SkillCheck;
  about: About;
  'update-look': Looked;
  'terminal-open': OpenTerminal;
  'terminal-back': FromTerminal;
};
/** What an ask is answered with, by its type; null for the ones that only do something. */
export type AppValue<T extends AppAsk['type']> = T extends keyof Values ? Values[T] : null;
/** `refused`: the ask was not of the form, or could not be done just now. */
export type AppReply<T extends AppAsk['type']> = { readonly ok: true; readonly value: AppValue<T> } | { readonly ok: false; readonly why: HostRefusal | 'refused' };

/**
 * A file or folder the person dropped on the window or chose, as the page knows it: what it is called, and the name it
 * goes by in a message. Where it is, the page is not told.
 */
export type HandedFile = { readonly id: string; readonly name: string; readonly folder: boolean };

/** What the preload script puts in the page as `window.chibi`. */
export type ChibiBridge = {
  /** Hands over a file the person dropped or chose; null for one that is nowhere on this computer, as a picture out of a browser. */
  hand(file: File): Promise<HandedFile | null>;
  ask<A extends AppAsk>(ask: A): Promise<AppReply<A['type']>>;
  /** Told of all news until the function it gives is called. */
  listen(told: (news: AppNews) => void): () => void;
};
/** The names of the ways between the page and the main process. */
export const ASK_CHANNEL = 'chibi:ask';
export const NEWS_CHANNEL = 'chibi:news';
/** The way a file's place goes from the preload script to the main process, past the page. */
export const HAND_CHANNEL = 'chibi:hand';
