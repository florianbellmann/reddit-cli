import { AppConfig } from "../types";
import { LLMAdapter } from "./base";
import { ClaudeAdapter } from "./claudeAdapter";
import { CodexCliAdapter } from "./codexCliAdapter";

export function createLLMAdapter(config: AppConfig): LLMAdapter {
  switch (config.llm.provider) {
    case "codex-cli":
      if (!config.llm.codexCli) {
        throw new Error("codexCli configuration missing");
      }
      return new CodexCliAdapter({
        command: config.llm.codexCli.command,
        args: config.llm.codexCli.args,
        environment: config.llm.codexCli.environment,
      });
    case "claude":
    default:
      if (!config.llm.claude?.model) {
        throw new Error("Claude model not configured");
      }
      return new ClaudeAdapter({
        model: config.llm.claude.model,
        temperature: config.llm.claude.temperature,
        maxTokens: config.llm.claude.maxTokens,
      });
  }
}
