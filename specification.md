---
icon: material/file-document
---
# LLM Reddit Research Specification

## 1. Vision And Scope
- Provide a weekly, model-agnostic assistant that inspects curated Reddit sources plus ad-hoc web trends and produces actionable digests.
- Let the user interactively choose which thematic areas to open in the browser after reviewing summaries instead of scrolling through every subreddit repeatedly.
- Preserve the spirit of `feeds.json` (user-controlled sources) while upgrading to a richer Markdown configuration suitable for LLM prompting and future automation.

## 2. Inputs And Configuration
### 2.1 Markdown Feed Catalog (`feeds.md`)
- Single source of truth for Reddit sources and search topics.
- Structure: top-level sections per thematic collection, nested lists for subreddits, and optional metadata blocks for tags or notes that the LLM can use when writing summaries.

```markdown
# Feeds Catalog

## Subreddits
- ### Engineering Productivity
  - https://www.reddit.com/r/programming/
  - https://www.reddit.com/r/javascript/
- ### Personal Finance
  - https://www.reddit.com/r/personalfinance/
  - https://www.reddit.com/r/financialindependence/

## Trend Topics
- AI Strategy | preferred_sources: google,bing
- Industrial Automation Tooling
```

- The CLI will parse the Markdown to extract subreddit URLs (ignore trailing slashes, deduplicate) and topic strings for web search.
- Markdown keeps the catalog readable, versionable, and easy to extend without duplicating the full list in prompts.

### 2.2 Derived Data
- `oldFeeds.json` (or successor) still tracks already-opened post titles to avoid repeats across sessions.
- Weekly cache of LLM summaries stored in JSON for traceability and to re-display without immediate re-generation when nothing changed.

## 3. Weekly Workflow
1. **Ingestion**: Pull top posts from each subreddit for `t=week&limit=8`, normalize title, score, link, author, flair, and timestamp.
2. **Clustering**: Group posts by catalog section/tag so the LLM can describe cross-subreddit patterns (e.g., “Engineering Productivity”).
3. **LLM Preparation**: Build prompts per cluster that include bullet summaries of post metadata plus any catalog notes; remain model-agnostic by keeping prompts free of provider-specific tokens.
4. **Summarization**: Ask model to return JSON (section title, 3 key insights, standout posts with permalinks, sentiment/trend level, follow-up questions for the user).
5. **Trend Searches**: For each `Trend Topic`, run configurable web searches (SerpAPI, Tavily, etc.), gather top 3 results with snippet + URL, and pass into a second LLM call for synthesis.
6. **Interaction Layer**: Present aggregated sections in the terminal; allow the user to:
   - Toggle sections to expand detail (LLM summary + reference links).
   - Select interesting sections/topics via checkboxes.
   - Confirm to open all referenced Reddit discussion links plus relevant web results.
7. **Persistence**: Store which posts/links were opened and cache the raw LLM responses for auditing.

## 4. Functional Requirements
- **Model Agnostic Invocation**: Provide an adapter interface so providers (OpenAI, Anthropic, local) can be swapped through config. Require explicit model + temperature per run.
- **Reference Surfacing**: Each summary must list at least two concrete Reddit permalinks and, when available, cross-link threads discussing the same theme.
- **Time Window Guardrails**: Hardcode or configure “last 7 days” filtering to keep summaries fresh.
- **Interactive Selection**: Multi-select UI that shows categories only once; after final confirmation automatically `open` URLs on macOS and print them for other environments.
- **Topic Search Automation**: For each `Trend Topic`, fetch current articles/blogs/news, summarize weekly shifts, and return 2–3 suggested follow-up search phrases.
- **Extensibility Hooks**: Provide a declarative YAML/JSON snippet in Markdown code blocks to attach metadata (importance, mute flags) without changing parser code.

## 5. Non-Functional Requirements
- **Configurability**: All time ranges, limits, engines, and providers come from a single `config.(json|yaml)` consumed alongside `feeds.md`.
- **Observability**: Emit structured logs for fetch latency, LLM cost estimates, and errors; fail fast with descriptive messages.
- **Resilience**: Continue processing even if individual subreddits or search APIs fail; surface a warning in the UI instead of silently skipping.
- **Privacy**: Never send the entire feed catalog to an external model at once—batch per section to limit prompt size and avoid leaking unrelated interests.

## 6. Milestones
1. Parse `feeds.md`, replace JSON feed loading, and keep parity with current CLI flow.
2. Introduce section-based display while still opening links directly (no LLM yet) to validate UX.
3. Add provider-agnostic LLM abstraction plus Reddit summarization prompts.
4. Layer in trend-topic web search pipeline and merged terminal experience.
5. Polish: caching, configuration surface, metrics/logging, documentation.

## 7. Open Questions / Next Actions
- Pick Markdown parsing library (remark, markdown-it, custom) balancing simplicity and metadata needs.
- Decide on preferred web search API and quota limits.
- Clarify whether summaries should include sentiment scoring or actionable tasks.
- Determine caching strategy (local JSON vs SQLite) before implementing milestone 3.

This specification will guide subsequent branches/commits; updates should remain in this file so the implementation stays aligned with the desired LLM-first workflow.
