"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const chalk_1 = __importDefault(require("chalk"));
const inquirer_1 = __importDefault(require("inquirer"));
const util_1 = __importDefault(require("util"));
const child_process_1 = require("child_process");
const ora_1 = __importDefault(require("ora"));
const config_1 = require("./config");
const catalog_1 = require("./catalog");
const historyStore_1 = require("./historyStore");
const stateStore_1 = require("./stateStore");
const redditClient_1 = require("./redditClient");
const llm_1 = require("./llm");
const summarizer_1 = require("./summarizer");
const codexSummarizer_1 = require("./codexSummarizer");
const trendSearch_1 = require("./trendSearch");
const app_1 = require("./app");
const execAsync = util_1.default.promisify(child_process_1.exec);
function osc8Link(url, text) {
    return `\x1b]8;;${url}\x07${text}\x1b]8;;\x07`;
}
async function run() {
    const spinner = (0, ora_1.default)("Fetching Reddit feeds...").start();
    try {
        const args = new Set(process.argv.slice(2));
        const config = (0, config_1.loadConfig)();
        const catalog = (0, catalog_1.parseCatalog)(config.feedsFile);
        const history = new historyStore_1.HistoryStore(config.historyFile, config.historyRetentionDays);
        const stateStore = new stateStore_1.StateStore(config.stateFile);
        const storedLastRunAt = stateStore.getLastRunAt();
        const lastRunAt = storedLastRunAt
            ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const redditClient = new redditClient_1.RedditClient(config.reddit);
        const llm = (0, llm_1.createLLMAdapter)(config);
        const summarizer = config.codexSummarizer
            ? new codexSummarizer_1.CodexSummarizer({
                codexCommand: config.codexSummarizer.command,
                model: config.codexSummarizer.model,
            })
            : new summarizer_1.Summarizer(llm);
        const trendAdapter = (0, trendSearch_1.createTrendSearchAdapter)(config);
        const renderer = (sections, trends) => renderBriefing(sections, trends, lastRunAt);
        const promptAdapter = createPromptAdapter(history);
        const opener = async (links) => {
            await openLinks(links.map((link) => link.link));
        };
        const result = await (0, app_1.runWorkflow)({
            catalog,
            redditClient,
            summarizer,
            history,
            stateStore,
            lastRunAt,
            spinner,
            prompt: promptAdapter,
            renderer,
            opener,
            trendAdapter,
            trendMaxResults: config.trends?.maxResults,
            logger: console,
        }, {
            sectionsEnabled: !args.has("--trends-only"),
            trendsEnabled: !args.has("--sections-only"),
        });
        spinner.stop();
        if (!result.selectedLinks.length) {
            console.log(chalk_1.default.gray("No links selected. See you next run."));
        }
        else if (!result.openedLinks) {
            console.log(chalk_1.default.blue("Selections saved but not opened."));
        }
        else {
            console.log(chalk_1.default.green(`Opened ${result.selectedLinks.length} link(s).`));
        }
    }
    catch (error) {
        spinner.stop();
        console.error(chalk_1.default.red(`Fatal error: ${error.message}`));
        process.exitCode = 1;
    }
}
function createPromptAdapter(_history) {
    return {
        async selectLinks(groups) {
            if (!groups.length) {
                return [];
            }
            const choices = [];
            groups.forEach((group) => {
                choices.push(new inquirer_1.default.Separator(`—— ${group.group} ——`));
                group.entries.forEach((entry) => {
                    const seenLabel = entry.source === "reddit" && entry.seen ? chalk_1.default.dim(" (seen)") : "";
                    choices.push({
                        name: `${entry.label}${seenLabel}`,
                        value: entry.id,
                        short: entry.label,
                        disabled: !entry.link,
                    });
                });
            });
            const answers = await inquirer_1.default.prompt([
                {
                    type: "checkbox",
                    name: "selections",
                    message: "Select discussions or trend references to open",
                    choices,
                    pageSize: 20,
                },
            ]);
            return answers.selections ?? [];
        },
        async confirmOpen(count) {
            const answers = await inquirer_1.default.prompt([
                {
                    type: "confirm",
                    name: "openNow",
                    message: `Open ${count} link(s) in your browser?`,
                    default: true,
                },
            ]);
            return answers.openNow;
        },
    };
}
function renderBriefing(sections, trends, lastRunAt) {
    const fromLabel = new Date(lastRunAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const toLabel = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
    console.log(chalk_1.default.bold.cyan(`\nReddit Briefing — ${fromLabel} to ${toLabel}`));
    sections.forEach((summary) => {
        console.log(chalk_1.default.bold(`\n${summary.sectionTitle}`));
        console.log(chalk_1.default.green(summary.headline));
        summary.keyIdeas.slice(0, 5).forEach((idea) => console.log(` • ${idea}`));
        if (summary.standoutPosts.length) {
            console.log(chalk_1.default.gray("Standout discussions:"));
            summary.standoutPosts.forEach((post, index) => {
                const linkText = `${post.title} (${post.subreddit})`;
                console.log(`   ${index + 1}. ${osc8Link(post.link, linkText)}`);
                console.log(chalk_1.default.gray(`      ${post.reason}`));
            });
        }
        if (summary.followUpQuestions.length) {
            console.log(chalk_1.default.yellow("   Follow-up:"));
            summary.followUpQuestions.forEach((question) => console.log(`     - ${question}`));
        }
    });
    if (trends.length) {
        console.log(chalk_1.default.bold.magenta("\nTrend Radar"));
        trends.forEach((trend) => {
            console.log(chalk_1.default.bold(`\n${trend.topic}`));
            console.log(chalk_1.default.green(trend.headline));
            trend.highlights.slice(0, 5).forEach((highlight) => console.log(` • ${highlight}`));
            if (trend.references.length) {
                console.log(chalk_1.default.gray(" References:"));
                trend.references.forEach((reference, index) => {
                    const refDisplay = reference.url
                        ? osc8Link(reference.url, reference.title)
                        : reference.title;
                    console.log(`   ${index + 1}. ${refDisplay}`);
                });
            }
        });
    }
}
async function openLinks(links) {
    for (const link of links) {
        await openSingleLink(link);
    }
}
async function openSingleLink(url) {
    const platform = process.platform;
    if (platform === "darwin") {
        await execAsync(`open "${url}"`);
    }
    else if (platform === "win32") {
        await execAsync(`start "" "${url}"`, { shell: "cmd.exe" });
    }
    else {
        await execAsync(`xdg-open "${url}"`);
    }
}
run();
