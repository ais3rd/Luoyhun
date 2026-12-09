import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ItemSectionList } from '../components/ItemSectionList';
import { getActiveItems, toggleItemComplete } from '../db/repository';
import type { ActiveItemBuckets } from '../db/repository';
import type { SqliteDb } from '../db/schema';

const EMPTY_BUCKETS: ActiveItemBuckets = { tasks: [], habits: [], notes: [] };

export interface OutputScreenProps {
  db: SqliteDb;
  onStartNewDump: () => void;
}

export function OutputScreen({ db, onStartNewDump }: OutputScreenProps) {
  const [buckets, setBuckets] = useState<ActiveItemBuckets>(EMPTY_BUCKETS);

  const load = useCallback(() => {
    setBuckets(getActiveItems(db));
  }, [db]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = useCallback(
    (id: string, next: boolean) => {
      const today = new Date().toISOString().slice(0, 10);
      void toggleItemComplete(db, id, next, next ? today : null).then(load);
    },
    [db, load],
  );

  const isEmpty =
    buckets.tasks.length === 0 &&
    buckets.habits.length === 0 &&
    buckets.notes.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {isEmpty ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Nothing captured yet</Text>
          <Text style={styles.emptyBody}>
            Do a quick 3-block dump and your items will show up here.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          <ItemSectionList
            title="One-Off Tasks"
            items={buckets.tasks}
            showCheckbox
            onToggle={handleToggle}
          />
          <ItemSectionList
            title="Must-Do Habits"
            items={buckets.habits}
            showCheckbox
            onToggle={handleToggle}
          />
          <ItemSectionList
            title="Saved Notes"
            items={buckets.notes}
            showCheckbox={false}
          />
        </ScrollView>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={onStartNewDump}
        style={styles.button}
      >
        <Text style={styles.buttonText}>Start New Dump</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  list: {
    padding: 24,
    gap: 24,
  },
  empty: {
    flex: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 22,
    color: '#6b7280',
    textAlign: 'center',
  },
  button: {
    margin: 24,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
});
