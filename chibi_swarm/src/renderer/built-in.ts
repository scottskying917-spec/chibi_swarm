import { useEffect, useState } from 'react';
import { parseAssetManifest, type AssetImage } from '../contracts/asset-manifest.ts';

export type BuiltIn = Readonly<Record<string, AssetImage>>;

let known: Promise<BuiltIn> | null = null;
/** What is known of the app's own pictures, read once for the page. */
export const pictures = (): Promise<BuiltIn> =>
  (known ??= fetch('./manifest.json')
    .then(async (answer) => parseAssetManifest(await answer.json()).images)
    .catch((error: unknown) => {
      known = null;
      throw error;
    }));

/** The app's own pictures: null while they are not known yet, `none` when they cannot be had. */
export function useBuiltIn(): BuiltIn | 'none' | null {
  const [images, setImages] = useState<BuiltIn | 'none' | null>(null);
  useEffect(() => {
    let here = true;
    void pictures().then((all) => here && setImages(all), () => here && setImages('none'));
    return () => void (here = false);
  }, []);
  return images;
}
