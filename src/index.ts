import chalk from "chalk";
import inquirer from "inquirer";
import util from "util";
import { exec } from "child_process";

import { loadConfig } from "./config";
import { parseCatalog } from "./catalog";
import { HistoryStore } from "./historyStore";
import { RedditClient } from "./redditClient";
import { createLLMAdapter } from "./llm";
import { Summarizer } from "./summarizer";
import { createTrendSearchAdapter } from "./trendSearch";
import { runWorkflow, PromptAdapter, LinkGroup, SelectableLink } from "./app";
import { SectionSummary, TrendSummary } from "./types";

const execAsync = util.promisify(exec);

async function run() {
  try {
    const args = new Set(process.argv.slice(2));
    const config = loadConfig();
    const catalog = parseCatalog(config.feedsFile);
    const history = new HistoryStore(config.historyFile, config.historyRetentionDays);
    const redditClient = new RedditClient(config.reddit);
    const llm = createLLMAdapter(config);
    const summarizer = new Summarizer(llm);
    const trendAdapter = createTrendSearchAdapter(config);

    const renderer = (sections: SectionSummary[], trends: TrendSummary[]) =>
      renderBriefing(sections, trends);
    const promptAdapter = createPromptAdapter(history);
    const opener = async (links: SelectableLink[]) => {
      await openLinks(links.map((link) => link.link));
    };

    const result = await runWorkflow(
      {
        catalog,
        redditClient,
        summarizer,
        history,
        prompt: promptAdapter,
        renderer,
        opener,
        trendAdapter,
        trendMaxResults: config.trends?.maxResults,
        logger: console,
      },
      {
        sectionsEnabled: !args.has("--trends-only"),
        trendsEnabled: !args.has("--sections-only"),
      }
    );

    if (!result.selectedLinks.length) {
      console.log(chalk.gray("No links selected. See you next run."));
    } else if (!result.openedLinks) {
      console.log(chalk.blue("Selections saved but not opened."));
    } else {
      console.log(chalk.green(`Opened ${result.selectedLinks.length} link(s).`));
    }
  } catch (error) {
    console.error(chalk.red(`Fatal error: ${(error as Error).message}`));
    process.exitCode = 1;
  }
}

function createPromptAdapter(_history: HistoryStore): PromptAdapter {
  return {
    async selectLinks(groups: LinkGroup[]): Promise<string[]> {
      if (!groups.length) {
        return [];
      }

      const choices: any[] = [];
      groups.forEach((group) => {
        choices.push(new inquirer.Separator(`—— ${group.group} ——`));
        group.entries.forEach((entry) => {
          const seenLabel = entry.source === "reddit" && entry.seen ? chalk.dim(" (seen)") : "";
          choices.push({
            name: `${entry.label}${seenLabel}`,
            value: entry.id,
            short: entry.label,
            disabled: !entry.link,
          });
        });
      });

      const answers = await inquirer.prompt<{ selections: string[] }>([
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
    async confirmOpen(count: number): Promise<boolean> {
      const answers = await inquirer.prompt<{ openNow: boolean }>([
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

function renderBriefing(sections: SectionSummary[], trends: TrendSummary[]) {
  console.log(chalk.bold.cyan("\nWeekly Reddit Briefing"));
  sections.forEach((summary) => {
    console.log(chalk.bold(`\n${summary.sectionTitle}`));
    console.log(chalk.green(summary.headline));
    summary.keyIdeas.slice(0, 5).forEach((idea) => console.log(` • ${idea}`));
    if (summary.standoutPosts.length) {
      console.log(chalk.gray("Standout discussions:"));
      summary.standoutPosts.forEach((post, index) => {
        console.log(`   ${index + 1}. ${post.title} (${post.subreddit})`);
        console.log(chalk.gray(`      ${post.reason}`));
      });
    }
    if (summary.followUpQuestions.length) {
      console.log(chalk.yellow("   Follow-up:"));
      summary.followUpQuestions.forEach((question) => console.log(`     - ${question}`));
    }
  });

  if (trends.length) {
    console.log(chalk.bold.magenta("\nTrend Radar"));
    trends.forEach((trend) => {
      console.log(chalk.bold(`\n${trend.topic}`));
      console.log(chalk.green(trend.headline));
      trend.highlights.slice(0, 5).forEach((highlight) => console.log(` • ${highlight}`));
      if (trend.references.length) {
        console.log(chalk.gray(" References:"));
        trend.references.forEach((reference, index) => {
          console.log(`   ${index + 1}. ${reference.title}`);
          console.log(chalk.gray(`      ${reference.url}`));
        });
      }
    });
  }
}

async function openLinks(links: string[]): Promise<void> {
  for (const link of links) {
    await openSingleLink(link);
  }
}

async function openSingleLink(url: string): Promise<void> {
  const platform = process.platform;
  if (platform === "darwin") {
    await execAsync(`open "${url}"`);
  } else if (platform === "win32") {
    await execAsync(`start "" "${url}"`, { shell: "cmd.exe" });
  } else {
    await execAsync(`xdg-open "${url}"`);
  }
}

run();
