export interface FeedSection {
  title: string;
  urls: string[];
}

export interface TrendTopicMetadata {
  preferred_sources?: string;
  [key: string]: string | undefined;
}

export interface TrendTopic {
  topic: string;
  metadata?: TrendTopicMetadata;
}

export interface FeedCatalog {
  sections: FeedSection[];
  trendTopics: TrendTopic[];
}

export interface RedditPost {
  title: string;
  link: string;
  isoDate?: string;
  author?: string;
  contentSnippet?: string;
  subreddit: string;
}

export interface SectionPosts {
  section: FeedSection;
  posts: RedditPost[];
}

export interface TrendSearchResult {
  title: string;
  url: string;
  snippet?: string;
  published?: string;
  score?: number;
}

export interface SectionSummary {
  sectionTitle: string;
  headline: string;
  keyIdeas: string[];
  standoutPosts: StandoutPostSummary[];
  followUpQuestions: string[];
  raw?: string;
}

export interface StandoutPostSummary {
  title: string;
  link: string;
  subreddit: string;
  reason: string;
}

export interface TrendSummary {
  topic: string;
  headline: string;
  highlights: string[];
  references: TrendReference[];
  followUpQueries: string[];
  raw?: string;
}

export interface TrendReference {
  title: string;
  url: string;
  reason: string;
}

export interface AppConfig {
  feedsFile: string;
  historyFile: string;
  historyRetentionDays: number;
  reddit: {
    limitPerFeed: number;
    timeRange: string;
  };
  llm: {
    provider: "claude" | "codex-cli";
    claude?: {
      model: string;
      temperature?: number;
      maxTokens?: number;
    };
    codexCli?: {
      command: string;
      args?: string[];
      environment?: Record<string, string>;
    };
  };
  trends?: {
    provider: "tavily" | "disabled";
    maxResults?: number;
    searchDepth?: "basic" | "advanced";
  };
}
