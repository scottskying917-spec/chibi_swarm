/** What a picture's file says of itself at its beginning. */
export type PictureSaid = { readonly type: 'png' | 'jpeg' | 'webp'; readonly width: number; readonly height: number };

const starts = (bytes: Uint8Array, at: number, said: string): boolean => bytes.length >= at + said.length && [...said].every((letter, i) => bytes[at + i] === letter.charCodeAt(0));

/** The size a JPEG says it has: in the first of its parts that tells of one. The parts before it are gone over by their lengths. */
function jpegSize(bytes: Uint8Array, view: DataView): { width: number; height: number } | null {
  let at = 2;
  while (at + 9 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const mark = bytes[at + 1]!;
    // Any number of these may stand before a mark.
    if (mark === 0xff) at += 1;
    // Those that tell of a size are C0 to CF, but for three of other use.
    else if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    // The picture itself, or its end, before any size.
    else if (mark === 0xda || mark === 0xd9) return null;
    else if (mark === 0x01 || (mark >= 0xd0 && mark <= 0xd8)) at += 2;
    else at += 2 + Math.max(2, view.getUint16(at + 2));
  }
  return null;
}

function webpSize(bytes: Uint8Array, view: DataView): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  const three = (at: number): number => view.getUint16(at, true) | (bytes[at + 2]! << 16);
  if (starts(bytes, 12, 'VP8X')) return { width: three(24) + 1, height: three(27) + 1 };
  if (starts(bytes, 12, 'VP8L') && bytes[20] === 0x2f) {
    const both = view.getUint32(21, true);
    return { width: (both & 0x3fff) + 1, height: ((both >>> 14) & 0x3fff) + 1 };
  }
  if (starts(bytes, 12, 'VP8 ') && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  return null;
}

/**
 * What kind of picture these bytes are, and how large, by what they begin with and not by what the file is called: so
 * that one too large is turned away before anything takes it apart. Null for what is no picture of the three kinds.
 */
export function pictureSaid(bytes: Uint8Array): PictureSaid | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const said = ((): PictureSaid | null => {
    if (starts(bytes, 0, '\x89PNG\r\n\x1a\n') && starts(bytes, 12, 'IHDR') && bytes.length >= 24) return { type: 'png', width: view.getUint32(16), height: view.getUint32(20) };
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      const size = jpegSize(bytes, view);
      return size === null ? null : { type: 'jpeg', ...size };
    }
    if (starts(bytes, 0, 'RIFF') && starts(bytes, 8, 'WEBP')) {
      const size = webpSize(bytes, view);
      return size === null ? null : { type: 'webp', ...size };
    }
    return null;
  })();
  return said === null || said.width === 0 || said.height === 0 ? null : said;
}
