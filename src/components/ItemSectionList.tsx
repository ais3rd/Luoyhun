import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CapturedItem } from '../types/domain';

export interface ItemSectionListProps {
  title: string;
  items: CapturedItem[];
  showCheckbox: boolean;
  onToggle?: (id: string, next: boolean) => void;
}

export function ItemSectionList({
  title,
  items,
  showCheckbox,
  onToggle,
}: ItemSectionListProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{title}</Text>
      {items.map(item => {
        const done = item.is_completed === 1;
        return (
          <View key={item.id} style={styles.row}>
            {showCheckbox ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                onPress={() => onToggle?.(item.id, !done)}
                style={[styles.checkbox, done ? styles.checkboxDone : null]}
              >
                {done ? <Text style={styles.checkmark}>✓</Text> : null}
              </Pressable>
            ) : (
              <Text style={styles.bullet}>•</Text>
            )}
            <Text style={[styles.content, done ? styles.contentDone : null]}>
              {item.content}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#6b7280',
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderRadius: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#9ca3af',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxDone: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  checkmark: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  bullet: {
    color: '#6b7280',
    fontSize: 18,
    lineHeight: 24,
  },
  content: {
    flex: 1,
    fontSize: 16,
    color: '#111827',
  },
  contentDone: {
    color: '#9ca3af',
    textDecorationLine: 'line-through',
  },
});
