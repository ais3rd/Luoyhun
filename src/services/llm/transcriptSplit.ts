export function cleanPhrase(value: string): string {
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
