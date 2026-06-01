"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadConfig = loadConfig;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const DEFAULT_CONFIG_PATH = "config.json";
function loadConfig(customPath) {
    const configPath = resolveConfigPath(customPath);
    if (!fs_1.default.existsSync(configPath)) {
        throw new Error(`Configuration file not found at ${configPath}`);
    }
    const raw = fs_1.default.readFileSync(configPath, "utf8");
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch (error) {
        throw new Error(`Unable to parse configuration JSON: ${error.message}`);
    }
    return withDefaults(parsed, configPath);
}
function resolveConfigPath(customPath) {
    const requestedPath = customPath ?? process.env.REDDIT_CLI_CONFIG ?? DEFAULT_CONFIG_PATH;
    return path_1.default.isAbsolute(requestedPath)
        ? requestedPath
        : path_1.default.join(process.cwd(), requestedPath);
}
function resolveToAbsolute(filePath) {
    return path_1.default.isAbsolute(filePath)
        ? filePath
        : path_1.default.join(process.cwd(), filePath);
}
function withDefaults(config, sourcePath) {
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
    const stateFile = config.stateFile
        ?? path_1.default.join(path_1.default.dirname(resolveToAbsolute(config.historyFile)), "state.json");
    const codexSummarizerDefaults = config.codexSummarizer
        ? {
            command: config.codexSummarizer.command ?? "codex",
            model: config.codexSummarizer.model ?? process.env.MODEL ?? "o4-mini",
        }
        : null;
    return {
        feedsFile: config.feedsFile,
        historyFile: config.historyFile,
        historyRetentionDays: config.historyRetentionDays ?? 10,
        stateFile,
        reddit: redditDefaults,
        llm: {
            provider: llmProvider,
            claude: config.llm.claude,
            codexCli: config.llm.codexCli,
        },
        trends: trendsDefaults,
        codexSummarizer: codexSummarizerDefaults,
    };
}
