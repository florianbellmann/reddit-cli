import fs from "fs";
import path from "path";

interface HistoryEntry {
  title: string;
  timestamp: number;
}

export class HistoryStore {
  private entries: HistoryEntry[] = [];
  private readonly filePath: string;
  private readonly retentionMs: number;

  constructor(historyFile: string, retentionDays: number) {
    this.filePath = path.isAbsolute(historyFile)
      ? historyFile
      : path.join(process.cwd(), historyFile);
    this.retentionMs = retentionDays * 24 * 60 * 60 * 1000;
    this.entries = this.readFromDisk();
  }

  public has(title: string): boolean {
    return this.entries.some((entry) => entry.title === title);
  }

  public remember(titles: string[]): void {
    const timestamp = Date.now();
    const newEntries = titles.map((title) => ({ title, timestamp }));
    this.entries = this.entries.concat(newEntries);
    this.trim();
    this.persist();
  }

  private readFromDisk(): HistoryEntry[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.filter((item): item is HistoryEntry => typeof item?.title === "string").map((item) => ({
        title: item.title,
        timestamp: typeof item.timestamp === "number" ? item.timestamp : Date.now(),
      }));
    } catch (error) {
      console.warn(`Failed to read history file (${this.filePath}): ${(error as Error).message}`);
      return [];
    }
  }

  private trim(): void {
    const cutoff = Date.now() - this.retentionMs;
    this.entries = this.entries.filter((entry) => entry.timestamp >= cutoff);
    const seen = new Set<string>();
    this.entries = this.entries.filter((entry) => {
      if (seen.has(entry.title)) {
        return false;
      }
      seen.add(entry.title);
      return true;
    });
  }

  private persist(): void {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.entries, null, 2));
    } catch (error) {
      console.error(`Unable to write history file: ${(error as Error).message}`);
    }
  }
}
