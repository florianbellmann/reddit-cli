import fs from "fs";
import path from "path";
import { FeedCatalog, FeedSection, TrendTopic } from "./types";

type ParseMode = "subreddits" | "trends" | null;

export function parseCatalog(catalogPath: string): FeedCatalog {
  const absolutePath = path.isAbsolute(catalogPath)
    ? catalogPath
    : path.join(process.cwd(), catalogPath);

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Catalog file not found: ${absolutePath}`);
  }

  const raw = fs.readFileSync(absolutePath, "utf8");
  const lines = stripFrontmatter(raw).split(/\r?\n/);

  const sections: FeedSection[] = [];
  const trendTopics: TrendTopic[] = [];

  let mode: ParseMode = null;
  let currentSection: FeedSection | null = null;

  lines.forEach((lineWithWhitespace) => {
    const line = lineWithWhitespace.trim();
    if (!line) {
      return;
    }

    if (/^#{1,6}\s+/.test(line)) {
      const level = line.match(/^#+/)?.[0].length ?? 0;
      const title = line.replace(/^#+\s*/, "").trim();

      if (level === 2) {
        if (title.toLowerCase() === "subreddits") {
          mode = "subreddits";
          currentSection = null;
          return;
        }
        if (title.toLowerCase() === "trend topics") {
          mode = "trends";
          currentSection = null;
          return;
        }
        mode = null;
        currentSection = null;
        return;
      }

      if (level === 3 && mode === "subreddits") {
        currentSection = { title, urls: [] };
        sections.push(currentSection);
        return;
      }

      return;
    }

    if (line.startsWith("- ")) {
      if (mode === "subreddits") {
        if (!currentSection) {
          throw new Error(`Subreddit entry found outside a section: ${line}`);
        }
        const normalized = normalizeRedditUrl(line.replace(/^-+\s*/, ""));
        if (!currentSection.urls.includes(normalized)) {
          currentSection.urls.push(normalized);
        }
        return;
      }

      if (mode === "trends") {
        trendTopics.push(parseTrendTopic(line.replace(/^-+\s*/, "")));
        return;
      }
    }
  });

  if (!sections.length) {
    throw new Error("No sections found in catalog. Ensure you defined '## Subreddits'.");
  }

  return { sections, trendTopics };
}

function normalizeRedditUrl(raw: string): string {
  if (!raw) {
    throw new Error("Empty subreddit URL in feeds catalog");
  }

  const trimmed = raw.trim();
  const url = trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    throw new Error(`Invalid subreddit URL: ${raw}`);
  }

  if (!/reddit\.com$/.test(parsed.hostname)) {
    throw new Error(`Unsupported host for subreddit URL: ${parsed.hostname}`);
  }

  const sanitizedPath = parsed.pathname.replace(/\/+$/, "");
  const subredditMatch = sanitizedPath.match(/^\/r\/([A-Za-z0-9_]+)/);
  if (!subredditMatch) {
    throw new Error(`Subreddit path must look like /r/<name>. Received: ${parsed.pathname}`);
  }
  const subreddit = subredditMatch[1];
  return `https://www.reddit.com/r/${subreddit}/top/.rss`;
}

function parseTrendTopic(rawLine: string): TrendTopic {
  const [topicPart, ...metadataParts] = rawLine
    .split("|")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (!topicPart) {
    throw new Error(`Trend topic line malformed: ${rawLine}`);
  }

  const metadata = metadataParts.reduce<Record<string, string>>((acc, part) => {
    const [key, value] = part.split(":").map((fragment) => fragment.trim());
    if (key && value) {
      acc[key] = value;
    }
    return acc;
  }, {});

  return {
    topic: topicPart,
    metadata: Object.keys(metadata).length ? metadata : undefined,
  };
}

function stripFrontmatter(content: string): string {
  if (!content.startsWith("---")) {
    return content;
  }

  const closingIndex = content.indexOf("\n---", 3);
  if (closingIndex === -1) {
    return content;
  }

  return content.slice(closingIndex + 4);
}
