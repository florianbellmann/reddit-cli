import { FeedCatalog, SectionSummary, TrendSummary } from "./types";
import { SectionPosts, TrendTopic, TrendSearchResult } from "./types";
import { TrendSearchAdapter } from "./trendSearch";

export interface HistoryAdapter {
  has(title: string): boolean;
  remember(titles: string[]): void;
}

export interface PromptAdapter {
  selectLinks(groups: LinkGroup[]): Promise<string[]>;
  confirmOpen(count: number): Promise<boolean>;
}

export interface LinkGroup {
  group: string;
  entries: SelectableLink[];
}

export interface SelectableLink {
  id: string;
  label: string;
  description?: string;
  link: string;
  source: "reddit" | "trend";
  section: string;
  seen: boolean;
}

export interface WorkflowDeps {
  catalog: FeedCatalog;
  redditClient: { fetchSections: (sections: FeedCatalog["sections"]) => Promise<SectionPosts[]> };
  summarizer: {
    summarizeSection: (section: SectionPosts) => Promise<SectionSummary>;
    summarizeTrend: (topic: TrendTopic, results: TrendSearchResult[]) => Promise<TrendSummary>;
  };
  history: HistoryAdapter;
  prompt: PromptAdapter;
  renderer: (sections: SectionSummary[], trends: TrendSummary[]) => void;
  opener: (links: SelectableLink[]) => Promise<void>;
  trendAdapter?: TrendSearchAdapter | null;
  trendMaxResults?: number;
  logger?: {
    info?: (message: string) => void;
    warn?: (message: string) => void;
    error?: (message: string) => void;
  };
}

export interface WorkflowOptions {
  sectionsEnabled?: boolean;
  trendsEnabled?: boolean;
}

export interface WorkflowResult {
  sections: SectionSummary[];
  trends: TrendSummary[];
  linkGroups: LinkGroup[];
  selectedLinks: SelectableLink[];
  openedLinks: boolean;
}

export async function runWorkflow(
  deps: WorkflowDeps,
  options?: WorkflowOptions
): Promise<WorkflowResult> {
  const sectionsEnabled = options?.sectionsEnabled ?? true;
  const trendsEnabled = options?.trendsEnabled ?? true;

  const sectionSummaries = sectionsEnabled
    ? await fetchSectionSummaries(deps)
    : [];

  const trendSummaries = trendsEnabled
    ? await fetchTrendSummaries(deps)
    : [];

  if (!sectionSummaries.length && !trendSummaries.length) {
    deps.logger?.warn?.("Nothing to summarize");
    return {
      sections: [],
      trends: [],
      linkGroups: [],
      selectedLinks: [],
      openedLinks: false,
    };
  }

  deps.renderer(sectionSummaries, trendSummaries);

  const linkGroups = buildLinkGroups(sectionSummaries, trendSummaries, deps.history);
  const selectableLinks = flattenLinkGroups(linkGroups);

  if (!selectableLinks.length) {
    return {
      sections: sectionSummaries,
      trends: trendSummaries,
      linkGroups,
      selectedLinks: [],
      openedLinks: false,
    };
  }

  const selectedIds = await deps.prompt.selectLinks(linkGroups);
  const selectedLinks = selectedIds
    .map((id) => selectableLinks.find((link) => link.id === id))
    .filter((link): link is SelectableLink => Boolean(link));

  if (!selectedLinks.length) {
    return {
      sections: sectionSummaries,
      trends: trendSummaries,
      linkGroups,
      selectedLinks: [],
      openedLinks: false,
    };
  }

  const confirm = await deps.prompt.confirmOpen(selectedLinks.length);
  if (!confirm) {
    deps.logger?.info?.("User skipped opening links");
    return {
      sections: sectionSummaries,
      trends: trendSummaries,
      linkGroups,
      selectedLinks,
      openedLinks: false,
    };
  }

  await deps.opener(selectedLinks);
  const redditTitles = selectedLinks
    .filter((link) => link.source === "reddit")
    .map((link) => link.label);
  if (redditTitles.length) {
    deps.history.remember(redditTitles);
  }

  return {
    sections: sectionSummaries,
    trends: trendSummaries,
    linkGroups,
    selectedLinks,
    openedLinks: true,
  };
}

async function fetchSectionSummaries(deps: WorkflowDeps): Promise<SectionSummary[]> {
  const sectionData = await deps.redditClient.fetchSections(deps.catalog.sections);
  const summaries: SectionSummary[] = [];
  for (const section of sectionData) {
    try {
      summaries.push(await deps.summarizer.summarizeSection(section));
    } catch (error) {
      deps.logger?.error?.(`Failed to summarize section ${section.section.title}: ${(error as Error).message}`);
    }
  }
  return summaries;
}

async function fetchTrendSummaries(deps: WorkflowDeps): Promise<TrendSummary[]> {
  if (!deps.trendAdapter || !deps.catalog.trendTopics.length) {
    return [];
  }

  const summaries: TrendSummary[] = [];
  for (const topic of deps.catalog.trendTopics) {
    try {
      const results = await deps.trendAdapter.search(topic, deps.trendMaxResults);
      if (!results.length) {
        continue;
      }
      const summary = await deps.summarizer.summarizeTrend(topic, results);
      summaries.push(summary);
    } catch (error) {
      deps.logger?.warn?.(`Trend summary failed for ${topic.topic}: ${(error as Error).message}`);
    }
  }
  return summaries;
}

export function buildLinkGroups(
  sections: SectionSummary[],
  trends: TrendSummary[],
  history: HistoryAdapter
): LinkGroup[] {
  const groups: LinkGroup[] = [];

  sections.forEach((section) => {
    if (!section.standoutPosts.length) {
      return;
    }
    const entries = section.standoutPosts
      .filter((post) => Boolean(post.link))
      .map((post, index) => ({
        id: `reddit:${section.sectionTitle}:${index}`,
        label: post.title,
        description: post.reason,
        link: post.link,
        source: "reddit" as const,
        section: section.sectionTitle,
        seen: history.has(post.title),
      }));
    if (entries.length) {
      groups.push({ group: section.sectionTitle, entries });
    }
  });

  trends.forEach((trend) => {
    if (!trend.references.length) {
      return;
    }
    const entries = trend.references
      .filter((reference) => Boolean(reference.url))
      .map((reference, index) => ({
        id: `trend:${trend.topic}:${index}`,
        label: reference.title,
        description: reference.reason,
        link: reference.url,
        source: "trend" as const,
        section: trend.topic,
        seen: false,
      }));
    if (entries.length) {
      groups.push({ group: `Trend: ${trend.topic}`, entries });
    }
  });

  return groups;
}

function flattenLinkGroups(groups: LinkGroup[]): SelectableLink[] {
  return groups.flatMap((group) => group.entries);
}
