import type { Vendor } from '../contracts/activity.ts';
import { startGemini, startGrok } from './acp.ts';
import type { StartAdapter } from './adapter.ts';
import { startClaude } from './claude.ts';
import { startCodex } from './codex.ts';

/** How each vendor's program is started and spoken to. */
export const ADAPTERS: Readonly<Record<Vendor, StartAdapter>> = { claude: startClaude, gpt: startCodex, gemini: startGemini, grok: startGrok };
