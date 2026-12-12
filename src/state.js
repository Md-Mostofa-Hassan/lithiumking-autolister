import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const DEFAULT_STATE = { lastCategory: null, posted: {}, history: [] };

export function loadState(path) {
  if (!existsSync(path)) return structuredClone(DEFAULT_STATE);
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return { ...structuredClone(DEFAULT_STATE), ...parsed };
  } catch {
    console.warn(`State file corrupted, starting fresh: ${path}`);
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(path, state) {
  // keep the file small: last 300 history entries
  state.history = (state.history || []).slice(-300);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(state, null, 2) + "\n", "utf8");
}
