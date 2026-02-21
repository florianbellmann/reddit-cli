import { spawn } from "child_process";
import { LLMAdapter, LLMGenerationOptions } from "./base";

interface CodexCliOptions {
  command: string;
  args?: string[];
  environment?: Record<string, string>;
}

export class CodexCliAdapter implements LLMAdapter {
  public readonly name = "codex-cli";
  private readonly command: string;
  private readonly args: string[];
  private readonly env: NodeJS.ProcessEnv;

  constructor(options: CodexCliOptions) {
    this.command = options.command;
    this.args = options.args ?? [];
    this.env = { ...process.env, ...options.environment };
  }

  async complete(prompt: string, _options?: LLMGenerationOptions): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, this.args, {
        env: this.env,
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
      });

      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });

      child.on("error", (error) => reject(error));

      child.on("close", (code) => {
        if (code !== 0) {
          reject(new Error(`Codex CLI exited with code ${code}: ${stderr}`));
        } else {
          resolve(stdout.trim());
        }
      });

      child.stdin.write(prompt);
      child.stdin.end();
    });
  }
}
