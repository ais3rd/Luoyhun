import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { runMigrations } from './src/db/migrator.ts';
import { createOpSqliteDatabase } from './src/db/opSqliteDatabase';
import { commitBlockItems, createSessionSync } from './src/db/repository.ts';
import type { SqliteDb } from './src/db/schema';
import { InputScreen } from './src/screens/InputScreen.tsx';
import { OutputScreen } from './src/screens/OutputScreen.tsx';
import { stubExtractBlockItems } from './src/services/llm/stubExtractor.ts';
import { createUnavailableSpeechService } from './src/services/stt/speechService.ts';
import type { DumpStateMachineDeps } from './src/state/dumpStateMachine';

export type RootStackParamList = {
  Input: undefined;
  Output: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function buildDeps(db: SqliteDb, onComplete: () => void): DumpStateMachineDeps {
  return {
    createSession: () => createSessionSync(db),
    extractBlockItems: async (blockNumber, transcript) =>
      stubExtractBlockItems(blockNumber, transcript),
    commitBlockItems: (sessionId, blockNumber, rawTranscript, extractedStrings) =>
      commitBlockItems(db, sessionId, blockNumber, rawTranscript, extractedStrings),
    speechService: createUnavailableSpeechService(),
    onComplete,
  };
}

export default function App() {
  const [db, setDb] = useState<SqliteDb | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const database = createOpSqliteDatabase();
      runMigrations(database);
      setDb(database);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  if (error !== null) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Luoyhun could not start</Text>
        <Text style={styles.errorBody}>{error}</Text>
      </View>
    );
  }

  if (db === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Input"
          screenOptions={{ headerShown: false }}
        >
          <Stack.Screen name="Input">
            {({ navigation }) => (
              <InputScreen
                deps={buildDeps(db, () => navigation.navigate('Output'))}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="Output">
            {({ navigation }) => (
              <OutputScreen
                db={db}
                onStartNewDump={() => {
                  navigation.reset({ index: 0, routes: [{ name: 'Input' }] });
                }}
              />
            )}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
    backgroundColor: '#f9fafb',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#b91c1c',
  },
  errorBody: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
  },
});
