import type { BlockNumber, ItemCategory } from '../../db/schema';
import { block1TasksPrompt } from './prompts/block1TasksPrompt.ts';
import { block2HabitsPrompt } from './prompts/block2HabitsPrompt.ts';
import { block3NotesPrompt } from './prompts/block3NotesPrompt.ts';
import { DEFAULT_MODEL_PATH, LlamaRnRuntime } from './llamaRnRuntime.ts';

export interface LlmCompletionRequest {
  prompt: string;
  grammar?: string;
}

export interface LlmRuntime {
  resetContext(): Promise<void>;
  complete(request: LlmCompletionRequest): Promise<string>;
}

export interface BlockPromptModule {
  readonly block: BlockNumber;
  readonly category: ItemCategory;
  buildPrompt(transcript: string): string;
}

const PROMPT_MODULES: Record<BlockNumber, BlockPromptModule> = {
  1: block1TasksPrompt,
  2: block2HabitsPrompt,
  3: block3NotesPrompt,
};

export const EXTRACTION_GRAMMAR = String.raw`root   ::= "{" ws "\"items\"" ws ":" ws "[" ws (string ("," ws string)*)? "]" ws "}"
string ::= "\"" ([^"\\\x7F\x00-\x1F] | "\\" (["\\bfnrt] | "u" [0-9a-fA-F]{4}))* "\"" ws
ws     ::= [ \t\n\r]*`;

export const MAX_TRANSCRIPT_LENGTH = 4000;

function isBlockNumber(value: number): value is BlockNumber {
  return value === 1 || value === 2 || value === 3;
}

function cleanPhrase(value: string): string {
  return value
    .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitTranscriptFallback(transcript: string): string[] {
  return transcript
    .split(/[\n\r]+|[.!?;]+|,\s*/g)
    .flatMap(segment => segment.split(/(?:^|\s+)(?:and|then|also)\s+/i))
    .map(cleanPhrase)
    .filter(phrase => phrase.length > 0);
}

function tryParseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function readItems(parsed: unknown): string[] | null {
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const items = (parsed as { items?: unknown }).items;
  if (!Array.isArray(items)) {
    return null;
  }
  return items
    .filter((item): item is string => typeof item === 'string')
    .map(cleanPhrase)
    .filter(item => item.length > 0);
}

function extractItemsFromModelOutput(raw: string): string[] | null {
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  const candidates = jsonMatch ? [raw, jsonMatch[0]] : [raw];
  for (const candidate of candidates) {
    const items = readItems(tryParseJson(candidate));
    if (items && items.length > 0) {
      return items;
    }
  }
  return null;
}

let defaultRuntime: LlmRuntime | null = null;

export function getDefaultRuntime(): LlmRuntime {
  if (!defaultRuntime) {
    defaultRuntime = new LlamaRnRuntime({ modelPath: DEFAULT_MODEL_PATH });
  }
  return defaultRuntime;
}

export async function extractBlockItems(
  blockNumber: BlockNumber,
  transcript: string,
  runtime: LlmRuntime = getDefaultRuntime(),
): Promise<string[]> {
  if (!isBlockNumber(blockNumber)) {
    throw new Error(`Invalid block number: ${String(blockNumber)}`);
  }

  const trimmed = transcript.trim();
  if (trimmed.length === 0) {
    return [];
  }

  // Truncate rather than reject so a long dump never loses the earlier instructions.
  const bounded =
    trimmed.length > MAX_TRANSCRIPT_LENGTH
      ? trimmed.slice(0, MAX_TRANSCRIPT_LENGTH)
      : trimmed;

  const prompt = PROMPT_MODULES[blockNumber].buildPrompt(bounded);

  let rawOutput = '';
  try {
    await runtime.resetContext();
    rawOutput = await runtime.complete({ prompt, grammar: EXTRACTION_GRAMMAR });
  } catch {
    return splitTranscriptFallback(bounded);
  }

  const parsed = extractItemsFromModelOutput(rawOutput);
  return parsed ?? splitTranscriptFallback(bounded);
}
