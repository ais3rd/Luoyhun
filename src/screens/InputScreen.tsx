import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { VoiceCaptureBox } from '../components/VoiceCaptureBox';
import type { DumpStateMachineDeps } from '../state/dumpStateMachine';
import { useDumpStateMachine } from '../state/useDumpStateMachine';

export interface InputScreenProps {
  deps: DumpStateMachineDeps;
}

export function InputScreen({ deps }: InputScreenProps) {
  const {
    state,
    startRecording,
    stopRecording,
    setTranscript,
    lockAndAdvance,
    skipBlock,
    goBack,
  } = useDumpStateMachine(deps);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        goBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [goBack]);

  if (state.phase === 'completed') {
    return null;
  }

  const isBlank = state.transcript.trim().length === 0;

  return (
    <View style={styles.screen}>
      <Text style={styles.step}>
        {`${state.stepLabel} — ${state.blockLabel}`}
      </Text>
      <Text style={styles.question}>{state.question}</Text>

      <VoiceCaptureBox
        transcript={state.transcript}
        isRecording={state.isRecording}
        microphoneDenied={state.microphoneDenied}
        notice={state.notice}
        onChangeTranscript={setTranscript}
        onToggleRecording={() => {
          if (state.isRecording) {
            void stopRecording();
          } else {
            void startRecording();
          }
        }}
      />

      {state.error ? <Text style={styles.error}>{state.error}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={state.isLocking}
          onPress={() => {
            void lockAndAdvance();
          }}
          style={[styles.lockButton, state.isLocking ? styles.disabled : null]}
        >
          <Text style={styles.lockText}>
            {state.isLocking ? 'Locking…' : 'Lock & Next'}
          </Text>
        </Pressable>

        {isBlank ? (
          <Pressable
            accessibilityRole="button"
            disabled={state.isLocking}
            onPress={() => {
              void skipBlock();
            }}
          >
            <Text style={styles.skipText}>Skip this block</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 20,
    justifyContent: 'center',
    backgroundColor: '#f9fafb',
  },
  step: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#6b7280',
    textTransform: 'uppercase',
  },
  question: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 32,
    color: '#111827',
  },
  actions: {
    gap: 14,
    alignItems: 'center',
  },
  lockButton: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  lockText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  skipText: {
    color: '#6b7280',
    fontSize: 14,
  },
  error: {
    color: '#b91c1c',
    fontSize: 13,
  },
});
