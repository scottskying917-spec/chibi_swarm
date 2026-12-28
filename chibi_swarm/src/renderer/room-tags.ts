import type { Vendor } from '../contracts/activity.ts';
import { LIMIT_SHORT, NAMES, TAG_HEIGHT, bubbled, callsOut, tagLayout, wayDown, type Face, type NameTag } from '../domain/name-tags.ts';
import { NAME_TAG, pillowOf, TAIL } from './pillow.ts';
import './fonts/tag-font.css';
import './room-tags.css';

/**
 * What is over the heads, laid over the room as plain HTML: the bubble of one that wants the person or is in a meeting, the three "Z" of
 * a nap, and the small label of the one under the pointer or in the hand. What each says and where it goes is worked
 * out by the pure functions here and in `src/domain/name-tags.ts`; `createRoomTags` only keeps an element for each and
 * writes into it what has changed. The room calls `show` every frame: a frame in which nothing changed writes nothing
 * and reads no layout.
 */

/**
 * One character with something over its head: a bubble, the three "Z" of a nap, or a label. `x` and `y` are the top
 * middle of its head, in pixels of the host. `pointed`: what it is seen doing, said whole, when it is under the pointer,
 * pressed or in the hand (else null). `inHand`: pressed or carried by the pointer. `moving`: it is on its way somewhere,
 * by itself or in the hand.
 */
export type TagOnScreen = { vendor: Vendor; tag: NameTag; napping: boolean; x: number; y: number; pointed: string | null; inHand: boolean; moving: boolean };

/** The helper the pointer is on: whose it is, what its label says, and the top middle of its head, in pixels of the host. */
export type HelperOnScreen = { vendor: Vendor; name: string; text: string; x: number; y: number };

/** What a character's element is given: the classes of its box, the name, the words, whether it has a bubble at all, and whether that is only said (`said`: nothing happens when it is clicked). */
export type TagLook = { classes: string; name: string; words: string; bubble: boolean; said?: true };

/** What a label is given: the classes that show or hide it, the name and what it is seen doing. */
export type LabelLook = { classes: string; name: string; text: string };

/** How far the tail reaches under the bubble, and how far over the head its tip stays, in pixels at a zoom of 1. */
export const TAIL_HEIGHT = 7.6;
export const TAIL_GAP = 4;

/** How high a label is, and how far it stays over the head and under the top of the room's view, in pixels at any zoom. */
export const LABEL_HEIGHT = 22;
export const LABEL_GAP = 6;
/** How high that of a helper is, which is smaller. */
export const LITTLE_HEIGHT = 18;

/**
 * What the element of a character is given, or null when it has none. One in a meeting has a bubble with what it says,
 * which looks like any other and does nothing. One that wants the person has a bubble,
 * which says its name, the short words (or its own, of a meeting that is done) and, for more than one thing, how many, marked with what it wants; one whose
 * allowance ran out is marked so as well (its tag says so in its short words). One that only naps is quiet: nothing but
 * its "Z" shows. A bubble under the pointer is lit a little.
 */
export function lookOf(vendor: Vendor, tag: NameTag, napping: boolean, pointed: boolean): TagLook | null {
  const bubble = bubbled(tag);
  if (!bubble && !napping) return null;
  if (bubble && !callsOut(tag)) return { classes: `room-tag room-tag--${vendor} room-tag--says`, name: NAMES[vendor], words: tag.says!, bubble, said: true };
  const limit = tag.short === LIMIT_SHORT ? ' room-tag--limit' : '';
  const kind = bubble ? ` room-tag--call${tag.call === null ? '' : ` room-tag--${tag.call}`}${limit}` : ' room-tag--quiet';
  return {
    classes: `room-tag room-tag--${vendor}${kind}${napping ? ' room-tag--napping' : ''}${bubble && pointed ? ' room-tag--pointed' : ''}`,
    name: bubble ? NAMES[vendor] : '',
    words: bubble ? (tag.says ?? tag.short) + (tag.waiting > 1 ? ` ×${tag.waiting}` : '') : '',
    bubble,
  };
}

/** The classes of a label: shown or hidden, and in the hand (shown at once, with no wait and no fade). */
const labelClasses = (vendor: Vendor, on: boolean, held: boolean): string =>
  `room-tag-label room-tag-label--${vendor}${on ? ' room-tag-label--on' : ''}${held ? ' room-tag-label--held' : ''}`;

/** The label of one under the pointer or in the hand, or null: one with a bubble has none, its bubble says enough. */
export function labelOf({ vendor, tag, pointed, inHand }: TagOnScreen): LabelLook | null {
  if (pointed === null || bubbled(tag)) return null;
  return { classes: labelClasses(vendor, true, inHand), name: NAMES[vendor], text: pointed };
}

/**
 * Whether an element can have become wider or narrower: its words. Its name is its vendor's, and one with no bubble has
 * neither name nor words, so a bubble that comes or goes changes the words too.
 */
const widthChanged = (was: TagLook, now: TagLook): boolean => was.words !== now.words;

/**
 * What has been written so far: each element's look, each label's look (a hidden label keeps its words; its name is its
 * vendor's), and the zoom on the layer.
 */
export type Written = {
  looks: Readonly<Partial<Record<Vendor, TagLook>>>;
  labels: Readonly<Partial<Record<Vendor, LabelLook>>>;
  zoom: number | null;
};

/**
 * What a frame does: the zoom to write on the layer when it changed (else null); which elements to make, take away,
 * write into and measure; and which labels to make, write into (also to hide them) and measure.
 */
export type TagChanges = {
  zoom: number | null;
  make: readonly Vendor[];
  drop: readonly Vendor[];
  write: readonly { vendor: Vendor; look: TagLook }[];
  measure: readonly Vendor[];
  labels: { make: readonly Vendor[]; write: readonly { vendor: Vendor; label: LabelLook }[]; measure: readonly Vendor[] };
};

/**
 * What has to change from what was written to show `tags` at `zoom`. The same tags at the same zoom change nothing.
 * Every bubble is measured again when the zoom changes, for its size follows the zoom. A label, once made, stays and
 * is only hidden, so that it can fade out.
 */
export function changesOf(written: Written, tags: readonly TagOnScreen[], zoom: number): TagChanges {
  const rezoomed = written.zoom !== zoom;
  const make: Vendor[] = [];
  const write: { vendor: Vendor; look: TagLook }[] = [];
  const measure: Vendor[] = [];
  const kept = new Set<Vendor>();
  const labels: { make: Vendor[]; write: { vendor: Vendor; label: LabelLook }[]; measure: Vendor[] } = { make: [], write: [], measure: [] };
  const labelled = new Set<Vendor>();
  for (const entry of tags) {
    const { vendor } = entry;
    const look = lookOf(vendor, entry.tag, entry.napping, entry.pointed !== null);
    if (look !== null) {
      kept.add(vendor);
      const was = written.looks[vendor];
      if (was === undefined) make.push(vendor);
      if (was === undefined || was.classes !== look.classes || widthChanged(was, look)) write.push({ vendor, look });
      // One that only naps has no bubble to keep clear of the others: its width is not asked for.
      if (look.bubble && (was === undefined || rezoomed || widthChanged(was, look))) measure.push(vendor);
    }
    const label = labelOf(entry);
    if (label === null) continue;
    labelled.add(vendor);
    const was = written.labels[vendor];
    if (was === undefined) labels.make.push(vendor);
    const reworded = was === undefined || was.text !== label.text;
    if (reworded || was.classes !== label.classes) labels.write.push({ vendor, label });
    if (reworded) labels.measure.push(vendor);
  }
  for (const [vendor, was] of Object.entries(written.labels) as [Vendor, LabelLook][]) {
    const hidden = labelClasses(vendor, false, false);
    if (!labelled.has(vendor) && was.classes !== hidden) labels.write.push({ vendor, label: { ...was, classes: hidden } });
  }
  const drop = (Object.keys(written.looks) as Vendor[]).filter((vendor) => !kept.has(vendor));
  return { zoom: rezoomed ? zoom : null, make, drop, write, measure, labels };
}

/**
 * Where an element stands, as its `transform`; whether its bubble has no tail (`raised`: it was moved up over another,
 * with that one or a face between it and its head or its head too far down, or so far aside that the tail would leave
 * it); how far to the right of the bubble's middle its tail is, when the bubble was brought in from the edge of the
 * room's view while the head stayed where it is; and, for one moved up whose tail still finds its way down to its
 * head, how much longer that tail is, at a zoom of 1.
 */
export type TagPlaceOnScreen = { to: string; raised: boolean; tail: number; longer?: number };

/**
 * How near a bubble's end its tail may be, from the tail's tip, at a zoom of 1: clear of the pillow's round corners, so
 * that the tail always leaves it from below.
 */
export const TAIL_KEEPS = 18;

/** How much longer than it is the tail of a bubble moved up may get to reach its head, at a zoom of 1. */
export const TAIL_LONGER = 34;

/**
 * How much more than its height a bubble takes up and down at zoom 1, on top of the 4 between rows: one that calls
 * floats up to 2.5, and one under the pointer casts a shadow 3 under it (5.5 in all, at any zoom 5.5 times it).
 */
export const FLOAT_CLEAR = 1.5;

/**
 * Where each element goes, for those whose place differs from `at` (where they are now). A bubble is as large as the
 * zoom makes it: its tail tip is `TAIL_GAP` over the head and the bubble `TAIL_HEIGHT` over its tip, both times the
 * zoom, and the bubbles are laid out at their measured widths and their height at that zoom. One that only naps stands
 * on the head and keeps no room in the layout; one with neither has no element. Places are whole pixels. `faces`: the
 * heads in the room, which the bubbles of the others slide off (a hair less far than where the tail would be lost).
 * The bubble of one that moves stays over its head all the way, past whomever it goes by, and only keeps inside the view:
 * making way for every face and bubble on the way it would leap to and fro, and push the others about.
 */
export function movesOf(
  tags: readonly TagOnScreen[],
  widths: Readonly<Partial<Record<Vendor, number>>>,
  windowWidth: number,
  at: Readonly<Partial<Record<Vendor, TagPlaceOnScreen>>>,
  zoom: number,
  faces: readonly Face[] = [],
): Partial<Record<Vendor, TagPlaceOnScreen>> {
  const shown = tags.filter(({ tag }) => bubbled(tag));
  const asked = shown.map(({ vendor, x, y }) => ({ id: vendor, x, y: y - (TAIL_GAP + TAIL_HEIGHT + TAG_HEIGHT / 2) * zoom, width: widths[vendor] ?? 0 }));
  const layout = (of: typeof asked, off: readonly Face[]) => tagLayout(of, { width: windowWidth }, TAG_HEIGHT * zoom, FLOAT_CLEAR * zoom, off, TAIL_KEEPS * zoom + 0.5);
  const goes = new Set<string>(shown.filter(({ moving }) => moving).map(({ vendor }) => vendor));
  const stay = asked.filter(({ id }) => !goes.has(id));
  const places = { ...layout(stay, faces), ...Object.assign({}, ...asked.filter(({ id }) => goes.has(id)).map((one) => layout([one], []))) as ReturnType<typeof layout> };
  const moves: Partial<Record<Vendor, TagPlaceOnScreen>> = {};
  for (const { vendor, tag, napping, x, y } of tags) {
    if (!napping && !bubbled(tag)) continue;
    const place = places[vendor];
    const down = place === undefined ? 0 : wayDown(asked.find(({ id }) => id === vendor)!, goes.has(vendor) ? [] : stay, places, TAG_HEIGHT * zoom, goes.has(vendor) ? [] : faces, (TAIL_HEIGHT * zoom) / 2, TAIL_HEIGHT * zoom);
    const lost = place !== undefined && (down === null || down > TAIL_LONGER * zoom || Math.abs(place.aside) > (widths[vendor] ?? 0) / 2 - TAIL_KEEPS * zoom);
    const longer = lost || down === null ? 0 : Math.round((down / zoom) * 10) / 10;
    const next: TagPlaceOnScreen =
      place === undefined
        ? { to: `translate(${Math.round(x)}px, ${Math.round(y)}px)`, raised: false, tail: 0 }
        : { to: `translate(${Math.round(place.left)}px, ${Math.round(place.top)}px)`, raised: lost, tail: lost ? 0 : Math.round(place.aside), ...(longer > 0 && { longer }) };
    const was = at[vendor];
    if (was === undefined || was.to !== next.to || was.raised !== next.raised || was.tail !== next.tail || was.longer !== next.longer) moves[vendor] = next;
  }
  return moves;
}

/** Where a label of this size goes over a head whose top middle is at (x, y), as its `transform`. */
export function labelPlace({ x, y }: { readonly x: number; readonly y: number }, width: number, height: number, windowWidth: number): string {
  const left = Math.max(0, Math.min(x - width / 2, windowWidth - width));
  const top = Math.max(y - LABEL_GAP - height, LABEL_GAP);
  return `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

/**
 * Where each shown label goes, as its `transform`, for those whose place differs from `at`: `LABEL_GAP` over the top
 * of the head, its middle over the head, kept inside the room's view at the sides and `LABEL_GAP` under its top. A
 * label is the same size at every zoom. Places are whole pixels.
 */
export function labelMovesOf(
  tags: readonly TagOnScreen[],
  widths: Readonly<Partial<Record<Vendor, number>>>,
  windowWidth: number,
  at: Readonly<Partial<Record<Vendor, string>>>,
): Partial<Record<Vendor, string>> {
  const moves: Partial<Record<Vendor, string>> = {};
  for (const entry of tags) {
    if (labelOf(entry) === null) continue;
    const to = labelPlace(entry, widths[entry.vendor] ?? 0, LABEL_HEIGHT, windowWidth);
    if (at[entry.vendor] !== to) moves[entry.vendor] = to;
  }
  return moves;
}

/**
 * How long a bubble takes to slide when somebody's face comes to be beside it or goes, in milliseconds, and how far its
 * tail must move along it in one frame for that, at a zoom of 1. Less is the room moving under the pointer, which the
 * bubbles follow at once.
 */
export const SLIDE_MS = 200;
export const SLIDE_LEAST = 8;

/**
 * What a bubble that slid is drawn doing: from where it was over its head to where it is, its tail staying over the
 * head. Null when it did not slide. One `sliding` already goes on from where it is seen, however little is left.
 */
export function slideOf(was: TagPlaceOnScreen | undefined, next: TagPlaceOnScreen, zoom: number, sliding = false): { translate: string[]; '--room-tag-tail-x': string[] } | null {
  if (was === undefined || was.raised || next.raised || Math.abs(next.tail - was.tail) <= (sliding ? 0 : SLIDE_LEAST * zoom)) return null;
  return { translate: [`${next.tail - was.tail}px 0`, '0 0'], '--room-tag-tail-x': [`${was.tail}px`, `${next.tail}px`] };
}

/**
 * Whose bubble the point (x, y) of the host is on, or null: of `bubbles`, the last drawn (and so the uppermost) first,
 * each by where it was put, how far beside that it is still seen on its slide there, how wide it is, and its height at
 * `zoom`. Its tail, and the little it floats, are left out.
 */
export function bubbleAt(x: number, y: number, bubbles: readonly { vendor: Vendor; place: TagPlaceOnScreen; aside: number; width: number }[], zoom: number): Vendor | null {
  const on = bubbles.findLast(({ place, aside, width }) => {
    const [to, top] = place.to.match(/-?\d+/g)!.map(Number) as [number, number];
    const left = to + aside;
    return x >= left && x <= left + width && y >= top && y <= top + TAG_HEIGHT * zoom;
  });
  return on?.vendor ?? null;
}

/** The parts of one element that are written into. */
type Parts = { box: HTMLElement; name: HTMLElement; words: HTMLElement; draw?: (width: number) => void };

/** A filled path of a class. */
const pathOf = (className: string, d = ''): SVGPathElement => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('class', className);
  path.setAttribute('d', d);
  return path;
};

/**
 * An element: the bubble with its frame, the name on its tag, the words, and the three "Z" shown while it naps. The
 * frame is drawn by `draw` for the width the words give the bubble at a zoom of 1.
 */
function partsOf(): Parts {
  const box = document.createElement('div');
  const bubble = document.createElement('div');
  bubble.className = 'room-tag-bubble';
  const frame = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  frame.setAttribute('class', 'room-tag-frame');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('preserveAspectRatio', 'none');
  const [ink, shade, paper] = [pathOf('room-tag-ink'), pathOf('room-tag-shade'), pathOf('room-tag-paper')];
  // The ink of pillow and tail before what is inside them, so that the two read as one shape with one line round it; the tag lies on top.
  frame.append(
    ink, pathOf('room-tag-ink room-tag-tail', TAIL.ink),
    shade, pathOf('room-tag-shade room-tag-tail', TAIL.shade),
    paper, pathOf('room-tag-paper room-tag-tail', TAIL.paper),
    pathOf('room-tag-ink', NAME_TAG.ink), pathOf('room-tag-plate', NAME_TAG.paper),
  );
  const name = document.createElement('b');
  name.className = 'room-tag-name';
  const words = document.createElement('span');
  words.className = 'room-tag-doing';
  bubble.append(frame, name, words);
  const draw = (width: number): void => {
    const d = pillowOf(width);
    frame.setAttribute('viewBox', `0 0 ${width} ${TAG_HEIGHT}`);
    frame.style.setProperty('--wide', `${width}px`);
    ink.setAttribute('d', d.ink);
    shade.setAttribute('d', d.shade);
    paper.setAttribute('d', d.paper);
  };
  const zzz = document.createElement('span');
  zzz.className = 'room-tag-zzz';
  zzz.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) zzz.append(Object.assign(document.createElement('span'), { textContent: 'Z' }));
  box.append(bubble, zzz);
  return { box, name, words, draw };
}

/** A label: the name and what it is seen doing, made hidden. */
function labelPartsOf(vendor: Vendor): Parts {
  const box = document.createElement('div');
  box.className = labelClasses(vendor, false, false);
  // For the pointer only: what it says is on the plate under the room, and a hidden label is not to be read out.
  box.setAttribute('aria-hidden', 'true');
  const name = document.createElement('b');
  name.className = 'room-tag-label-name';
  const words = document.createElement('span');
  words.className = 'room-tag-label-text';
  box.append(name, words);
  return { box, name, words };
}

/**
 * Puts a layer for what is over the heads over the room in `host`, in the colours of the room's style (one with no
 * colours of its own here has those for a dark room or a light one), and gives back how to show them at the room's zoom,
 * whose bubble a point of the host is on (the layer itself takes no pointer: the room asks), and how to take it away.
 */
export function createRoomTags(host: HTMLElement, style: string, dark: boolean): { show(tags: readonly TagOnScreen[], zoom: number, faces: readonly Face[]): void; helper(one: HelperOnScreen | null): void; at(x: number, y: number): Vendor | null; room(style: string, dark: boolean): void; remove(): void } {
  const layer = document.createElement('div');
  layer.className = 'room-tags';
  const room = (style: string, dark: boolean): void => {
    layer.setAttribute('data-room', style);
    layer.setAttribute('data-dark', String(dark));
  };
  room(style, dark);
  layer.style.setProperty('--room-tag-height', `${TAG_HEIGHT}px`);
  layer.style.setProperty('--room-tag-tail', `${TAIL_HEIGHT}px`);
  layer.style.setProperty('--room-tag-label-height', `${LABEL_HEIGHT}px`);
  layer.style.setProperty('--room-tag-little-height', `${LITTLE_HEIGHT}px`);
  host.append(layer);
  const parts: Partial<Record<Vendor, Parts>> = {};
  const labelParts: Partial<Record<Vendor, Parts>> = {};
  const looks: Partial<Record<Vendor, TagLook>> = {};
  const labels: Partial<Record<Vendor, LabelLook>> = {};
  const widths: Partial<Record<Vendor, number>> = {};
  const labelWidths: Partial<Record<Vendor, number>> = {};
  const at: Partial<Record<Vendor, TagPlaceOnScreen>> = {};
  /** The last slide of each, running or over. */
  const slides: Partial<Record<Vendor, Animation>> = {};
  const sliding = (vendor: Vendor): boolean => slides[vendor]?.playState === 'running';
  const labelAt: Partial<Record<Vendor, string>> = {};
  /** The label of the helper the pointer is on, one for all of them: whom it was last over, how wide it is and where it is. Made once it is wanted; gone from the pointer it fades with its words. */
  let little: { readonly parts: Parts; is: HelperOnScreen | null; said: string; width: number; at: string } | null = null;
  const placeLittle = (): void => {
    if (little?.is == null) return;
    const to = labelPlace(little.is, little.width, LITTLE_HEIGHT, windowWidth);
    if (to !== little.at) little.parts.box.style.transform = little.at = to;
  };
  let zoomed: number | null = null;
  let windowWidth = host.clientWidth;
  const sizes = new ResizeObserver((entries) => {
    windowWidth = entries[0]?.contentRect.width ?? windowWidth;
  });
  sizes.observe(host);
  /** What was last shown, and at what zoom: what is placed again when a width changes by itself. */
  let last: { tags: readonly TagOnScreen[]; zoom: number; faces: readonly Face[] } | null = null;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Takes the width of a bubble, and draws its frame for it. */
  const measure = (vendor: Vendor): void => {
    const width = parts[vendor]!.box.offsetWidth;
    // Also for the same whole width at another zoom: at a zoom of 1 it is then another.
    if (width > 0) parts[vendor]!.draw!(width / (zoomed ?? 1));
    widths[vendor] = width;
  };
  /** Puts every bubble and label where it belongs, by the widths taken. */
  const place = (tags: readonly TagOnScreen[], zoom: number, faces: readonly Face[]): void => {
    for (const [vendor, next] of Object.entries(movesOf(tags, widths, windowWidth, at, zoom, faces)) as [Vendor, TagPlaceOnScreen][]) {
      const box = parts[vendor]!.box;
      const slide = sliding(vendor) ? slides[vendor] : undefined;
      // Read before anything is written: where a bubble that is still sliding is seen now.
      const seen = slide === undefined ? undefined : parseFloat(getComputedStyle(box).getPropertyValue('--room-tag-tail-x'));
      if (at[vendor]?.to !== next.to) box.style.transform = next.to;
      if ((at[vendor]?.raised ?? false) !== next.raised) box.classList.toggle('room-tag--raised', next.raised);
      if ((at[vendor]?.tail ?? 0) !== next.tail) box.style.setProperty('--room-tag-tail-x', `${next.tail}px`);
      if (at[vendor]?.longer !== next.longer) box.style.setProperty('--room-tag-tail-longer', String(next.longer ?? 0));
      // One whose tail goes where it was already going slides on; else it sets out anew from where it is seen.
      if (slide === undefined || next.raised || next.tail !== at[vendor]!.tail) {
        slide?.cancel();
        const frames = still.matches ? null : slideOf(at[vendor] && { ...at[vendor], tail: seen ?? at[vendor].tail }, next, zoom, seen !== undefined);
        if (frames !== null) slides[vendor] = box.animate(frames, { duration: SLIDE_MS, easing: 'ease-out' });
      }
      at[vendor] = next;
    }
    for (const [vendor, to] of Object.entries(labelMovesOf(tags, labelWidths, windowWidth, labelAt)) as [Vendor, string][]) {
      labelParts[vendor]!.box.style.transform = to;
      labelAt[vendor] = to;
    }
  };
  // A bubble or a label can change width with nothing written into it (the font of its words came in late): its width
  // is then taken again and everything is placed again at once, as the room may not show them again for a long while
  // (nobody moving, the pointer still).
  const bubbles = new ResizeObserver((entries) => {
    let changed = false;
    for (const { target } of entries) {
      if (little !== null && target === little.parts.box) {
        little.width = little.parts.box.offsetWidth;
        placeLittle();
      }
      const vendor = (Object.keys(parts) as Vendor[]).find((one) => parts[one]!.box === target);
      if (vendor !== undefined && looks[vendor]?.bubble === true) {
        const was = widths[vendor];
        measure(vendor);
        changed ||= was !== widths[vendor];
      }
      const labelled = (Object.keys(labelParts) as Vendor[]).find((one) => labelParts[one]!.box === target);
      if (labelled !== undefined && labelWidths[labelled] !== undefined) {
        const width = labelParts[labelled]!.box.offsetWidth;
        changed ||= width !== labelWidths[labelled];
        labelWidths[labelled] = width;
      }
    }
    if (changed && last !== null) place(last.tags, last.zoom, last.faces);
  });
  return {
    show(tags, zoom, faces) {
      last = { tags, zoom, faces };
      const changes = changesOf({ looks, labels, zoom: zoomed }, tags, zoom);
      if (changes.zoom !== null) {
        layer.style.setProperty('--z', String(changes.zoom));
        zoomed = changes.zoom;
        // A slide is in the lengths of the zoom it began at.
        for (const slide of Object.values(slides)) slide.cancel();
      }
      for (const vendor of changes.drop) {
        bubbles.unobserve(parts[vendor]!.box);
        parts[vendor]!.box.remove();
        delete parts[vendor];
        delete looks[vendor];
        delete widths[vendor];
        delete at[vendor];
        delete slides[vendor];
      }
      for (const vendor of changes.make) {
        const made = partsOf();
        parts[vendor] = made;
        layer.append(made.box);
        bubbles.observe(made.box);
      }
      for (const { vendor, look } of changes.write) {
        const { box, name, words } = parts[vendor]!;
        box.className = look.classes + ((at[vendor]?.raised ?? false) ? ' room-tag--raised' : '');
        name.textContent = look.name;
        words.textContent = look.words;
        looks[vendor] = look;
      }
      for (const vendor of changes.measure) measure(vendor);
      for (const vendor of changes.labels.make) {
        labelParts[vendor] = labelPartsOf(vendor);
        layer.append(labelParts[vendor].box);
        bubbles.observe(labelParts[vendor].box);
      }
      for (const { vendor, label } of changes.labels.write) {
        labelParts[vendor]!.name.textContent = label.name;
        labelParts[vendor]!.words.textContent = label.text;
      }
      // Measured while still hidden, so that a label shown for the first time fades in as one shown again does.
      for (const vendor of changes.labels.measure) labelWidths[vendor] = labelParts[vendor]!.box.offsetWidth;
      for (const { vendor, label } of changes.labels.write) {
        labelParts[vendor]!.box.className = label.classes;
        labels[vendor] = label;
      }
      place(tags, zoom, faces);
    },
    helper(one) {
      if (one === null && little?.is == null) return;
      if (little === null) {
        const parts = labelPartsOf(one!.vendor);
        layer.append(parts.box);
        bubbles.observe(parts.box);
        little = { parts, is: null, said: '', width: 0, at: '' };
      }
      const { box, name, words } = little.parts;
      const was = little.is;
      little.is = one;
      if (one === null) {
        box.classList.remove('room-tag-label--on');
        return;
      }
      const said = `${one.vendor} ${one.name} ${one.text}`;
      if (said !== little.said) {
        [name.textContent, words.textContent, words.hidden, little.said] = [one.name, one.text, one.text === '', said];
        box.className = `${labelClasses(one.vendor, was !== null, false)} room-tag-label--little`;
        little.width = box.offsetWidth;
      }
      if (was === null) box.classList.add('room-tag-label--on');
      placeLittle();
    },
    at(x, y) {
      const aside = (vendor: Vendor): number => (sliding(vendor) ? parseFloat(getComputedStyle(parts[vendor]!.box).translate) || 0 : 0);
      const bubbles = (Object.keys(parts) as Vendor[]).flatMap((vendor) => (looks[vendor]?.bubble === true && looks[vendor].said !== true && at[vendor] !== undefined ? [{ vendor, place: at[vendor], aside: aside(vendor), width: widths[vendor] ?? 0 }] : []));
      return bubbleAt(x, y, bubbles, zoomed ?? 1);
    },
    room,
    remove() {
      sizes.disconnect();
      bubbles.disconnect();
      layer.remove();
    },
  };
}
