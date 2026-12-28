import { pictureSaid } from './picture-size.ts';

/** What a picture that stands still is made of, by the four letters each of its parts begins with. Every other part only tells something of it: when and where it was made, with what, by whom. */
const NEEDED = ['VP8X', 'ALPH', 'VP8 ', 'VP8L'];
/** The ways these may follow one another. */
const ORDERS = ['VP8 ', 'VP8L', 'VP8X,VP8 ', 'VP8X,ALPH,VP8 ', 'VP8X,VP8L'];
/** Of what the first part says there is, all that is still there: that some of it can be seen through. */
const SEEN_THROUGH = 0x10;

const letters = (text: string): number[] => [...text].map((letter) => letter.charCodeAt(0));
type Part = { readonly kind: string; readonly bytes: Uint8Array };

function written(parts: readonly Part[]): Uint8Array<ArrayBuffer> {
  const long = parts.reduce((sum, { bytes }) => sum + 8 + bytes.length + (bytes.length % 2), 4);
  const all = new Uint8Array(8 + long);
  const view = new DataView(all.buffer);
  all.set(letters('RIFF'));
  view.setUint32(4, long, true);
  all.set(letters('WEBP'), 8);
  let at = 12;
  for (const { kind, bytes } of parts) {
    all.set(letters(kind), at);
    view.setUint32(at + 4, bytes.length, true);
    all.set(bytes, at + 8);
    at += 8 + bytes.length + (bytes.length % 2);
  }
  return all;
}

/**
 * The same WebP picture with only the parts it takes to draw it, and nothing before, between or after them. Null for
 * what is none, is cut short, moves, or says another size of itself than the picture in it has.
 */
export function webpPlain(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (pictureSaid(bytes)?.type !== 'webp') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = 8 + view.getUint32(4, true);
  if (end > bytes.length) return null;
  const parts: Part[] = [];
  for (let at = 12; at + 8 <= end; ) {
    const long = view.getUint32(at + 4, true);
    if (at + 8 + long > end) return null;
    const kind = String.fromCharCode(...bytes.subarray(at, at + 4));
    if (NEEDED.includes(kind)) parts.push({ kind, bytes: bytes.subarray(at + 8, at + 8 + long) });
    at += 8 + long + (long % 2);
  }
  if (!ORDERS.includes(parts.map(({ kind }) => kind).join())) return null;
  const first = parts[0]!;
  if (first.kind === 'VP8X') {
    if (first.bytes.length !== 10) return null;
    parts[0] = { kind: 'VP8X', bytes: Uint8Array.of(first.bytes[0]! & SEEN_THROUGH, 0, 0, 0, ...first.bytes.subarray(4)) };
  }
  const plain = written(parts);
  const [whole, inner] = [pictureSaid(plain), pictureSaid(written(parts.slice(-1)))];
  return whole !== null && whole.width === inner?.width && whole.height === inner.height ? plain : null;
}
