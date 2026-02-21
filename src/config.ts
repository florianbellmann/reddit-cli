import fs from "fs";
import path from "path";
import { AppConfig } from "./types";

const DEFAULT_CONFIG_PATH = "config.json";

export function loadConfig(customPath?: string): AppConfig {
  const configPath = resolveConfigPath(customPath);
  if (!fs.existsSync(configPath)) {
    throw new Error(`Configuration file not found at ${configPath}`);
  }

  const raw = fs.readFileSync(configPath, "utf8");
  let parsed: Partial<AppConfig>;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Unable to parse configuration JSON: ${(error as Error).message}`);
  }

  return withDefaults(parsed, configPath);
}

function resolveConfigPath(customPath?: string): string {
  const requestedPath = customPath ?? process.env.REDDIT_CLI_CONFIG ?? DEFAULT_CONFIG_PATH;
  return path.isAbsolute(requestedPath)
    ? requestedPath
    : path.join(process.cwd(), requestedPath);
}

function withDefaults(config: Partial<AppConfig>, sourcePath: string): AppConfig {
  if (!config.feedsFile) {
    throw new Error(`feedsFile missing in ${sourcePath}`);
  }

  if (!config.historyFile) {
    throw new Error(`historyFile missing in ${sourcePath}`);
  }

  if (!config.llm) {
    throw new Error(`llm configuration missing in ${sourcePath}`);
  }

  const redditDefaults = {
    limitPerFeed: config.reddit?.limitPerFeed ?? 8,
    timeRange: config.reddit?.timeRange ?? "week",
  };

  const llmProvider = config.llm.provider ?? "claude";
  if (llmProvider === "claude" && !config.llm.claude?.model) {
    throw new Error(`Claude model must be configured in ${sourcePath}`);
  }

  if (llmProvider === "codex-cli" && !config.llm.codexCli?.command) {
    throw new Error(`Codex CLI command missing in ${sourcePath}`);
  }

  const trendsDefaults = config.trends
    ? {
        provider: config.trends.provider ?? "tavily",
        maxResults: config.trends.maxResults ?? 3,
        searchDepth: config.trends.searchDepth ?? "advanced",
      }
    : undefined;

  return {
    feedsFile: config.feedsFile,
    historyFile: config.historyFile,
    historyRetentionDays: config.historyRetentionDays ?? 10,
    reddit: redditDefaults,
    llm: {
      provider: llmProvider,
      claude: config.llm.claude,
      codexCli: config.llm.codexCli,
    },
    trends: trendsDefaults,
  };
}
