/// <reference types="vite/types/importMeta.d.ts" />
import { Container, ImageSource, Matrix, MeshSimple, Sprite, Texture } from 'pixi.js';
import type { Vendor } from '../contracts/activity.ts';
import type { Affine } from '../domain/figure-view.ts';
import type { View } from '../domain/poses.ts';
import parts from '../strides/parts.json' with { type: 'json' };
import { giveAt, walkAt, type StridePart, type StrideSwing } from '../strides/strides.js';

/**
 * One of the four walking in the look it came with. There are four pictures of a stride, and four are seen to follow one
 * another. So it is drawn from parts of its own pictures, each of them where it is at that very moment: the legs and arms
 * go to and fro, and what is loose (a hem, the ends of the hair) gives. Until the parts are read it walks by its pictures.
 */
type Part = { readonly w: number; readonly h: number; readonly ox: number; readonly oy: number };
const PARTS: Readonly<Record<string, Part>> = parts;
const FILES = import.meta.glob<string>('../strides/parts/*.webp', { eager: true, query: '?no-inline', import: 'default' });
/** Clear ground around each part: what bends reaches farther than its picture, and beyond that the outermost dots go on. */
const CLEAR = 8;

/** So many moments of a stride are looked at for which parts there are in it: a part can be there for some of it only. */
const LOOKS = 96;

export const hasStride = (character: Vendor, view: View): boolean => Object.hasOwn(PARTS, `${character}-body@${view}`);

/** A node without a name has none, whatever its type says. */
export const isStride = (node: Container): boolean => (node.label as string | null)?.startsWith('stride:') === true;

export type StrideFigure = {
  /** In points of the square the poses are drawn in, until it is put somewhere. */
  readonly root: Container;
  /** Draws it so far into its stride (0 to 1), the square of the poses seen as `square` has it, which is `hop` above the ground: its feet stay on that. */
  put(square: Affine, phase: number, hop: number): void;
  close(): void;
};

async function read(key: string): Promise<Texture> {
  const { w, h } = PARTS[key]!;
  const response = await fetch(FILES[`../strides/parts/${key.replace('@', '-')}.webp`]!);
  if (!response.ok) throw new Error('part not served');
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = new OffscreenCanvas(w + 2 * CLEAR, h + 2 * CLEAR);
  canvas.getContext('2d')!.drawImage(bitmap, CLEAR, CLEAR);
  bitmap.close();
  const source = new ImageSource({ resource: canvas.transferToImageBitmap(), alphaMode: 'premultiply-alpha-on-upload', autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' });
  return new Texture({ source, label: `stride:${key}` });
}
function letGo(texture: Texture): void {
  const resource: unknown = texture.source.resource;
  texture.destroy(true);
  if (resource instanceof ImageBitmap) resource.close();
}

/** What bends: a net over the swing's box, the part's picture on it. */
function netOf(texture: Texture, { ox, oy, w, h }: Part, { cols, rows, box: [x0, y0, wide, high] }: StrideSwing): MeshSimple {
  const at = Array.from({ length: cols * rows }, (_, i) => [x0 + (wide * (i % cols)) / (cols - 1), y0 + (high * Math.floor(i / cols)) / (rows - 1)] as const);
  const indices = at.flatMap((_, i) => (i % cols === cols - 1 || i >= cols * (rows - 1) ? [] : [i, i + 1, i + cols, i + 1, i + cols + 1, i + cols]));
  return new MeshSimple({
    texture,
    vertices: new Float32Array(at.flat()),
    uvs: new Float32Array(at.flatMap(([x, y]) => [(x - ox + CLEAR) / (w + 2 * CLEAR), (y - oy + CLEAR) / (h + 2 * CLEAR)])),
    indices: new Uint32Array(indices),
  });
}

export async function openStride(character: Vendor, view: View): Promise<StrideFigure> {
  const { swing } = walkAt(character, view, 0);
  const all = [...new Map(Array.from({ length: LOOKS }, (_, i) => walkAt(character, view, i / LOOKS).parts.map((one) => [one.part, one] as const)).flat()).values()];
  const asked = await Promise.allSettled(all.map(({ part }) => read(`${character}-${part}@${view}`)));
  const textures = asked.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : []));
  if (textures.length < all.length) {
    for (const texture of textures) letGo(texture);
    throw new Error('a part could not be read');
  }
  const root = new Container();
  root.label = `stride:${character}@${view}`;
  root.sortableChildren = true;
  const nodes = all.map(({ part, gives }, i) => {
    const its = PARTS[`${character}-${part}@${view}`]!;
    if (gives !== true) return { part, its, node: root.addChild(new Sprite(textures[i]!)), still: null };
    const node = root.addChild(netOf(textures[i]!, its, swing));
    return { part, its, node, still: Float32Array.from(node.vertices) };
  });
  /** `corner`: where the node's own beginning is in the square. What bends has the square's, and turns after it has bent. */
  const turn = (node: Container, [ox, oy]: readonly [number, number], { dx, dy, turn, px, py }: StridePart): void => {
    node.pivot.set(px - ox, py - oy);
    node.position.set(px + dx, py + dy);
    node.rotation = turn;
  };
  return {
    root,
    put(square, phase, hop) {
      root.setFromMatrix(new Matrix(...square));
      const { parts: now } = walkAt(character, view, phase, hop / Math.hypot(square[2], square[3]));
      const gone = swing.weight.map((weight) => giveAt(swing, weight, phase));
      for (const { part, its, node, still } of nodes) {
        const at = now.findIndex((one) => one.part === part);
        node.visible = at >= 0;
        node.zIndex = at;
        if (at < 0) continue;
        turn(node, still === null ? [its.ox - CLEAR, its.oy - CLEAR] : [0, 0], now[at]!);
        if (still !== null)
          for (const [k, [x, y]] of gone.entries()) {
            node.vertices[2 * k] = still[2 * k]! + x;
            node.vertices[2 * k + 1] = still[2 * k + 1]! + y;
          }
      }
    },
    close() {
      if (!root.destroyed) root.destroy({ children: true });
      for (const texture of textures) letGo(texture);
    },
  };
}
