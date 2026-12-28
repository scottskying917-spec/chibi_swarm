import { basename, isAbsolute, relative } from 'node:path';

/** How a path is shown: inside `root` by its place there, anywhere else by its last name only. */
export function shownPath(root: string, path: string): string {
  const inside = relative(root, path);
  if (inside === '') return '.';
  return inside.startsWith('..') || isAbsolute(inside) ? basename(path) : inside.replaceAll('\\', '/');
}

/** An error as one line that does not say where this machine keeps its folders. */
export function plainError(root: string, error: unknown): string {
  if (error instanceof Error && 'path' in error && typeof error.path === 'string') {
    const { code, syscall, path, dest } = error as NodeJS.ErrnoException & { dest?: unknown };
    return `${code ?? 'error'}: ${syscall ?? 'file'} ${shownPath(root, path!)}${typeof dest === 'string' ? ` -> ${shownPath(root, dest)}` : ''}`;
  }
  const line = (error instanceof Error ? error.message : String(error)).split('\n')[0]!;
  return line
    .replaceAll(root, '.')
    .replaceAll(root.replaceAll('\\', '/'), '.')
    .replace(/(?:[A-Za-z]:[\\/]|\\\\|\/(?:home|Users|tmp|var|private)\/)[^'"\n]*/g, '<a path>');
}
