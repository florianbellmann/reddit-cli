import { TrendSearchResult, TrendTopic, AppConfig } from "./types";

export interface TrendSearchAdapter {
  search(topic: TrendTopic, maxResults?: number): Promise<TrendSearchResult[]>;
  readonly name: string;
}

export function createTrendSearchAdapter(config: AppConfig): TrendSearchAdapter | null {
  if (!config.trends || config.trends.provider === "disabled") {
    return null;
  }

  switch (config.trends.provider) {
    case "tavily":
    default:
      return new TavilySearchAdapter({
        maxResults: config.trends.maxResults ?? 3,
        searchDepth: config.trends.searchDepth ?? "advanced",
      });
  }
}

interface TavilyOptions {
  maxResults: number;
  searchDepth: "basic" | "advanced";
}

class TavilySearchAdapter implements TrendSearchAdapter {
  public readonly name = "tavily";
  private readonly endpoint = "https://api.tavily.com/search";
  private readonly maxResults: number;
  private readonly searchDepth: "basic" | "advanced";

  constructor(options: TavilyOptions) {
    this.maxResults = options.maxResults;
    this.searchDepth = options.searchDepth;
  }

  async search(topic: TrendTopic, maxResults?: number): Promise<TrendSearchResult[]> {
    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) {
      console.warn("TAVILY_API_KEY not set; skipping trend searches");
      return [];
    }

    const body = {
      api_key: apiKey,
      query: topic.topic,
      max_results: maxResults ?? this.maxResults,
      search_depth: this.searchDepth,
    };

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`Tavily search failed with status ${response.status}`);
    }

    const payload = (await response.json()) as TavilyResponse;
    return (payload.results ?? []).map((result) => ({
      title: result.title,
      url: result.url,
      snippet: result.content,
      published: result.published_date,
      score: result.score,
    }));
  }
}

interface TavilyResponse {
  results?: Array<{
    title: string;
    url: string;
    content?: string;
    published_date?: string;
    score?: number;
  }>;
}
