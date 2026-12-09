import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export interface VoiceCaptureBoxProps {
  transcript: string;
  isRecording: boolean;
  microphoneDenied: boolean;
  notice: string | null;
  onChangeTranscript: (text: string) => void;
  onToggleRecording: () => void;
}

export function VoiceCaptureBox({
  transcript,
  isRecording,
  microphoneDenied,
  notice,
  onChangeTranscript,
  onToggleRecording,
}: VoiceCaptureBoxProps) {
  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        onPress={onToggleRecording}
        style={[styles.micButton, isRecording ? styles.micActive : null]}
      >
        <Text style={styles.micText}>{isRecording ? 'Stop' : 'Record'}</Text>
      </Pressable>

      <Text style={styles.preview} numberOfLines={4}>
        {transcript.trim().length > 0
          ? transcript
          : 'Your words will appear here.'}
      </Text>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <TextInput
        style={styles.input}
        value={transcript}
        onChangeText={onChangeTranscript}
        placeholder={
          microphoneDenied ? 'Type your answer instead' : 'Or type your answer'
        }
        multiline
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 12,
  },
  micButton: {
    alignSelf: 'center',
    paddingVertical: 14,
    paddingHorizontal: 36,
    borderRadius: 999,
    backgroundColor: '#1f2937',
  },
  micActive: {
    backgroundColor: '#dc2626',
  },
  micText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  preview: {
    minHeight: 48,
    color: '#111827',
    fontSize: 15,
    lineHeight: 22,
  },
  notice: {
    color: '#b45309',
    fontSize: 13,
  },
  input: {
    minHeight: 72,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: '#111827',
    textAlignVertical: 'top',
  },
});
