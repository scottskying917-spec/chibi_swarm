import type { Vendor } from '../contracts/activity.ts';
import type { Member } from './cast.ts';
import { DIZZY_TEXT, HELD_TEXT, MOOD_SHOWS, WALK_TEXT, type Call, type Mood } from './character.ts';
import { napping } from './director.ts';
import { saidOf } from './leisure-words.ts';
import type { DeskView } from './office.ts';
import { tr } from '../words/tr.ts';

/**
 * What each character says of itself: its name and, in a few words, what it is doing. A character that wants the
 * person says it in a bubble over its head, and one in a meeting says how far it is; one that works, rests, walks or is
 * carried says nothing there, for the figure shows it. What a tag says, and where the bubbles go so that the ones close together do not cover each other
 * and none leaves the window. Drawing them is not here. The words and `tagLayout` are ported from the approved
 * sample's `doing` and `tagLayout`, whose own answers are the test material.
 */
export type NameTag = {
  name: string;
  /** What it is doing, said whole: for where there is room, and for the one who has it read out. */
  doing: string;
  /** The same in at most four characters: for the bubble over the head and the plate under the room. */
  short: string;
  /** `call`: it wants the person; `work`: it is at work; `rest`: it has nothing to do. */
  tone: 'call' | 'work' | 'rest';
  /** What it says in a meeting, in its own way: a bubble that asks nothing of the person, unless it calls as well. */
  says?: string;
  /** What it wants of the person, when it wants something: a decision, or a look at what is done. */
  call: Call | null;
  /** How many things wait for the person. */
  waiting: number;
};

/** Each kind of work in at most four characters. */
export const MOOD_SHORT: Readonly<Record<Mood, string>> = {
  think: tr`想做法`,
  sum: tr`整理中`,
  read: tr`看檔案`,
  find: tr`找檔案`,
  search: tr`查資料`,
  type: tr`改檔案`,
  focus: tr`專心改`,
  uneasy: tr`修錯誤`,
  run: tr`跑指令`,
  check: tr`檢查中`,
  oops: tr`沒成功`,
  yay: tr`通過了`,
  dazed: tr`等結果`,
};
/** What it wants of the person in at most four characters; `LIMIT_SHORT` when what it waits for is an allowance that ran out. */
export const CALL_SHORT: Readonly<Record<Call, string>> = { need: tr`等你決定`, done: tr`做完了` };
export const LIMIT_SHORT = tr`額度用完`;
/** What it says of a work that is over without having been done, in at most four characters. */
export const FAILED_SHORT = tr`沒做完`;
/** What one says that sleeps because its allowance ran out, whole and in at most four characters. */
export const SPENT_TEXT = tr`額度用完，睡覺中`;
export const SPENT_SHORT = tr`沒額度了`;

/** Whether a tag wants the person: its bubble can be clicked. */
export const callsOut = (tag: NameTag): boolean => tag.tone === 'call';
/** Whether a tag is said in a bubble over the head: when the character wants the person (a call), and in a meeting. */
export const bubbled = (tag: NameTag): boolean => callsOut(tag) || tag.says !== undefined;

/** What each says over its head in a meeting, in its own way: thinking, ready, its turn to answer the others, hearing another, and as the host while they talk, while it sums up, and once that is done. */
export const MEETING_SAYS: Readonly<Record<Vendor, { readonly thinks: string; readonly ready: string; readonly speaks: string; readonly hears: string; readonly hosts: string; readonly sums: string; readonly done: string }>> = {
  claude: { thinks: tr`容我想一下…`, ready: tr`我想好了`, speaks: tr`容我回應一下`, hears: tr`請說，我在聽`, hosts: tr`請各位說說看`, sums: tr`我來整理一下`, done: tr`整理好了，請看` },
  gpt: { thinks: tr`等等，我在想！`, ready: tr`我有答案了！`, speaks: tr`好，換我說！`, hears: tr`喔？然後呢？`, hosts: tr`來來來，大家說！`, sums: tr`我來整理囉！`, done: tr`結論出爐啦！` },
  gemini: { thinks: tr`嗯…讓我想想…`, ready: tr`想到了想到了！`, speaks: tr`我我我，換我！`, hears: tr`嗯嗯，聽你說～`, hosts: tr`大家快說快說～`, sums: tr`我整理…咦，等等…`, done: tr`好了好了，快看！` },
  grok: { thinks: tr`別催，我在想啦`, ready: tr`哼，早就想好了`, speaks: tr`都給我聽好了`, hears: tr`哼，說來聽聽`, hosts: tr`一個一個說，別吵`, sums: tr`安靜，我在整理`, done: tr`喏，結論拿去` },
};
/** What the label says of one at a discussion, and the plate too where it has the room. */
export const TALK_TEXTS = { thinks: tr`正在想`, ready: tr`想好了`, speaks: tr`正在回應`, hears: tr`在聽`, hosts: tr`主持討論`, meets: tr`負責整理`, sums: tr`整理大家的意見` } as const;
const SUMS_SHORT = tr`整理意見`;

/** The tag of one at its place at a discussion: how far it is, and in a meeting also what it says over its head. */
function talkTag(vendor: Vendor, { part, ready, now, meeting, summing }: NonNullable<Member['talk']>): NameTag {
  const is = part === 'host' ? (summing ? 'sums' : now === 'speaks' ? 'speaks' : 'hosts') : (now ?? (ready ? 'ready' : 'thinks'));
  const text = TALK_TEXTS[is === 'hosts' && meeting ? 'meets' : is];
  return { name: NAMES[vendor], doing: text, short: is === 'sums' ? SUMS_SHORT : text, tone: 'work', call: null, waiting: 0, ...(meeting && { says: MEETING_SAYS[vendor][is] }) };
}

/** Each character's name as the sample shows it. */
export const NAMES: Readonly<Record<Vendor, string>> = { claude: 'Claude', gpt: 'GPT', gemini: 'Gemini', grok: 'Grok' };

/**
 * What one tag says, from the view of the character's desk and whether the character is napping. With nothing to say
 * from its work, a character says what the sample's does: 「打瞌睡」 napping, 「休息一下」 sitting with nothing to do
 * (in short, 「休息中」); asleep because its allowance is gone, it says that. The words of being carried, shaken dizzy
 * or walking are short as they are.
 */
export function tagOf(vendor: Vendor, view: DeskView, napping: boolean): NameTag {
  const spent = napping && view.allowanceGone;
  return {
    name: NAMES[vendor],
    doing: view.text ?? (spent ? SPENT_TEXT : napping ? tr`打瞌睡` : tr`休息一下`),
    short:
      view.call !== null
        ? view.allowanceGone
          ? LIMIT_SHORT
          : view.call === 'done' && view.failed
            ? FAILED_SHORT
            : CALL_SHORT[view.call]
        : view.mood !== null
          ? MOOD_SHORT[view.mood]
          : (view.text ?? (spent ? SPENT_SHORT : napping ? tr`打瞌睡` : tr`休息中`)),
    tone: view.call !== null ? 'call' : view.mood !== null ? 'work' : 'rest',
    call: view.call,
    waiting: view.waiting,
  };
}

/**
 * The tag of one of the four as it is seen in the room, and whether it is seen asleep. A tag says what its figure is
 * seen doing: in the hand or shaken dizzy, it says that; walking with nothing wanted, that it walks; seen asleep,
 * that, until it is seen awake. Otherwise what its desk wants of the person comes first, also while the figure is
 * still drawn at the work it has just left (its new pictures are being read): a bubble never says a work while the
 * plate, the line over the room and the card say that the person is waited for. With nothing wanted, a figure seen
 * at work says that work, and one seen at rest at its own place says nothing of a work its desk has already gone on to: it
 * is about to be seen at it. One that stands, or sits elsewhere, for want of its own place is never seen at work: it says the work of its desk. One at its place at
 * a discussion says how far it is there, unless its desk wants the person. Once a meeting is over they say what their
 * desks do; the host calls the person to what it came to, in its own words, until that was looked at. One out in its
 * free time says what it is at, whatever its desk has gone on to, unless that wants the person.
 */
export function tagFor(member: Member, desk: DeskView): { tag: NameTag; napping: boolean } {
  const { doing, talk } = member;
  if (talk?.over === true) {
    const calls = talk.part === 'host' && !desk.failed && (desk.call === 'done' || (desk.call === null && desk.mood !== null));
    return { tag: { ...tagOf(member.vendor, desk, false), ...(calls && { says: MEETING_SAYS[member.vendor].done }) }, napping: false };
  }
  if (talk !== undefined && desk.call === null) return { tag: talkTag(member.vendor, talk), napping: false };
  if (member.life !== undefined && desk.call === null) {
    const { whole, short } = saidOf(member.life, doing, member.life.with === null ? null : NAMES[member.life.with]);
    return { tag: { name: NAMES[member.vendor], doing: whole, short, tone: 'rest', call: null, waiting: desk.waiting }, napping: napping(member) };
  }
  const work = doing.is === 'seated' ? doing.work : null;
  const noPlace = doing.is === 'standing' || (doing.is === 'seated' && doing.on === 'other');
  const asleep = napping(member);
  const quiet: DeskView = { ...desk, mood: null, text: null, call: null };
  const lifted = doing.is === 'held' || doing.is === 'falling';
  const dizzy = doing.is === 'dizzy' || (lifted && doing.dizzy);
  const said: DeskView =
    dizzy || lifted
      ? { ...quiet, text: dizzy ? DIZZY_TEXT : HELD_TEXT }
      : doing.is === 'walking' && desk.call === null
        ? { ...quiet, text: WALK_TEXT }
        : asleep
          ? quiet
          : desk.call !== null || (noPlace && desk.mood !== null)
            ? desk
            : work !== null
              ? { ...desk, mood: work.mood, text: MOOD_SHOWS[work.mood].text }
              : quiet;
  return { tag: tagOf(member.vendor, said, asleep), napping: asleep };
}

/** How high every bubble is, in window pixels. The rows bubbles move up by are made for the height, so a bubble is drawn no higher: a pillow with its words, and the name on a tag that stands out of its top left. */
export const TAG_HEIGHT = 38;

/** A tag to place: `x` and `y` are where its middle goes when no other tag is in the way, in window pixels. */
export type TagToPlace = { id: string; x: number; y: number; width: number };
/**
 * `raised`: it was moved up over another or off a face, and is no longer right over its own head. `aside`: how far to the right of
 * the tag's middle the point it was asked for is, when it had to be brought inside the window or off a face or another tag (else 0).
 */
export type TagPlace = { left: number; top: number; raised: boolean; aside: number };

/** The head of one of those in the room, in window pixels: what the bubble of another should leave in sight. */
export type Face = { id: string; left: number; right: number; top: number; bottom: number };
/** Two places for a bubble that cover this much of the faces more or less, in square pixels, cover the same. */
const SAME_COVER = 0.5;
/** A bubble that would hide more than this share of a face leaves its place for it; less is hair and an ear, and not worth losing its tail for. */
const HIDES = 0.2;
/** Two bubbles stay this far apart at their sides; a hair less, which only the reckoning with fractions makes, is as far. */
const APART = 4;
const HAIR = 1e-6;

/** How far two stretches lie over each other. */
const overlap = (from: number, to: number, start: number, end: number): number => Math.max(0, Math.min(to, end) - Math.max(from, start));

/**
 * Where the tags go. Each is first brought inside the window (one wider than the window goes at the left edge). Then,
 * from left to right, a tag that would cover one already placed moves up a row over that one, and again, at most four
 * times (the sample's rule, which for tags that were inside gives the sample's own answer at the sample's height of
 * 22): four tags never cover each other. Tags go up, never down. Tags on the same spot are taken in the order of their
 * ids, so the answer does not depend on the order given. `clear`: how much more than its height a tag takes up and down
 * when drawn (what stands out of its top, its shadow, how far it floats): rows are that much further apart, so that one
 * moved up does not touch the one under it.
 *
 * With `tail`, how near a tag's end its tail may be, tags also go aside, as far as the tail of each can still be over
 * its own head. A tag that would cover a tag already placed or one of `faces`, the heads in the room, first slides off
 * it; when that is not far enough, the one it would cover gives way to the left by what is missing, and whoever that
 * one then comes to does the same; else, being the higher of the two, that one goes up over it by the little that is
 * missing, if its tail still finds its way down between the others; only then does it move up itself. One that would still hide a good part of a face (in a room drawn small: the bubbles keep their size, the
 * figures do not) goes where it hides none, aside past what its tail allows or up over the face, whichever is nearer. One that would leave the top of the window goes wherever there is room along the top, however far (its
 * tail is lost then). Only where there is no room at all do two cover each other.
 */
export function tagLayout(tags: readonly TagToPlace[], window: { width: number }, height: number = TAG_HEIGHT, clear = 0, faces: readonly Face[] = [], tail = Infinity): Readonly<Record<string, TagPlace>> {
  type Tag = TagToPlace & { asked: number; from: number };
  const placed: Tag[] = [];
  const tall = height + clear;
  const slides = tail !== Infinity;
  const reach = (tag: Tag): number => tag.width / 2 - tail;
  const between = (one: Tag, other: Tag): number => (one.width + other.width) / 2 + APART;
  /** The tag already placed, other than `but`, that this one would touch with its middle at `x`, `y`. */
  const touched = (tag: Tag, x: number, y: number, but?: Tag): Tag | undefined =>
    placed.find((other) => other !== but && Math.abs(other.x - x) < between(other, tag) - HAIR && Math.abs(other.y - y) < tall + 3);
  /** How much of the faces of the others it would cover there, in square pixels. */
  const covers = (tag: Tag, x: number, y: number): number =>
    faces.reduce((sum, face) => (face.id === tag.id ? sum : sum + overlap(face.left, face.right, x - tag.width / 2, x + tag.width / 2) * overlap(face.top, face.bottom, y - tall / 2, y + tall / 2)), 0);
  /** How far to the left and to the right its middle may go. */
  const bounds = (tag: Tag, far: number): [number, number] => [Math.max(tag.asked - far, tag.width / 2), Math.min(tag.asked + far, window.width - tag.width / 2)];
  /**
   * Where its middle goes at the height `y`, no further than `far` from where it was asked for: the nearest place that
   * covers least of the faces and touches no tag; where it is when there is none, or none that covers no more of a face.
   */
  const beside = (tag: Tag, y: number, far: number): number => {
    const [low, high] = bounds(tag, far);
    const half = tag.width / 2;
    const stops = [low, high, ...faces.flatMap((face) => [face.left - half, face.right + half]), ...placed.flatMap((other) => [other.x - between(other, tag), other.x + between(other, tag)])];
    const open = [tag.x, ...stops.filter((x) => x >= low && x <= high)].filter((x) => touched(tag, x, y) === undefined);
    const nearest = open.sort((p, q) => Math.abs(p - tag.x) - Math.abs(q - tag.x) || p - q);
    const best = nearest.reduce((least, x) => (covers(tag, x, y) < covers(tag, least, y) - SAME_COVER ? x : least), nearest[0] ?? tag.x);
    return covers(tag, best, y) > covers(tag, tag.x, y) + SAME_COVER ? tag.x : best;
  };
  /** Whether it would hide a good part of the face of another there. */
  const hides = (tag: Tag, x: number, y: number): boolean =>
    faces.some(
      (face) =>
        face.id !== tag.id &&
        overlap(face.left, face.right, x - tag.width / 2, x + tag.width / 2) * overlap(face.top, face.bottom, y - tall / 2, y + tall / 2) > HIDES * (face.right - face.left) * (face.bottom - face.top),
    );
  /** The nearest place where it hides no face, from `x`, `y`: at the same height however far aside, or up over a face; null when there is none in the window. */
  const offFaces = (tag: Tag, x: number, y: number): readonly [number, number] | null => {
    const places = [
      [beside(tag, y, window.width), y] as const,
      ...faces.map((face) => face.top - tall / 2).filter((up) => up < y && up >= height / 2).map((up) => [beside(tag, up, reach(tag)), up] as const),
    ].filter(([left, top]) => !hides(tag, left, top));
    const far = ([left, top]: readonly [number, number]): number => Math.hypot(left - x, top - y);
    return places.reduce<readonly [number, number] | null>((best, place) => (best === null || far(place) < far(best) ? place : best), null);
  };
  /** Where each goes when this one already placed gives way to the left as far as `x`, and whoever it then touches gives way to it: null when one of them cannot, without losing its tail or covering more of a face. */
  const makingWay = (first: Tag, x: number): ReadonlyMap<Tag, number> | null => {
    const goes = new Map([[first, x]]);
    const yields = [first];
    for (const one of yields) {
      const to = goes.get(one)!;
      if (to < bounds(one, reach(one))[0] || covers(one, to, one.y) > covers(one, one.x, one.y) + SAME_COVER) return null;
      for (const other of placed) {
        const at = goes.get(other) ?? other.x;
        if (other === one || Math.abs(at - to) >= between(other, one) - HAIR || Math.abs(other.y - one.y) >= tall + 3) continue;
        goes.set(other, to - between(other, one));
        yields.push(other);
      }
    }
    return goes;
  };
  /** The place as far to the right as it may go, when the one it touches can give way to the left by what is missing, which it then has done; else null. */
  const shared = (tag: Tag, y: number, other: Tag): number | null => {
    const x = bounds(tag, reach(tag))[1];
    if (touched(tag, x, y, other) !== undefined || covers(tag, x, y) > covers(tag, tag.x, y) + SAME_COVER) return null;
    const goes = makingWay(other, x - between(other, tag));
    if (goes === null) return null;
    for (const [one, to] of goes) one.x = to;
    return x;
  };
  /** Whether the one already placed that this one touches at `x`, `y` went up over it, back over its own head: it is the higher one, and nothing is in its way, up there or down to its head. */
  const lifted = (tag: Tag, x: number, y: number, other: Tag): boolean => {
    const up = y - (tall + 4);
    if (other.y >= y || up < height / 2) return false;
    const [low, high] = bounds(other, window.width);
    const over = Math.min(Math.max(other.asked, low), high);
    const isBeside = (at: number, width: number): boolean => Math.abs(at - other.asked) >= width / 2 + APART;
    if (touched(other, over, up, other) !== undefined || hides(other, over, up)) return false;
    if (!isBeside(x, tag.width) || placed.some((one) => one !== other && one.y > up && !isBeside(one.x, one.width))) return false;
    Object.assign(other, { x: over, y: up });
    return true;
  };
  const inside = tags.map((tag): Tag => {
    const y = Math.max(tag.y, height / 2);
    return { ...tag, asked: tag.x, from: y, y, x: tag.width > window.width ? tag.width / 2 : Math.min(Math.max(tag.x, tag.width / 2), window.width - tag.width / 2) };
  });
  const fromLeft = inside.sort((p, q) => p.x - q.x || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  for (const tag of fromLeft) {
    let y = tag.from;
    let x = beside(tag, y, reach(tag));
    for (let i = 0; i < 4; i++) {
      if (slides && hides(tag, x, y)) [x, y] = offFaces(tag, x, y) ?? [x, y];
      const hit = touched(tag, x, y);
      if (!hit) break;
      const share = slides ? shared(tag, y, hit) : null;
      if (share !== null) {
        x = share;
        break;
      }
      if (slides && lifted(tag, x, y, hit)) continue;
      y = hit.y - (tall + 4);
      x = beside(tag, y, reach(tag));
    }
    if (y < height / 2) {
      y = height / 2;
      if (slides) x = beside(tag, y, window.width);
    }
    placed.push(Object.assign(tag, { x, y }));
  }
  return Object.fromEntries(placed.map((tag) => [tag.id, { left: tag.x - tag.width / 2, top: tag.y - height / 2, raised: tag.y !== tag.from, aside: tag.asked - tag.x }]));
}

/**
 * How far a tag moved up over another has to reach down to be over its own head as one not moved up is: 0 for one not
 * moved up. Null when something is in the way within `beside` of the point it was asked for: a face but its own on
 * the way down, or another tag there or beside its tail, `tail` long, itself.
 */
export function wayDown(tag: TagToPlace, tags: readonly TagToPlace[], places: Readonly<Record<string, TagPlace>>, height: number, faces: readonly Face[], beside: number, tail: number): number | null {
  const place = places[tag.id]!;
  const from = place.top + height;
  // One not moved up has nothing to reach, whatever the fractions add up to.
  const to = place.raised ? Math.max(from, tag.y + height / 2) : from;
  const crosses = (left: number, right: number, top: number, bottom: number, end: number): boolean => left < tag.x + beside && right > tag.x - beside && top < end && bottom > from;
  // Its own is never in the way: it ends where the way down begins.
  const inTheWay =
    tags.some((other) => crosses(places[other.id]!.left, places[other.id]!.left + other.width, places[other.id]!.top, places[other.id]!.top + height, to + tail)) ||
    (to > from && faces.some((face) => face.id !== tag.id && crosses(face.left, face.right, face.top, face.bottom, to)));
  return inTheWay ? null : to - from;
}
