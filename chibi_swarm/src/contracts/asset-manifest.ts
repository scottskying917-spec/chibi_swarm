import * as z from 'zod';

/**
 * One picture taken from the sample. The numbers besides `w` and `h` are the sample's own placement values,
 * kept under its names until the room is ported:
 * `ox`/`oy` the picture's offset inside its pose cell (only pose pictures have them);
 * `headX` the x a picture without `ox` is centred on; `k` an extra scale; `gy` the cell's ground line when it is not the usual one;
 * `x`/`y` a symbol's place in the sheet it was cut from.
 */
const AssetImage = z.strictObject({
  file: z.string().regex(/^[a-z0-9][a-z0-9_.-]*(\/[a-z0-9][a-z0-9_.-]*)+\.webp$/),
  bytes: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  w: z.number().positive(),
  h: z.number().positive(),
  ox: z.number().optional(),
  oy: z.number().optional(),
  headX: z.number().optional(),
  k: z.number().optional(),
  gy: z.number().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
});

const AssetManifest = z.strictObject({
  version: z.literal(1),
  source: z.strictObject({ page: z.string().min(1), artSha256: z.string().regex(/^[0-9a-f]{64}$/) }),
  images: z.record(z.string().min(1), AssetImage),
});

export type AssetImage = z.infer<typeof AssetImage>;
export type AssetManifest = z.infer<typeof AssetManifest>;

/** Throws when `raw` is not a manifest this version reads. */
export function parseAssetManifest(raw: unknown): AssetManifest {
  return AssetManifest.parse(raw);
}
