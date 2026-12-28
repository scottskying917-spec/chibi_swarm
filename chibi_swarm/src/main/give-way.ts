import { spawn } from 'node:child_process';

/**
 * How the app ends: with everything it started, and only then, when it was closed for a newer one, by starting the
 * program that puts that in its place. That program ends by force whatever of the app it still finds.
 */
export async function giveWay({ stop, program, start, comeBack }: {
  stop(): Promise<void>;
  /** Null: the app is closed, and that is all. It gives null itself when there is nothing it could be closed for after all. */
  readonly program: (() => Promise<string | null>) | null;
  start(program: string): Promise<void>;
  /** Has the app open once more after its end: it was closed for nothing. */
  comeBack(): void;
}): Promise<void> {
  await stop().catch(() => undefined);
  if (program === null) return;
  try {
    const found = await program();
    if (found === null) return comeBack();
    await start(found);
  } catch {
    comeBack();
  }
}

/** Starts a program that goes on when the app is no more. Fails when it does not start. */
export const startAlone = (program: string, how: readonly string[]): Promise<void> =>
  new Promise((begun, failed) => {
    const child = spawn(program, how, { detached: true, stdio: 'ignore' });
    child.once('error', failed);
    child.once('spawn', () => {
      child.unref();
      begun();
    });
  });
