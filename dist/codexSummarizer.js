"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CodexSummarizer = void 0;
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
class CodexSummarizer {
    constructor(options) {
        this.codexCommand = options.codexCommand ?? "codex";
        this.model = options.model ?? "o4-mini";
        this.tmpDir = options.tmpDir ?? (0, os_1.tmpdir)();
    }
    async summarizeSection(sectionPosts) {
        const tmpFilePath = (0, path_1.join)(this.tmpDir, `reddit-section-${Date.now()}.txt`);
        const contentLines = [
            `Section: ${sectionPosts.section.title}`,
            "Posts:",
            ...sectionPosts.posts.map((post, index) => `${index + 1}. ${post.title} — ${post.link}`),
        ];
        const content = contentLines.join("\n");
        try {
            (0, fs_1.writeFileSync)(tmpFilePath, content, "utf8");
        }
        catch (error) {
            console.error(`Failed to write temp file for codex summarizer: ${error.message}`);
            return fallbackSectionSummary(sectionPosts);
        }
        const prompt = [
            `Browse each linked Reddit post in the file at ${tmpFilePath}.`,
            `Produce one paragraph summarizing the main themes in the section "${sectionPosts.section.title}".`,
            "Surface exactly 2 standout posts with: title, link, and one-sentence reason.",
            "Keep total length to 3-5 sentences.",
            "Return ONLY valid JSON matching this schema exactly:",
            JSON.stringify({
                sectionTitle: "string",
                headline: "string",
                keyIdeas: ["string"],
                standoutPosts: [{ title: "string", link: "string", subreddit: "string", reason: "string" }],
                followUpQuestions: ["string"],
            }, null, 2),
        ].join("\n");
        let stdout = "";
        try {
            stdout = await spawnCodex(this.codexCommand, this.model, prompt);
        }
        catch (error) {
            console.error(`Codex summarizer failed for section "${sectionPosts.section.title}": ${error.message}`);
            deleteTempFile(tmpFilePath);
            return fallbackSectionSummary(sectionPosts);
        }
        deleteTempFile(tmpFilePath);
        const parsed = parseJson(stdout);
        if (parsed) {
            return mapSectionSummary(parsed, sectionPosts.section.title);
        }
        return fallbackSectionSummary(sectionPosts);
    }
}
exports.CodexSummarizer = CodexSummarizer;
function spawnCodex(codexCommand, model, prompt) {
    return new Promise((resolve, reject) => {
        const child = (0, child_process_1.spawn)(codexCommand, [
            "--model", model,
            "--sandbox", "workspace-write",
            "--ask-for-approval", "never",
            "exec",
            prompt,
        ], { stdio: ["ignore", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (chunk) => {
            stdout += chunk.toString();
        });
        child.stderr.on("data", (chunk) => {
            stderr += chunk.toString();
        });
        child.on("error", (error) => reject(error));
        child.on("close", (code) => {
            if (code !== 0) {
                reject(new Error(`Codex exited with code ${code}: ${stderr}`));
            }
            else {
                resolve(stdout.trim());
            }
        });
    });
}
function deleteTempFile(filePath) {
    try {
        (0, fs_1.unlinkSync)(filePath);
    }
    catch {
        // best-effort, non-throwing
    }
}
function parseJson(raw) {
    const trimmed = raw.trim();
    const candidate = extractJson(trimmed);
    try {
        return JSON.parse(candidate);
    }
    catch {
        return null;
    }
}
function extractJson(text) {
    const firstBrace = text.indexOf("{");
    const lastBrace = text.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        return text.slice(firstBrace, lastBrace + 1);
    }
    return text;
}
function mapSectionSummary(json, fallbackTitle) {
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
function fallbackSectionSummary(sectionPosts) {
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
