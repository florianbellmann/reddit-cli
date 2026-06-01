"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StateStore = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
class StateStore {
    constructor(stateFile) {
        this.filePath = path_1.default.isAbsolute(stateFile)
            ? stateFile
            : path_1.default.join(process.cwd(), stateFile);
    }
    getLastRunAt() {
        if (!fs_1.default.existsSync(this.filePath)) {
            return null;
        }
        try {
            const parsed = JSON.parse(fs_1.default.readFileSync(this.filePath, "utf8"));
            if (parsed && typeof parsed.lastRunAt === "string") {
                return parsed.lastRunAt;
            }
            return null;
        }
        catch (error) {
            console.warn(`Failed to read state file (${this.filePath}): ${error.message}`);
            return null;
        }
    }
    setLastRunAt(iso) {
        try {
            fs_1.default.writeFileSync(this.filePath, JSON.stringify({ lastRunAt: iso }, null, 2));
        }
        catch (error) {
            console.error(`Unable to write state file: ${error.message}`);
        }
    }
}
exports.StateStore = StateStore;
