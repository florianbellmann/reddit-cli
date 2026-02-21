---
icon: material/account-voice
---
# Product Scenarios

## Weekly Pulse (Happy Path)
Flo starts the terminal app once or twice per week. The CLI reads the latest seven-day window for every catalog section, calls the LLM to condense themes, and renders a curated briefing. The briefing lists each section once with a short paragraph on the main topics, notable shifts in tone, and two standout discussions that link back to Reddit. Flo skims the briefing, toggles the sections that deserve a closer look, and selects a handful of linked discussions. After confirming, all chosen threads open in browser tabs while the CLI records that these titles have been surfaced.

## Subreddit Spotlight Digest
Flo wants a pulse on a single section (e.g., "Engineering Productivity"). He filters the interactive list to that section only, expanding it to see the condensed talking points for the week—framework releases, editor wars, or tooling debates—without drowning in every post title. He cherry-picks just one or two threads that exemplify the discussion and opens them. The rest of the sections remain collapsed but still note their headline topics so Flo can decide whether to drill in later.

## Trend Radar Sweep
Flo adds “European Fintech Regulation” and “Industrial Automation Tooling” to the Trend Topics block. During a run, the app performs live web searches for those strings, feeds result snippets to the LLM, and returns a short debrief for each trend: latest regulatory proposals, notable acquisitions, or new tool releases. Flo does not need associated subreddits for these topics—the summaries reference external links only. He can mark a trend as “handled” to keep the Reddit-centric UI uncluttered for the rest of the session.

## Skim Mode With Deferred Reading
Flo runs the app while traveling with poor connectivity. He wants to capture which threads might be worth reading later without opening them immediately. The CLI lets him select interesting sections and export a JSON or Markdown recap with links instead of launching the browser. When he returns to a stable connection, he can import or re-run the session to open those saved links.

## Noise Control / List Fatigue
After weeks of use, some subreddits start to feel repetitive. Flo flags a section as “low priority,” so the weekly briefing still notes that it exists but collapses it by default and warns if no new high-signal posts appeared. Conversely, when a section suddenly explodes (e.g., unexpected drama), the CLI highlights it in the briefing so Flo can quickly decide to read more even if it’s normally low priority. This scenario ensures the UX remains manageable when the feed catalog becomes large.

## Failure And Recovery Flow
Sometimes Reddit endpoints or web search APIs time out. The CLI keeps processing the remaining sections, clearly labeling failures inside the briefing (e.g., “Trend Radar: Industrial Automation Tooling – fetch failed, retry available”). Flo can trigger a retry for the affected sections without restarting the entire run. This scenario guarantees resilience and transparent error handling, which are critical for a weekly workflow.

## Collaborative Session Notes
Flo wants to share insights with his team. After reviewing summaries, he exports the LLM-generated highlights plus selected links into a shareable Markdown report (no automatic link opening). The export keeps section names, key takeaways, and recommended follow-up questions so teammates can jump directly into the relevant Reddit discussions or trend search results. This scenario drives requirements for reusable summaries and cached responses.

## Minimal Input Mode
When Flo only cares about the trend topics and not Reddit data—for example, during a quick leadership update—he launches the CLI with a `--trends-only` flag. The run bypasses subreddit fetching, solely performs the web searches from the Trend Topics block, and presents a concise report. This keeps runtime short and ensures the configuration supports partial workflows.
