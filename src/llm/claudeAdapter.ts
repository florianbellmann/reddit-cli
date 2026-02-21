import Anthropic from "@anthropic-ai/sdk";
import { LLMAdapter, LLMGenerationOptions } from "./base";

export class ClaudeAdapter implements LLMAdapter {
  public readonly name = "claude";
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly defaultTemperature: number;
  private readonly defaultMaxTokens: number;

  constructor(options: { model: string; temperature?: number; maxTokens?: number }) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY environment variable is required for Claude");
    }

    this.client = new Anthropic({ apiKey });
    this.model = options.model;
    this.defaultTemperature = options.temperature ?? 0.2;
    this.defaultMaxTokens = options.maxTokens ?? 800;
  }

  async complete(prompt: string, options?: LLMGenerationOptions): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: options?.maxTokens ?? this.defaultMaxTokens,
      temperature: options?.temperature ?? this.defaultTemperature,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    });

    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("\n")
      .trim();

    return text;
  }
}
