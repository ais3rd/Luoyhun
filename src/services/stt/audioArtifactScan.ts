import { readdirSync } from 'node:fs';
import { extname, join } from 'node:path';

export const AUDIO_EXTENSIONS = [
  '.aac',
  '.flac',
  '.m4a',
  '.mp3',
  '.ogg',
  '.opus',
  '.wav',
] as const;

export function scanForAudioArtifacts(dirPath: string): string[] {
  const found: string[] = [];

  const visit = (dir: string): void => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else if (
        (AUDIO_EXTENSIONS as readonly string[]).includes(
          extname(entry.name).toLowerCase(),
        )
      ) {
        found.push(fullPath);
      }
    }
  };

  visit(dirPath);
  found.sort();
  return found;
}
