/** Lightness 0 to 1, how strong the colour is, and its hue in degrees. */
export type Lch = readonly [lightness: number, chroma: number, hue: number];
/** The drawing kit. Only what the app itself uses of it is told here. */
export const K: {
  lch(hex: string): [number, number, number];
  hex(colour: Lch): string;
  /** So much (0 to 1) of the second in the first. */
  mixHex(from: string, to: string, share: number): string;
};
