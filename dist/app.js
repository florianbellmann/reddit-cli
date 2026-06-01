"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runWorkflow = runWorkflow;
exports.buildLinkGroups = buildLinkGroups;
async function runWorkflow(deps, options) {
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
    deps.stateStore?.setLastRunAt(new Date().toISOString());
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
        .filter((link) => Boolean(link));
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
function filterPostsByDate(sectionData, lastRunAt) {
    if (!lastRunAt) return sectionData;
    const cutoff = new Date(lastRunAt).getTime();
    return sectionData.map(({ section, posts }) => ({
        section,
        posts: posts.filter((post) => {
            if (!post.isoDate) return true;
            return new Date(post.isoDate).getTime() > cutoff;
        }),
    }));
}
async function fetchSectionSummaries(deps) {
    const rawSectionData = await deps.redditClient.fetchSections(deps.catalog.sections);
    deps.spinner?.succeed("Feeds fetched");
    const sectionData = filterPostsByDate(rawSectionData, deps.lastRunAt ?? null);
    const summaries = [];
    for (const section of sectionData) {
        deps.spinner?.start(`Summarizing: ${section.section.title}`);
        try {
            summaries.push(await deps.summarizer.summarizeSection(section));
            deps.spinner?.succeed();
        }
        catch (error) {
            deps.spinner?.warn(`Failed to summarize section ${section.section.title}: ${error.message}`);
            deps.logger?.error?.(`Failed to summarize section ${section.section.title}: ${error.message}`);
        }
    }
    return summaries;
}
async function fetchTrendSummaries(deps) {
    if (!deps.trendAdapter || !deps.catalog.trendTopics.length) {
        return [];
    }
    const summaries = [];
    for (const topic of deps.catalog.trendTopics) {
        try {
            const results = await deps.trendAdapter.search(topic, deps.trendMaxResults);
            if (!results.length) {
                continue;
            }
            const summary = await deps.summarizer.summarizeTrend(topic, results);
            summaries.push(summary);
        }
        catch (error) {
            deps.logger?.warn?.(`Trend summary failed for ${topic.topic}: ${error.message}`);
        }
    }
    return summaries;
}
function buildLinkGroups(sections, trends, history) {
    const groups = [];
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
            source: "reddit",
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
            source: "trend",
            section: trend.topic,
            seen: false,
        }));
        if (entries.length) {
            groups.push({ group: `Trend: ${trend.topic}`, entries });
        }
    });
    return groups;
}
function flattenLinkGroups(groups) {
    return groups.flatMap((group) => group.entries);
}
