import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDumpStateMachine,
} from './dumpStateMachine';
import type {
  DumpState,
  DumpStateMachine,
  DumpStateMachineDeps,
} from './dumpStateMachine';

export interface UseDumpStateMachineResult {
  state: DumpState;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  setTranscript: (text: string) => void;
  lockAndAdvance: () => Promise<void>;
  skipBlock: () => Promise<void>;
  goBack: () => boolean;
}

export function useDumpStateMachine(
  deps: DumpStateMachineDeps,
): UseDumpStateMachineResult {
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const machineRef = useRef<DumpStateMachine | null>(null);
  let machine = machineRef.current;
  if (machine === null) {
    machine = createDumpStateMachine(depsRef.current);
    machineRef.current = machine;
  }

  const [state, setState] = useState<DumpState>(() => machine.getState());

  useEffect(() => {
    const unsubscribe = machine.subscribe(() => setState(machine.getState()));
    void machine.start();
    setState(machine.getState());
    return () => {
      unsubscribe();
      machine.dispose();
    };
  }, [machine]);

  const startRecording = useCallback(() => machine.startRecording(), [machine]);
  const stopRecording = useCallback(() => machine.stopRecording(), [machine]);
  const setTranscript = useCallback(
    (text: string) => machine.setTranscript(text),
    [machine],
  );
  const lockAndAdvance = useCallback(
    () => machine.lockAndAdvance(),
    [machine],
  );
  const skipBlock = useCallback(() => machine.skipBlock(), [machine]);
  const goBack = useCallback(() => machine.goBack(), [machine]);

  return {
    state,
    startRecording,
    stopRecording,
    setTranscript,
    lockAndAdvance,
    skipBlock,
    goBack,
  };
}
