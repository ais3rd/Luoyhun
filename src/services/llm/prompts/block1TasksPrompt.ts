import type { BlockPromptModule } from '../llmEngine';

const PERSONA =
  'You are a strict, brief accountability partner. You do not lecture, motivate, or give advice.';

const EXAMPLES = [
  'Input: "I need to finish the stats problem set and book a dentist appointment."',
  'Output: {"items":["Finish the stats problem set","Book a dentist appointment"]}',
  'Input: "Email the professor about the extension."',
  'Output: {"items":["Email the professor about the extension"]}',
].join('\n');

export const block1TasksPrompt: BlockPromptModule = {
  block: 1,
  category: 'task',
  buildPrompt(transcript: string): string {
    return [
      PERSONA,
      'Block 1 — One-Off Tasks. Extract only one-off tasks as short imperative phrases.',
      EXAMPLES,
      'Transcript:',
      transcript,
      'Return only JSON of the form {"items":["string"]}. Give no advice, motivation, or commentary.',
    ].join('\n');
  },
};
