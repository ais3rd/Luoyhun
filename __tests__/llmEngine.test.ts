import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  EXTRACTION_GRAMMAR,
  MAX_TRANSCRIPT_LENGTH,
  extractBlockItems,
  splitTranscriptFallback,
} from '../src/services/llm/llmEngine.ts';
import type {
  LlmCompletionRequest,
  LlmRuntime,
} from '../src/services/llm/llmEngine.ts';
import {
  LlamaRnRuntime,
  DEFAULT_MODEL_PATH,
} from '../src/services/llm/llamaRnRuntime.ts';
import type {
  LlamaRnContext,
  LlamaRnInitOptions,
  LlamaRnModule,
} from '../src/services/llm/llamaRnRuntime.ts';
import type { BlockNumber } from '../src/db/schema.ts';

class FakeRuntime implements LlmRuntime {
  readonly completions: LlmCompletionRequest[] = [];
  readonly order: string[] = [];
  resetCalls = 0;
  private readonly respond: (request: LlmCompletionRequest) => string;

  constructor(respond: (request: LlmCompletionRequest) => string) {
    this.respond = respond;
  }

  async resetContext(): Promise<void> {
    this.resetCalls += 1;
    this.order.push('reset');
  }

  async complete(request: LlmCompletionRequest): Promise<string> {
    this.order.push('complete');
    this.completions.push(request);
    return this.respond(request);
  }
}

test('extractBlockItems parses valid JSON into a clean string array', async () => {
  const runtime = new FakeRuntime(() =>
    JSON.stringify({ items: ['  buy milk ', '', 'email professor'] }),
  );

  const items = await extractBlockItems(1, 'buy milk and email professor', runtime);

  assert.deepEqual(items, ['buy milk', 'email professor']);
});

test('extractBlockItems enforces the JSON grammar on the extraction call', async () => {
  const runtime = new FakeRuntime(() => JSON.stringify({ items: ['ship it'] }));

  await extractBlockItems(1, 'ship it', runtime);

  assert.equal(runtime.completions.length, 1);
  const request = runtime.completions[0];
  assert.ok(request);
  assert.equal(request.grammar, EXTRACTION_GRAMMAR);
  assert.match(EXTRACTION_GRAMMAR, /items/);
});

test('extractBlockItems clears the KV cache before each block so context never leaks', async () => {
  const runtime = new FakeRuntime(request =>
    JSON.stringify({ items: [`item-from-${request.prompt.length}`] }),
  );

  await extractBlockItems(1, 'ALPHA_TASK', runtime);
  await extractBlockItems(2, 'BRAVO_HABIT', runtime);
  await extractBlockItems(3, 'CHARLIE_NOTE', runtime);

  assert.equal(runtime.resetCalls, 3);
  assert.deepEqual(
    runtime.order.slice(0, 2),
    ['reset', 'complete'],
  );

  const [block1, block2, block3] = runtime.completions;
  assert.ok(block1);
  assert.ok(block2);
  assert.ok(block3);
  assert.ok(block1.prompt.includes('ALPHA_TASK'));
  assert.match(block1.prompt, /One-Off Tasks/);

  assert.ok(block2.prompt.includes('BRAVO_HABIT'));
  assert.doesNotMatch(block2.prompt, /ALPHA_TASK/);
  assert.doesNotMatch(block2.prompt, /One-Off Tasks/);
  assert.match(block2.prompt, /Habits/);

  assert.ok(block3.prompt.includes('CHARLIE_NOTE'));
  assert.doesNotMatch(block3.prompt, /ALPHA_TASK/);
  assert.doesNotMatch(block3.prompt, /BRAVO_HABIT/);
  assert.match(block3.prompt, /Notes/);
});

test('extractBlockItems falls back to regex splitting on malformed LLM output', async () => {
  const runtime = new FakeRuntime(
    () => 'Sure! Here is a friendly sentence that is not JSON at all.',
  );

  const items = await extractBlockItems(
    1,
    'buy milk. email professor, and call mom',
    runtime,
  );

  assert.ok(items.length > 0);
  assert.deepEqual(items, ['buy milk', 'email professor', 'call mom']);
});

test('extractBlockItems does not throw when the runtime itself throws', async () => {
  const runtime = new FakeRuntime(() => {
    throw new Error('inference blew up');
  });

  const items = await extractBlockItems(2, 'drink water', runtime);

  assert.deepEqual(items, ['drink water']);
});

test('extractBlockItems returns an empty array and skips inference for blank input', async () => {
  const runtime = new FakeRuntime(() => JSON.stringify({ items: ['nope'] }));

  const items = await extractBlockItems(1, '   ', runtime);

  assert.deepEqual(items, []);
  assert.equal(runtime.completions.length, 0);
  assert.equal(runtime.resetCalls, 0);
});

test('extractBlockItems rejects an invalid block number', async () => {
  const runtime = new FakeRuntime(() => JSON.stringify({ items: [] }));
  const invalid = 4 as unknown as BlockNumber;

  await assert.rejects(
    () => extractBlockItems(invalid, 'something', runtime),
    /invalid block/i,
  );
});

test('extractBlockItems caps oversized transcripts before prompting the model', async () => {
  assert.equal(MAX_TRANSCRIPT_LENGTH, 4000);
  const runtime = new FakeRuntime(() => JSON.stringify({ items: ['ok'] }));
  const transcript =
    'x'.repeat(MAX_TRANSCRIPT_LENGTH + 500) + 'TAIL_MARKER_SHOULD_NEVER_APPEAR';

  await extractBlockItems(1, transcript, runtime);

  const request = runtime.completions[0];
  assert.ok(request);
  assert.doesNotMatch(request.prompt, /TAIL_MARKER_SHOULD_NEVER_APPEAR/);
  assert.ok(request.prompt.includes('x'.repeat(64)));
});

test('splitTranscriptFallback splits sentences, commas and conjunctions', () => {  assert.deepEqual(
    splitTranscriptFallback('buy milk. email professor, and call mom'),
    ['buy milk', 'email professor', 'call mom'],
  );
});

test('LlamaRnRuntime loads the model, clears the cache and forwards grammar', async () => {
  let initCount = 0;
  let initOptions: LlamaRnInitOptions | undefined;
  let cacheCleared = false;
  let completionParams: Record<string, unknown> | undefined;

  const context: LlamaRnContext = {
    async completion(params) {
      completionParams = params;
      return { text: JSON.stringify({ items: ['x'] }) };
    },
    async clearCache() {
      cacheCleared = true;
    },
    async release() {},
  };

  const fakeModule: LlamaRnModule = {
    async initLlama(options) {
      initCount += 1;
      initOptions = options;
      return context;
    },
  };

  const runtime = new LlamaRnRuntime({
    modelPath: DEFAULT_MODEL_PATH,
    loadModule: async () => fakeModule,
  });

  await runtime.resetContext();
  assert.equal(initCount, 1);
  assert.equal(initOptions?.model, DEFAULT_MODEL_PATH);
  assert.equal(cacheCleared, true);

  const text = await runtime.complete({
    prompt: 'hello',
    grammar: EXTRACTION_GRAMMAR,
  });
  assert.equal(text, JSON.stringify({ items: ['x'] }));
  assert.equal(completionParams?.prompt, 'hello');
  assert.equal(completionParams?.grammar, EXTRACTION_GRAMMAR);
  assert.equal(initCount, 1);
});
