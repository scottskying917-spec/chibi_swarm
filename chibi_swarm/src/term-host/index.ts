import { spawn } from 'node-pty';
import type { ToTerminals } from '../contracts/terminal.ts';
import { createTerminals } from './terminals.ts';

/** The terminals' own process: a fault in the native part of `node-pty` takes down this one, and neither the window nor the chat. */
const tell = createTerminals({
  spawn: ({ file, args, folder, env, cols, rows }) => spawn(file, [...args], { name: 'xterm-256color', cwd: folder, env, cols, rows }),
  say: (message) => process.parentPort.postMessage(message),
  later: (ms, run) => void setTimeout(run, ms),
});
process.parentPort.on('message', (event) => tell(event.data as ToTerminals));
