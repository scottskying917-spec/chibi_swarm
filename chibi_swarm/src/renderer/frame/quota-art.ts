/// <reference types="vite/client" />
import type { QuotaPictureName } from '../../domain/quota.ts';
import claudeFine from './quota/claude-fine.webp';
import claudeLively from './quota/claude-lively.webp';
import claudeOut from './quota/claude-out.webp';
import claudePoor from './quota/claude-poor.webp';
import geminiFine from './quota/gemini-fine.webp';
import geminiLively from './quota/gemini-lively.webp';
import geminiOut from './quota/gemini-out.webp';
import geminiPoor from './quota/gemini-poor.webp';
import gptFine from './quota/gpt-fine.webp';
import gptLively from './quota/gpt-lively.webp';
import gptOut from './quota/gpt-out.webp';
import gptPoor from './quota/gpt-poor.webp';
import grokFine from './quota/grok-fine.webp';
import grokLively from './quota/grok-lively.webp';
import grokOut from './quota/grok-out.webp';
import grokPoor from './quota/grok-poor.webp';

/**
 * The faces of the allowance list, by name: four looks of each of the four characters. They are part of the page itself,
 * built into it like its styles, and not among the room's pictures in `assets/`: a character a person makes their own
 * never changes them. Each is a square with the face at its middle, on nothing.
 */
export const QUOTA_PICTURES: Readonly<Record<QuotaPictureName, string>> = {
  'claude-lively': claudeLively,
  'claude-fine': claudeFine,
  'claude-poor': claudePoor,
  'claude-out': claudeOut,
  'gpt-lively': gptLively,
  'gpt-fine': gptFine,
  'gpt-poor': gptPoor,
  'gpt-out': gptOut,
  'gemini-lively': geminiLively,
  'gemini-fine': geminiFine,
  'gemini-poor': geminiPoor,
  'gemini-out': geminiOut,
  'grok-lively': grokLively,
  'grok-fine': grokFine,
  'grok-poor': grokPoor,
  'grok-out': grokOut,
};
