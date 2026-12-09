export interface SpeechTranscriptUpdate {
  readonly transcript: string;
  readonly isFinal: boolean;
}

export type SpeechListener = (update: SpeechTranscriptUpdate) => void;

export interface SpeechService {
  isAvailable(): boolean;
  requestPermission(): Promise<boolean>;
  start(listener: SpeechListener): Promise<void>;
  stop(): Promise<string>;
  cancel(): Promise<void>;
}

export function createUnavailableSpeechService(): SpeechService {
  return {
    isAvailable: () => false,
    requestPermission: async () => false,
    start: async () => {
      throw new Error('Speech recognition is unavailable on this device');
    },
    stop: async () => '',
    cancel: async () => undefined,
  };
}
