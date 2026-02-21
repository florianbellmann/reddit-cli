import { describe, it, expect, mock } from "bun:test";

import { runWorkflow, SelectableLink, PromptAdapter, HistoryAdapter } from "../src/app";
import { FeedCatalog, SectionPosts, SectionSummary, TrendSummary, TrendTopic, TrendSearchResult } from "../src/types";

const catalog: FeedCatalog = {
  sections: [
    {
      title: "Engineering Productivity",
      urls: ["https://www.reddit.com/r/programming/top/.rss"],
    },
  ],
  trendTopics: [{ topic: "AI Strategy" }],
};

const sectionPosts: SectionPosts[] = [
  {
    section: catalog.sections[0],
    posts: [
      {
        title: "Async workflows dominate",
        link: "https://reddit.com/r/programming/comments/1",
        subreddit: "programming",
      },
    ],
  },
];

const sectionSummary: SectionSummary = {
  sectionTitle: catalog.sections[0].title,
  headline: "New libraries to streamline pipelines",
  keyIdeas: ["Rust adoption surge"],
  standoutPosts: [
    {
      title: "Async workflows dominate",
      link: "https://reddit.com/r/programming/comments/1",
      subreddit: "programming",
      reason: "Most upvoted engineering tip of the week",
    },
  ],
  followUpQuestions: ["Which teams already migrated?"],
};

const trendResults: TrendSearchResult[] = [
  {
    title: "Regulatory update",
    url: "https://news.example.com/fintech",
    snippet: "EU discussing AI guardrails",
  },
];

const trendSummary: TrendSummary = {
  topic: "AI Strategy",
  headline: "Regulators tighten expectations",
  highlights: ["EU agency seeks transparency"],
  references: [
    {
      title: "Regulatory update",
      url: "https://news.example.com/fintech",
      reason: "Primary source",
    },
  ],
  followUpQueries: ["AI compliance checklist"],
};

describe("runWorkflow scenarios", () => {
  it("handles weekly pulse happy path", async () => {
    const fetchSections = mock(async () => sectionPosts);
    const redditClient = { fetchSections };
    const summarizer = {
      summarizeSection: mock(async () => sectionSummary),
      summarizeTrend: mock(async () => trendSummary),
    };
    const history: HistoryAdapter = {
      has: mock(() => false),
      remember: mock(() => {}),
    };
    const renderer = mock(() => {});
    const opener = mock(async (_links: SelectableLink[]) => {});
    const prompt: PromptAdapter = {
      selectLinks: mock(async (groups) => {
        expect(groups).toHaveLength(2);
        return [groups[0].entries[0].id, groups[1].entries[0].id];
      }),
      confirmOpen: mock(async () => true),
    };
    const trendAdapter = {
      name: "stub",
      search: mock(async () => trendResults),
    };

    const logger = createLoggerStub();

    const result = await runWorkflow(
      {
        catalog,
        redditClient,
        summarizer,
        history,
        prompt,
        renderer,
        opener,
        trendAdapter,
        trendMaxResults: 3,
        logger,
      },
      { sectionsEnabled: true, trendsEnabled: true }
    );

    expect(fetchSections).toHaveBeenCalledTimes(1);
    expect(trendAdapter.search).toHaveBeenCalledWith(catalog.trendTopics[0], 3);
    expect(renderer).toHaveBeenCalledWith([sectionSummary], [trendSummary]);
    expect(prompt.selectLinks).toHaveBeenCalled();
    expect(prompt.confirmOpen).toHaveBeenCalledWith(2);
    expect(opener).toHaveBeenCalledTimes(1);
    expect(result.selectedLinks).toHaveLength(2);
    expect(result.openedLinks).toBe(true);
    expect(history.remember).toHaveBeenCalledWith(["Async workflows dominate"]);
  });

  it("supports trend-only mode without touching reddit", async () => {
    const fetchSections = mock(async () => sectionPosts);
    const redditClient = { fetchSections };
    const summarizer = {
      summarizeSection: mock(async () => sectionSummary),
      summarizeTrend: mock(async () => trendSummary),
    };
    const history: HistoryAdapter = {
      has: mock(() => false),
      remember: mock(() => {}),
    };
    const renderer = mock(() => {});
    const opener = mock(async () => {});
    const prompt: PromptAdapter = {
      selectLinks: mock(async (groups) => [groups[0].entries[0].id]),
      confirmOpen: mock(async () => true),
    };
    const trendAdapter = {
      name: "stub",
      search: mock(async () => trendResults),
    };

    const result = await runWorkflow(
      {
        catalog,
        redditClient,
        summarizer,
        history,
        prompt,
        renderer,
        opener,
        trendAdapter,
        trendMaxResults: 2,
        logger: createLoggerStub(),
      },
      { sectionsEnabled: false, trendsEnabled: true }
    );

    expect(fetchSections).not.toHaveBeenCalled();
    expect(result.sections).toHaveLength(0);
    expect(result.trends).toHaveLength(1);
    expect(opener).toHaveBeenCalledTimes(1);
    expect(history.remember).not.toHaveBeenCalled();
  });

  it("supports skim mode where user defers opening links", async () => {
    const fetchSections = mock(async () => sectionPosts);
    const redditClient = { fetchSections };
    const summarizer = {
      summarizeSection: mock(async () => sectionSummary),
      summarizeTrend: mock(async () => trendSummary),
    };
    const history: HistoryAdapter = {
      has: mock(() => false),
      remember: mock(() => {}),
    };
    const renderer = mock(() => {});
    const opener = mock(async () => {});
    const prompt: PromptAdapter = {
      selectLinks: mock(async (groups) => [groups[0].entries[0].id]),
      confirmOpen: mock(async () => false),
    };
    const trendAdapter = {
      name: "stub",
      search: mock(async () => trendResults),
    };

    const result = await runWorkflow(
      {
        catalog,
        redditClient,
        summarizer,
        history,
        prompt,
        renderer,
        opener,
        trendAdapter,
        logger: createLoggerStub(),
      },
      { sectionsEnabled: true, trendsEnabled: false }
    );

    expect(result.selectedLinks).toHaveLength(1);
    expect(result.openedLinks).toBe(false);
    expect(opener).not.toHaveBeenCalled();
    expect(history.remember).not.toHaveBeenCalled();
  });
});

function createLoggerStub() {
  return {
    info: mock(() => {}),
    warn: mock(() => {}),
    error: mock(() => {}),
  };
}
