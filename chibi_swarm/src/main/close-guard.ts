/**
 * Whether the window may be closed now, asked each time it is about to be. While something goes on that would be left
 * half done (`busy`), the person is asked first, once at a time; `close` closes it after all where they say so.
 */
export function closeGuard<T>({ busy, ask, close }: { busy(): readonly T[]; ask(what: readonly T[]): Promise<boolean>; close(): void }): () => boolean {
  let isSaid = false;
  let isAsked = false;
  return () => {
    const what = busy();
    if (isSaid || what.length === 0) return true;
    if (isAsked) return false;
    isAsked = true;
    // Where nobody can be asked, the window is not to be one that cannot be closed.
    void ask(what)
      .catch(() => true)
      .then((yes) => {
        isAsked = false;
        if (!yes) return;
        isSaid = true;
        close();
      });
    return false;
  };
}
