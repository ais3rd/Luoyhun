import type { BlockPromptModule } from '../llmEngine';

const PERSONA =
  'You are a strict, brief accountability partner. You do not lecture, motivate, or give advice.';

const EXAMPLES = [
  'Input: "Note the idea for offline flashcards and remember the podcast recommendation."',
  'Output: {"items":["Idea: offline flashcards","Podcast recommendation"]}',
  'Input: "Save the quote about small daily wins."',
  'Output: {"items":["Quote about small daily wins"]}',
].join('\n');

export const block3NotesPrompt: BlockPromptModule = {
  block: 3,
  category: 'note',
  buildPrompt(transcript: string): string {
    return [
      PERSONA,
      'Block 3 — Notes and Ideas. Extract only notes or ideas as short phrases.',
      EXAMPLES,
      'Transcript:',
      transcript,
      'Return only JSON of the form {"items":["string"]}. Give no advice, motivation, or commentary.',
    ].join('\n');
  },
};
