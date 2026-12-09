import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const NETWORK_STT_MODULES = [
  '@react-native-voice/voice',
  'react-native-voice',
  'react-native-speech-recognition',
  'expo-speech-recognition',
  'react-native-android-speech-recognizer',
] as const;

export interface NetworkSttFinding {
  file: string;
  module: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findNetworkSttImports(
  file: string,
  source: string,
): NetworkSttFinding[] {
  const findings: NetworkSttFinding[] = [];
  for (const moduleName of NETWORK_STT_MODULES) {
    const pattern = new RegExp(
      `(?:from\\s*|import\\s*\\(\\s*|require\\s*\\(\\s*)['"]${escapeRegExp(moduleName)}['"]`,
    );
    if (pattern.test(source)) {
      findings.push({ file, module: moduleName });
    }
  }
  return findings;
}

export function scanDirectoryForNetworkSttImports(
  dirPath: string,
): NetworkSttFinding[] {
  const findings: NetworkSttFinding[] = [];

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
        if (entry.name === '__fixtures__') {
          continue;
        }
        visit(fullPath);
      } else if (/\.(?:ts|tsx)$/.test(entry.name)) {
        findings.push(
          ...findNetworkSttImports(fullPath, readFileSync(fullPath, 'utf8')),
        );
      }
    }
  };

  visit(dirPath);
  return findings;
}

export function assertNoNetworkSttImports(file: string, source: string): void {
  const findings = findNetworkSttImports(file, source);
  if (findings.length > 0) {
    const modules = [...new Set(findings.map(finding => finding.module))].join(
      ', ',
    );
    throw new Error(
      `Network-backed STT import detected in ${file}: ${modules}. ` +
        'Use an on-device recognizer instead (see security/security-privacy-spec.md 8.4).',
    );
  }
}
