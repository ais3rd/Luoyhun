import type { BlockNumber } from '../../db/schema';
import { splitTranscriptFallback } from './transcriptSplit.ts';

// Llama.rn is intentionally not bundled yet: this stub keeps the capture loop
// fully usable offline by reusing the deterministic transcript splitter.
export function stubExtractBlockItems(
  _blockNumber: BlockNumber,
  transcript: string,
): string[] {
  return splitTranscriptFallback(transcript);
}
