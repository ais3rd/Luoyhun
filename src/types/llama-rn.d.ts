declare module 'llama.rn' {
  export interface LlamaContext {
    completion(params: Record<string, unknown>): Promise<{ text: string }>;
    clearCache(clearData?: boolean): Promise<void>;
    release(): Promise<void>;
  }

  export interface InitLlamaOptions {
    model: string;
    [key: string]: unknown;
  }

  export function initLlama(options: InitLlamaOptions): Promise<LlamaContext>;
}
