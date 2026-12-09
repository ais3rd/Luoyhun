import type { LlmCompletionRequest, LlmRuntime } from './llmEngine';

export const DEFAULT_MODEL_PATH =
  'assets/models/Qwen1.5-0.5B-Chat-Q4_K_M.gguf';

export interface LlamaRnContext {
  completion(params: Record<string, unknown>): Promise<{ text: string }>;
  clearCache(clearData?: boolean): Promise<void>;
  release(): Promise<void>;
}

export interface LlamaRnInitOptions {
  model: string;
  [key: string]: unknown;
}

export interface LlamaRnModule {
  initLlama(options: LlamaRnInitOptions): Promise<LlamaRnContext>;
}

export interface LlamaRnRuntimeOptions {
  modelPath: string;
  loadModule?: () => Promise<LlamaRnModule>;
}

async function loadLlamaRn(): Promise<LlamaRnModule> {
  const module = await import('llama.rn');
  return module as unknown as LlamaRnModule;
}

export class LlamaRnRuntime implements LlmRuntime {
  private readonly modelPath: string;
  private readonly loadModule: () => Promise<LlamaRnModule>;
  private modulePromise: Promise<LlamaRnModule> | null = null;
  private context: LlamaRnContext | null = null;

  constructor(options: LlamaRnRuntimeOptions) {
    this.modelPath = options.modelPath;
    this.loadModule = options.loadModule ?? loadLlamaRn;
  }

  private async ensureContext(): Promise<LlamaRnContext> {
    if (this.context) {
      return this.context;
    }
    if (!this.modulePromise) {
      this.modulePromise = this.loadModule();
    }
    const module = await this.modulePromise;
    this.context = await module.initLlama({ model: this.modelPath });
    return this.context;
  }

  async resetContext(): Promise<void> {
    const context = await this.ensureContext();
    await context.clearCache();
  }

  async complete(request: LlmCompletionRequest): Promise<string> {
    const context = await this.ensureContext();
    const params: Record<string, unknown> = { prompt: request.prompt };
    if (request.grammar) {
      params.grammar = request.grammar;
    }
    const result = await context.completion(params);
    return result.text;
  }

  async release(): Promise<void> {
    if (this.context) {
      await this.context.release();
      this.context = null;
    }
  }
}
