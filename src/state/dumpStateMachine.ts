import type { BlockNumber } from '../db/schema';
import type {
  SpeechListener,
  SpeechService,
} from '../services/stt/speechService';
import { BLOCK_DEFINITIONS } from '../types/domain.ts';

export type DumpPhase = 'capturing' | 'completed';

export interface DumpState {
  sessionId: string | null;
  currentBlock: BlockNumber;
  lockedBlocks: readonly BlockNumber[];
  transcript: string;
  isRecording: boolean;
  isLocking: boolean;
  microphoneDenied: boolean;
  phase: DumpPhase;
  error: string | null;
  notice: string | null;
  stepLabel: string;
  question: string;
  blockLabel: string;
}

export interface DumpStateMachineDeps {
  createSession: () => string;
  extractBlockItems: (
    blockNumber: BlockNumber,
    transcript: string,
  ) => Promise<string[]>;
  commitBlockItems: (
    sessionId: string,
    blockNumber: BlockNumber,
    rawTranscript: string,
    extractedStrings: string[],
  ) => void | Promise<void>;
  speechService: SpeechService;
  onComplete: () => void;
}

export interface DumpStateMachine {
  getState(): DumpState;
  subscribe(listener: () => void): () => void;
  start(): Promise<void>;
  startRecording(): Promise<void>;
  stopRecording(): Promise<void>;
  setTranscript(text: string): void;
  lockAndAdvance(): Promise<void>;
  skipBlock(): Promise<void>;
  goBack(): boolean;
  dispose(): void;
}

function buildInitialState(sessionId: string | null): DumpState {
  const block: BlockNumber = 1;
  const definition = BLOCK_DEFINITIONS[block];
  return {
    sessionId,
    currentBlock: block,
    lockedBlocks: [],
    transcript: '',
    isRecording: false,
    isLocking: false,
    microphoneDenied: false,
    phase: 'capturing',
    error: null,
    notice: null,
    stepLabel: '1/3',
    question: definition.question,
    blockLabel: definition.label,
  };
}

function nextBlock(block: BlockNumber): BlockNumber | null {
  if (block === 1) {
    return 2;
  }
  if (block === 2) {
    return 3;
  }
  return null;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

export function createDumpStateMachine(
  deps: DumpStateMachineDeps,
): DumpStateMachine {
  let state: DumpState = buildInitialState(null);
  const listeners = new Set<() => void>();
  let speechListener: SpeechListener | null = null;

  function emit(): void {
    for (const listener of [...listeners]) {
      listener();
    }
  }

  function setState(patch: Partial<DumpState>): void {
    state = { ...state, ...patch };
    emit();
  }

  async function start(): Promise<void> {
    if (state.sessionId !== null) {
      return;
    }
    const sessionId = deps.createSession();
    state = buildInitialState(sessionId);
    emit();
  }

  async function startRecording(): Promise<void> {
    if (state.phase !== 'capturing' || state.isRecording || state.isLocking) {
      return;
    }
    if (!deps.speechService.isAvailable()) {
      setState({
        microphoneDenied: true,
        notice: 'Microphone unavailable — type your answer instead.',
      });
      return;
    }
    const granted = await deps.speechService.requestPermission();
    if (!granted) {
      setState({
        microphoneDenied: true,
        notice: 'Microphone permission denied — type your answer instead.',
      });
      return;
    }
    speechListener = update => {
      setState({ transcript: update.transcript });
    };
    await deps.speechService.start(speechListener);
    setState({ isRecording: true, notice: null });
  }

  async function stopRecording(): Promise<void> {
    if (!state.isRecording) {
      return;
    }
    const finalText = await deps.speechService.stop();
    speechListener = null;
    setState({
      isRecording: false,
      transcript: finalText.trim() ? finalText : state.transcript,
    });
  }

  function setTranscript(text: string): void {
    if (state.phase !== 'capturing' || state.isLocking) {
      return;
    }
    setState({ transcript: text, notice: null });
  }

  async function advance(skip: boolean): Promise<void> {
    const sessionId = state.sessionId;
    if (
      sessionId === null ||
      state.phase !== 'capturing' ||
      state.isLocking ||
      state.lockedBlocks.includes(state.currentBlock)
    ) {
      return;
    }

    const block = state.currentBlock;
    setState({ isLocking: true, error: null });

    try {
      if (state.isRecording) {
        const finalText = await deps.speechService.stop();
        speechListener = null;
        state = {
          ...state,
          isRecording: false,
          transcript: finalText.trim() ? finalText : state.transcript,
        };
      }

      const transcript = state.transcript;
      const items =
        skip || transcript.trim().length === 0
          ? []
          : await deps.extractBlockItems(block, transcript);

      await deps.commitBlockItems(sessionId, block, transcript, items);

      const lockedBlocks: readonly BlockNumber[] = [...state.lockedBlocks, block];
      const next = nextBlock(block);

      if (next === null) {
        state = {
          ...state,
          lockedBlocks,
          isLocking: false,
          isRecording: false,
          phase: 'completed',
          notice: null,
        };
        emit();
        deps.onComplete();
        return;
      }

      const definition = BLOCK_DEFINITIONS[next];
      state = {
        ...state,
        lockedBlocks,
        currentBlock: next,
        transcript: '',
        isRecording: false,
        isLocking: false,
        notice: null,
        stepLabel: `${next}/3`,
        question: definition.question,
        blockLabel: definition.label,
      };
      emit();
    } catch (error) {
      setState({
        isLocking: false,
        isRecording: false,
        error: toErrorMessage(error),
      });
    }
  }

  async function lockAndAdvance(): Promise<void> {
    await advance(false);
  }

  async function skipBlock(): Promise<void> {
    await advance(true);
  }

  function goBack(): boolean {
    return false;
  }

  return {
    getState: () => state,
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    startRecording,
    stopRecording,
    setTranscript,
    lockAndAdvance,
    skipBlock,
    goBack,
    dispose: () => {
      listeners.clear();
      speechListener = null;
    },
  };
}
