import { readFileSync } from 'node:fs';
import { Socket } from 'node:net';
import type { Vendor } from '../contracts/activity.ts';
import { keepLine } from './keep.ts';
import { pick } from './pick.ts';
import { keepSaid } from './said.ts';

/**
 * The hook the four vendors' programs run (`src/main/hook-setup.ts` has them do it): `<this> <vendor> <folder>`, with
 * what happened on its standard input. It writes one line in that folder and is gone. Whatever goes wrong, it says
 * nothing and ends well: the program that called it is at work, and must never notice. `<this> said <folder> <terminal>`:
 * for a terminal of the app's own, what was said there (`said.ts`).
 */
/** How long nothing more may come before it goes on with what there is. */
const WAIT_MS = 250;

/** All that comes on the standard input, or what has come of it when it does not end. */
function whatCame(): Promise<string> {
  return new Promise((done) => {
    let socket: Socket;
    try {
      socket = new Socket({ fd: 0, readable: true, writable: false });
    } catch {
      // A file, not a pipe.
      return done(readFileSync(0, 'utf8'));
    }
    const pieces: Buffer[] = [];
    const end = (): void => {
      clearTimeout(timer);
      socket.destroy();
      done(Buffer.concat(pieces).toString('utf8'));
    };
    const timer = setTimeout(end, WAIT_MS);
    socket.on('data', (piece: Buffer) => {
      pieces.push(piece);
      timer.refresh();
    });
    socket.once('end', end);
    socket.once('error', end);
  });
}

const VENDORS: readonly string[] = ['claude', 'gpt', 'gemini', 'grok'] satisfies Vendor[];
try {
  const [vendor, folder, terminal] = process.argv.slice(2);
  if (vendor === 'said' && folder !== undefined && terminal !== undefined) keepSaid(folder, terminal, JSON.parse(await whatCame()));
  else if (folder !== undefined && VENDORS.includes(vendor ?? '')) {
    const now = new Date();
    const line = pick(vendor as Vendor, JSON.parse(await whatCame()), { env: process.env, now });
    if (line !== null) keepLine(folder, JSON.stringify(line), now);
  }
} catch {
  // Not to be read, or not to be written: this one is not told of.
}
process.exit(0);
