/** What one of a nature does in a situation: which gesture (null: there is only one), the face, and the thing in its hands. */
export type NatureAct = readonly [gesture: number | null, face?: string, thing?: string];
export type EngineNature = { readonly id: string; readonly name: string; readonly says: string; /** The pose that shows it best. */ readonly pose: string; readonly acts: Readonly<Record<string, NatureAct>> };
export const NATURES: readonly EngineNature[];
