"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedditClient = void 0;
const rss_parser_1 = __importDefault(require("rss-parser"));
class RedditClient {
    constructor(options) {
        this.parser = new rss_parser_1.default({
            headers: { "X-Requested-With": "XMLHttpRequest" },
        });
        this.limit = options.limitPerFeed;
    }
    async fetchSections(sections) {
        return Promise.all(sections.map(async (section) => ({
            section,
            posts: await this.fetchSectionPosts(section),
        })));
    }
    async fetchSectionPosts(section) {
        const posts = [];
        for (const url of section.urls) {
            try {
                const data = await this.parser.parseURL(this.buildQuery(url));
                const subreddit = deriveSubreddit(data.feedUrl ?? url);
                posts.push(...this.transformItems(data.items ?? [], subreddit));
            }
            catch (error) {
                console.error(`Failed to load feed ${url}: ${error.message}`);
            }
        }
        return posts;
    }
    buildQuery(baseUrl) {
        const connector = baseUrl.includes("?") ? "&" : "?";
        return `${baseUrl}${connector}limit=${this.limit}`;
    }
    transformItems(items, subredditFallback) {
        return (items ?? []).map((item) => {
            const typed = item;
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
exports.RedditClient = RedditClient;
function deriveSubreddit(url) {
    try {
        const parsed = new URL(url);
        const match = parsed.pathname.match(/\/r\/([A-Za-z0-9_]+)/);
        if (match) {
            return match[1];
        }
    }
    catch {
        // ignore
    }
    return "unknown";
}
