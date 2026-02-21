import {
  RedditPost,
  SectionPosts,
  SectionSummary,
  StandoutPostSummary,
  TrendSearchResult,
  TrendSummary,
  TrendTopic,
} from "./types";
import { LLMAdapter } from "./llm/base";

export class Summarizer {
  constructor(private readonly adapter: LLMAdapter) {}

  async summarizeSection(sectionPosts: SectionPosts): Promise<SectionSummary> {
    const prompt = buildSectionPrompt(sectionPosts);
    const completion = await this.adapter.complete(prompt);
    const parsed = parseJson<SectionSummaryJson>(completion);
    if (parsed) {
      return mapSectionSummary(parsed, sectionPosts.section.title);
    }
    return fallbackSectionSummary(sectionPosts);
  }

  async summarizeTrend(topic: TrendTopic, results: TrendSearchResult[]): Promise<TrendSummary> {
    if (!results.length) {
      return {
        topic: topic.topic,
        headline: "No web search results available",
        highlights: [],
        references: [],
        followUpQueries: [],
      };
    }

    const prompt = buildTrendPrompt(topic, results);
    const completion = await this.adapter.complete(prompt);
    const parsed = parseJson<TrendSummaryJson>(completion);
    if (parsed) {
      return mapTrendSummary(parsed, topic.topic);
    }
    return fallbackTrendSummary(topic, results);
  }
}

interface SectionSummaryJson {
  sectionTitle: string;
  headline: string;
  keyIdeas: string[];
  standoutPosts: Array<{
    title: string;
    link: string;
    subreddit: string;
    reason: string;
  }>;
  followUpQuestions: string[];
}

interface TrendSummaryJson {
  topic: string;
  headline: string;
  highlights: string[];
  references: Array<{
    title: string;
    url: string;
    reason: string;
  }>;
  followUpQueries: string[];
}

function buildSectionPrompt(sectionPosts: SectionPosts): string {
  const payload = {
    title: sectionPosts.section.title,
    posts: sectionPosts.posts.map(simplifyPost),
  };

  return `You are an analyst who summarizes Reddit activity. Given the JSON data below, return ONLY valid JSON in this shape: {
    "sectionTitle": string,
    "headline": string,
    "keyIdeas": string[],
    "standoutPosts": [{"title": string, "link": string, "subreddit": string, "reason": string}],
    "followUpQuestions": string[]
  }
Make keyIdeas concrete and reference recurring debates. Highlight at most three standout posts. JSON data:\n${JSON.stringify(payload, null, 2)}`;
}

function simplifyPost(post: RedditPost) {
  return {
    title: post.title,
    link: post.link,
    isoDate: post.isoDate,
    author: post.author,
    snippet: post.contentSnippet,
    subreddit: post.subreddit,
  };
}

function mapSectionSummary(json: SectionSummaryJson, fallbackTitle: string): SectionSummary {
  return {
    sectionTitle: json.sectionTitle || fallbackTitle,
    headline: json.headline ?? "Weekly overview",
    keyIdeas: json.keyIdeas ?? [],
    standoutPosts: (json.standoutPosts ?? []).map((post) => ({
      title: post.title,
      link: post.link,
      subreddit: post.subreddit,
      reason: post.reason,
    })),
    followUpQuestions: json.followUpQuestions ?? [],
    raw: JSON.stringify(json),
  };
}

function fallbackSectionSummary(sectionPosts: SectionPosts): SectionSummary {
  const fallbackPosts = sectionPosts.posts.slice(0, 3).map((post) => ({
    title: post.title,
    link: post.link,
    subreddit: post.subreddit,
    reason: post.contentSnippet ?? "Trending discussion",
  }));

  return {
    sectionTitle: sectionPosts.section.title,
    headline: "Top Reddit topics",
    keyIdeas: sectionPosts.posts.slice(0, 3).map((post) => post.title),
    standoutPosts: fallbackPosts,
    followUpQuestions: [],
  };
}

function buildTrendPrompt(topic: TrendTopic, results: TrendSearchResult[]): string {
  const payload = {
    topic: topic.topic,
    metadata: topic.metadata,
    results,
  };

  return `You analyze weekly web trends. Using the JSON data below, respond with ONLY JSON shaped as {
    "topic": string,
    "headline": string,
    "highlights": string[],
    "references": [{"title": string, "url": string, "reason": string}],
    "followUpQueries": string[]
  }
Focus on actionable updates for the last week. JSON data:\n${JSON.stringify(payload, null, 2)}`;
}

function mapTrendSummary(json: TrendSummaryJson, fallbackTopic: string): TrendSummary {
  return {
    topic: json.topic || fallbackTopic,
    headline: json.headline ?? "Trend overview",
    highlights: json.highlights ?? [],
    references: (json.references ?? []).map((ref) => ({
      title: ref.title,
      url: ref.url,
      reason: ref.reason,
    })),
    followUpQueries: json.followUpQueries ?? [],
    raw: JSON.stringify(json),
  };
}

function fallbackTrendSummary(topic: TrendTopic, results: TrendSearchResult[]): TrendSummary {
  return {
    topic: topic.topic,
    headline: "Trend highlights",
    highlights: results.slice(0, 3).map((result) => result.snippet ?? result.title),
    references: results.slice(0, 3).map((result) => ({
      title: result.title,
      url: result.url,
      reason: result.snippet ?? "Notable mention",
    })),
    followUpQueries: [],
  };
}

function parseJson<T>(raw: string): T | null {
  const trimmed = raw.trim();
  const candidate = extractJson(trimmed);
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

function extractJson(text: string): string {
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1);
  }
  return text;
}
