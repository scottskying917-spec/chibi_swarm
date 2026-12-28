import { Container, Graphics, Text } from 'pixi.js';
import type { Vendor } from '../contracts/activity.ts';
import type { Member } from '../domain/cast.ts';
import { FIGURE_HEIGHT } from '../domain/figure-view.ts';
import { CLOUD_HIGH, cloudAt, cursesAt, fightOf, flyingAt, papersAt, puffsAt, signAt, veinAt, type Flying } from '../domain/leisure-signs.ts';

/**
 * Paints the small drawings of the four in their free time over the room: where each is and what it looks like at a
 * moment comes from `src/domain/leisure-signs.ts`. Drawn anew for every frame in which there is one, and off the
 * stage altogether while there is none.
 */

/** One of the four as this frame draws it, and the point of the room it stands at. */
export type OnStage = { readonly member: Member; readonly x: number; readonly y: number };
/** What the drawings are made for: those on the stage, the moment, the room's ink, each one's colour, just over which thing of the room the papers on the floor lie; `still`: nothing is to move by itself. */
export type Signed = { readonly cast: readonly OnStage[]; readonly now: number; readonly ink: string; readonly colours: Readonly<Record<Vendor, string>>; readonly floor: number; readonly still: boolean };

const PAPER = '#fbfcfe';
const SIGN_INK = '#2a68a8';
const VEIN = '#d23b2f';
const CURSE = '#c0392b';
const SKIN = '#fde3cf';

/** The path of an open hand's finger or thumb, turned about the palm: a small round-ended bar. */
function finger(g: Graphics, turn: number, long: number): Graphics {
  return g.save().rotateTransform(turn).roundRect(3, -2.6, long, 5.2, 2.6).restore();
}
/** One thing that flies out of the cloud, about its own middle. */
function drawFlying(g: Graphics, what: Flying['what'], sleeve: string, ink: string): void {
  const line = { width: 2.2, color: ink, join: 'round' } as const;
  switch (what) {
    case 'paper':
      g.rect(-10, -13, 20, 26).fill(PAPER).stroke(line);
      for (const y of [-6, -1, 4]) g.moveTo(-6, y).lineTo(6, y);
      g.stroke({ width: 1.4, color: '#9aa6b8' });
      return;
    case 'pencil':
      g.rect(-16, -4, 26, 8).fill('#f3c13a').stroke(line);
      g.rect(-21, -4, 5, 8).fill('#f2a0a8').stroke(line);
      g.poly([10, -4, 19, 0, 10, 4]).fill('#f6dcb8').stroke(line);
      return;
    case 'star':
      g.star(0, 0, 5, 12, 5.4).fill('#f8cf3a').stroke(line);
      return;
    case 'hand':
      g.roundRect(-30, -8, 22, 16, 4).fill(sleeve).stroke(line);
      for (const [turn, long] of [[-0.62, 12], [-0.2, 14], [0.2, 14], [0.6, 12], [-1.35, 10]] as const) finger(g, turn, long).fill(SKIN).stroke(line);
      g.ellipse(0, 0, 9, 8).fill(SKIN).stroke(line);
  }
}

/** The drawings over a room: `draw` for each frame, `clear` when the room is taken off the stage. */
export function createLeisureSigns(room: Container, over: number): { draw(at: Signed): void; clear(): void } {
  const [onFloor, inAir] = [new Container(), new Container()];
  onFloor.label = 'leisure floor';
  inAir.label = 'leisure signs';
  inAir.zIndex = over;
  const [papers, air, cloud] = [new Graphics(), new Graphics(), new Graphics()];
  const flying: Graphics[] = [];
  const smoke = new Container();
  const flown = new Container();
  const curses = new Container();
  const letters = new Container();
  smoke.addChild(cloud, flown, curses);
  onFloor.addChild(papers);
  inAir.addChild(smoke, air, letters);

  /** The words of a holder, each made once and shown again when it is wanted again. */
  const write = (holder: Container, i: number, text: string, colour: string, size: number, x: number, y: number): void => {
    const word = (holder.children[i] ?? holder.addChild(new Text({ text, style: { fontFamily: ['GenSenRounded2 TW', 'Microsoft JhengHei', 'sans-serif'], fontWeight: '700', fontSize: size, fill: colour }, resolution: 3, anchor: 0.5 }))) as Text;
    if (word.text !== text) word.text = text;
    word.position.set(x, y);
    word.visible = true;
  };
  const wipe = (holder: Container): void => {
    for (const child of holder.children) child.visible = false;
  };

  /** The cloud two are in, or what is still left of it; says whether there is any. */
  function drawCloud([a, b]: readonly [OnStage, OnStage], { now, ink, colours, still }: Signed): boolean {
    const fighting = a.member.life!.shows!.is === 'smoke';
    const seconds = (now - a.member.since) / 1000;
    const at = still && fighting ? { size: 1, alpha: 1, x: 0, y: 0 } : cloudAt(Math.max(0, seconds), !fighting);
    if (at === null) return false;
    const beat = still ? 0 : seconds;
    smoke.position.set((a.x + b.x) / 2 + at.x, (a.y + b.y) / 2 - CLOUD_HIGH + at.y);
    smoke.scale.set(at.size);
    smoke.alpha = at.alpha;
    const puffs = puffsAt(beat);
    for (const { x, y, r } of puffs) cloud.circle(x, y, r + 3).fill(ink);
    for (const { x, y, r } of puffs) cloud.circle(x, y, r).fill('#d3d8e1');
    for (const { x, y, r } of puffs) cloud.circle(x - r * 0.22, y - r * 0.26, r * 0.62).fill('#eef1f5');
    if (!fighting) return true;
    (still ? [] : flyingAt(seconds)).forEach((one, i) => {
      const node = (flying[i] ??= flown.addChild(new Graphics()));
      drawFlying(node.clear(), one.what, colours[(one.whose === 0 ? a : b).member.vendor], ink);
      node.position.set(one.x, one.y);
      node.rotation = one.turn;
      node.alpha = one.alpha;
      node.visible = true;
    });
    cursesAt(beat).forEach(({ mark, x, y }, i) => write(curses, i, mark, CURSE, 22, x, y));
    return true;
  }

  const empty = (): void => {
    for (const g of [papers, air, cloud]) g.clear();
    for (const holder of [flown, curses, letters]) wipe(holder);
  };

  return {
    draw(at) {
      const { cast, now, ink, floor, still } = at;
      if (inAir.parent !== null || onFloor.parent !== null) empty();
      let [lying, up, said] = [false, false, 0];
      const members = cast.map(({ member }) => member);
      for (const one of cast) {
        const { member, x, y } = one;
        const shows = member.life?.shows ?? null;
        if (shows === null) continue;
        const seconds = Math.max(0, now - member.since) / 1000;
        const beat = still ? 0 : seconds;
        const top = y - FIGURE_HEIGHT;
        if (shows.is === 'glyph') {
          const other = cast.find((two) => two.member.vendor === member.life!.with);
          const sign = signAt((other?.x ?? x) >= x, beat);
          air.circle(x + sign.x, top + sign.y, 14).fill(PAPER).stroke({ width: 2, color: ink });
          write(letters, said++, shows.glyph, SIGN_INK, 18, x + sign.x, top + sign.y + (shows.glyph === '…' ? -2 : 1));
          up = true;
        } else if (shows.is === 'vein') {
          const vein = veinAt(member.facing, beat);
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
            const to = (px: number, py: number): [number, number] => [x + vein.x + px * sx * vein.size, top + vein.y + py * sy * vein.size];
            air.moveTo(...to(3, 9)).quadraticCurveTo(...to(3, 3), ...to(9, 3));
          }
          air.stroke({ width: 3.2 * vein.size, color: VEIN, cap: 'round' });
          up = true;
        } else if (shows.is === 'after' && shows.papers) {
          const { alpha, sheets } = papersAt(member.x, member.y, seconds);
          for (const sheet of sheets) papers.poly(sheet).fill(PAPER).stroke({ width: 1.6, color: ink, join: 'round' });
          papers.alpha = alpha;
          lying = true;
        }
        const pair = fightOf(member, members);
        if (pair !== null && drawCloud([one, cast.find((two) => two.member === pair[1])!], at)) up = true;
      }
      onFloor.zIndex = floor;
      // On the stage only while there is something of it to see.
      for (const [holder, there] of [[onFloor, lying], [inAir, up]] as const) {
        if (there && holder.parent === null) room.addChild(holder);
        else if (!there && holder.parent !== null) room.removeChild(holder);
      }
    },
    clear() {
      // Nothing of it is left for the next time there is something to draw.
      empty();
      for (const holder of [onFloor, inAir]) if (holder.parent !== null) room.removeChild(holder);
    },
  };
}
