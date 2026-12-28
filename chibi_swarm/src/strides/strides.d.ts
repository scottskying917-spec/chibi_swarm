import type { Vendor } from '../contracts/activity.ts';
import type { View } from '../domain/poses.ts';

/** How the four walk, from parts of their own pictures. Written in the lab and taken by `tools/take-strides.mjs`. All in points of the square the poses are drawn in. */

/** One part at a moment: moved by (dx, dy) and turned by `turn` radians about (px, py). `gives`: it bends as the swing says. */
export type StridePart = { readonly part: string; readonly dx: number; readonly dy: number; readonly turn: number; readonly px: number; readonly py: number; readonly gives?: boolean };
/** How what is loose gives: a grid of `cols` by `rows` points over `box` (x, y, w, h), and how loose each point is, row by row; for the points of an arm it says as well which arm, and how far down it (`giveAt` reads it). */
export type StrideSwing = { readonly cols: number; readonly rows: number; readonly box: readonly [number, number, number, number]; readonly weight: readonly number[]; readonly side: number; readonly rise: number; readonly lag: number };

/** The parts of a figure at `phase` of its stride (0 to 1, round and round), the farthest first. `high`: how high the whole of it is carried just then: its feet stay on the ground. */
export function walkAt(character: Vendor, view: View, phase: number, high?: number): { readonly parts: readonly StridePart[]; readonly swing: StrideSwing };
/** How far a point of that weight has gone: sideways, and down. */
export function giveAt(swing: StrideSwing, weight: number, phase: number): [number, number];
