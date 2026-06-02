import { readFileSync, readdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SessionSummary } from "./ws-protocol";

function configDir(): string {
  return process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude");
}

type UnknownRecord = Record<string, unknown>;

function firstJsonLine(file: string): UnknownRecord | undefined {
  try {
    const content = readFileSync(file, "utf8");
    const newline = content.indexOf("\n");
    const slice = newline === -1 ? content : content.slice(0, newline);
    const parsed = JSON.parse(slice.trim()) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as UnknownRecord) : undefined;
  } catch {
    return undefined;
  }
}

function extractCwd(record: UnknownRecord | undefined): string | undefined {
  const value = record?.cwd;
  return typeof value === "string" ? value : undefined;
}

function extractPreview(record: UnknownRecord | undefined): string | undefined {
  const message = record?.message;
  if (!message || typeof message !== "object") {
    return undefined;
  }
  const content = (message as UnknownRecord).content;
  if (typeof content === "string") {
    return content.slice(0, 120);
  }
  if (Array.isArray(content)) {
    for (const block of content) {
      if (block && typeof block === "object" && (block as UnknownRecord).type === "text") {
        const text = (block as UnknownRecord).text;
        if (typeof text === "string") {
          return text.slice(0, 120);
        }
      }
    }
  }
  return undefined;
}

/**
 * List resumable Claude Code sessions from the local config directory.
 * Sessions are stored as JSONL files under `<config>/projects/<slug>/<id>.jsonl`.
 * Optionally filter to sessions whose recorded cwd matches `workspace`.
 */
export function listClaudeSessions(workspace?: string, limit = 25): SessionSummary[] {
  const projectsDir = path.join(configDir(), "projects");
  let projectDirs: string[] = [];

  try {
    projectDirs = readdirSync(projectsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(projectsDir, entry.name));
  } catch {
    return [];
  }

  const normalizedWorkspace = workspace ? path.resolve(workspace).toLowerCase() : undefined;
  const sessions: SessionSummary[] = [];

  for (const dir of projectDirs) {
    let files: string[] = [];
    try {
      files = readdirSync(dir)
        .filter((file) => file.toLowerCase().endsWith(".jsonl"))
        .map((file) => path.join(dir, file));
    } catch {
      continue;
    }

    for (const file of files) {
      let mtimeMs = 0;
      try {
        mtimeMs = statSync(file).mtimeMs;
      } catch {
        continue;
      }

      const head = firstJsonLine(file);
      const cwd = extractCwd(head);

      if (normalizedWorkspace && cwd && path.resolve(cwd).toLowerCase() !== normalizedWorkspace) {
        continue;
      }

      sessions.push({
        id: path.basename(file, ".jsonl"),
        updated: new Date(mtimeMs).toISOString(),
        preview: extractPreview(head),
        cwd,
      });
    }
  }

  return sessions
    .sort((a, b) => (a.updated < b.updated ? 1 : -1))
    .slice(0, limit);
}
