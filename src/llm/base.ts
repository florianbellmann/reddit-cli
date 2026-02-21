export interface LLMGenerationOptions {
  maxTokens?: number;
  temperature?: number;
}

export interface LLMAdapter {
  readonly name: string;
  complete(prompt: string, options?: LLMGenerationOptions): Promise<string>;
}
