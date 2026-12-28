import { randomUUID } from 'node:crypto';
import type { ToHost } from '../contracts/host.ts';
import { ADAPTERS } from './adapters.ts';
import { openBridge } from './bridge.ts';
import { createHost } from './host.ts';

/** The chat host's own process: what the main process says goes in, what the host says comes out. The main process ends it once it has said `closed`. */
const host = createHost({
  adapters: ADAPTERS,
  openBridge,
  say: (message) => process.parentPort.postMessage(message),
  now: Date.now,
  later: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
  newId: randomUUID,
});
process.parentPort.on('message', (event) => host.tell(event.data as ToHost));
