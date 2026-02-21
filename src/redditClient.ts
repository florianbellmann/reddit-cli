import RSSParser from "rss-parser";
import { FeedSection, RedditPost, SectionPosts } from "./types";

interface RedditClientOptions {
  limitPerFeed: number;
  timeRange: string;
}

export class RedditClient {
  private parser: RSSParser;
  private readonly limit: number;
  private readonly timeRange: string;

  constructor(options: RedditClientOptions) {
    this.parser = new RSSParser({
      headers: { "X-Requested-With": "XMLHttpRequest" } as any,
    });
    this.limit = options.limitPerFeed;
    this.timeRange = options.timeRange;
  }

  async fetchSections(sections: FeedSection[]): Promise<SectionPosts[]> {
    return Promise.all(
      sections.map(async (section) => ({
        section,
        posts: await this.fetchSectionPosts(section),
      }))
    );
  }

  private async fetchSectionPosts(section: FeedSection): Promise<RedditPost[]> {
    const posts: RedditPost[] = [];
    for (const url of section.urls) {
      try {
        const data = await this.parser.parseURL(this.buildQuery(url));
        const subreddit = deriveSubreddit(data.feedUrl ?? url);
        posts.push(...this.transformItems(data.items ?? [], subreddit));
      } catch (error) {
        console.error(`Failed to load feed ${url}: ${(error as Error).message}`);
      }
    }
    return posts;
  }

  private buildQuery(baseUrl: string): string {
    const connector = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${connector}limit=${this.limit}&t=${this.timeRange}`;
  }

  private transformItems(items: RSSParser.Item[], subredditFallback: string): RedditPost[] {
    return (items ?? []).map((item) => {
      const typed = item as RSSParser.Item & { author?: string };
      return {
        title: item.title ?? "Untitled",
        link: item.link ?? "",
        isoDate: item.isoDate,
        author: typed.author,
        contentSnippet: item.contentSnippet,
        subreddit: deriveSubreddit(item.link ?? subredditFallback) ?? subredditFallback,
      };
    });
  }
}

function deriveSubreddit(url: string): string {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/r\/([A-Za-z0-9_]+)/);
    if (match) {
      return match[1];
    }
  } catch {
    // ignore
  }
  return "unknown";
}
