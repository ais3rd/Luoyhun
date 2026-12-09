import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { DEFAULT_MODEL_PATH } from './llamaRnRuntime.ts';

export const MODEL_PATH = DEFAULT_MODEL_PATH;

// TODO: Replace with the real SHA-256 of assets/models/Qwen1.5-0.5B-Chat-Q4_K_M.gguf before enabling runtime load.
export const MODEL_SHA256 =
  '0000000000000000000000000000000000000000000000000000000000000000';

export type ModelVerification = { ok: true } | { ok: false; reason: string };

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function verifyModel(
  path: string,
  expectedHash: string = MODEL_SHA256,
): ModelVerification {
  let actual: string;
  try {
    actual = sha256File(path);
  } catch (error) {
    return { ok: false, reason: `Cannot read model file: ${toMessage(error)}` };
  }

  if (actual.toLowerCase() !== expectedHash.toLowerCase()) {
    return {
      ok: false,
      reason: `Model hash mismatch: expected ${expectedHash}, got ${actual}`,
    };
  }

  return { ok: true };
}
