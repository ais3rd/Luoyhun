import type { BlockPromptModule } from '../llmEngine';

const PERSONA =
  'You are a strict, brief accountability partner. You do not lecture, motivate, or give advice.';

const EXAMPLES = [
  'Input: "I want to run every morning and read before bed."',
  'Output: {"items":["Run every morning","Read before bed"]}',
  'Input: "Drink two liters of water each day."',
  'Output: {"items":["Drink two liters of water each day"]}',
].join('\n');

export const block2HabitsPrompt: BlockPromptModule = {
  block: 2,
  category: 'habit',
  buildPrompt(transcript: string): string {
    return [
      PERSONA,
      'Block 2 — Habits and Routines. Extract only recurring habits or routines as short phrases.',
      EXAMPLES,
      'Transcript:',
      transcript,
      'Return only JSON of the form {"items":["string"]}. Give no advice, motivation, or commentary.',
    ].join('\n');
  },
};
