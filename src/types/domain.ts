import type { BlockNumber, ItemCategory } from '../db/schema';

export interface BlockDefinition {
  readonly block: BlockNumber;
  readonly label: string;
  readonly question: string;
  readonly category: ItemCategory;
}

export const BLOCK_DEFINITIONS: Record<BlockNumber, BlockDefinition> = {
  1: {
    block: 1,
    label: 'One-Off Tasks',
    question: 'What is the single most urgent one-off task you need to finish?',
    category: 'task',
  },
  2: {
    block: 2,
    label: 'Must-Do Habits',
    question: 'Which daily habit must you protect to stay on track?',
    category: 'habit',
  },
  3: {
    block: 3,
    label: 'Saved Notes',
    question: 'What idea or note should be saved for later?',
    category: 'note',
  },
};

export const BLOCK_ORDER: readonly BlockNumber[] = [1, 2, 3];

export interface DumpSession {
  id: string;
  started_at: string;
  completed_at: string | null;
  current_block: number;
  raw_transcript_b1: string | null;
  raw_transcript_b2: string | null;
  raw_transcript_b3: string | null;
}

export interface CapturedItem {
  id: string;
  session_id: string;
  category: ItemCategory;
  content: string;
  is_completed: number;
  last_completed_date: string | null;
  created_at: string;
}
