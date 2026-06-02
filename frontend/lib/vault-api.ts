import { readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { vaultPaths } from "./vault";

export interface VaultTreeNode {
  name: string;
  /** Path relative to the vault root, POSIX separators. */
  path: string;
  type: "dir" | "file";
  size?: number;
  children?: VaultTreeNode[];
}

export interface VaultFile {
  path: string;
  content: string;
  size: number;
  modified: number;
}

export interface GraphNode {
  id: string;
  title: string;
  type: string;
  tags: string[];
  inbound: number;
  outbound: number;
  group: string;
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface VaultGraph {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface LogEntry {
  date: string;
  operation: string;
  subject: string;
}

export interface VaultStats {
  sources: number;
  pages: number;
  attachments: number;
  links: number;
  orphans: number;
  recent: LogEntry[];
  topPages: { id: string; title: string; inbound: number }[];
}

const IGNORED = new Set([".obsidian", ".git", ".DS_Store"]);
const CACHE_TTL_MS = 30_000;

type CacheEntry<T> = {
  signature: string;
  value: T;
  createdAt: number;
};

const treeCache: CacheEntry<VaultTreeNode[]> = {
  signature: "",
  value: [],
  createdAt: 0,
};
const graphCache: CacheEntry<VaultGraph> = {
  signature: "",
  value: { nodes: [], links: [] },
  createdAt: 0,
};
const statsCache: CacheEntry<VaultStats | null> = {
  signature: "",
  value: null,
  createdAt: 0,
};

function logMetric(name: string, startedAt: number, fields: Record<string, unknown> = {}) {
  const durationMs = Date.now() - startedAt;
  console.info(
    JSON.stringify({
      source: "vault-api",
      metric: name,
      durationMs,
      ...fields,
    }),
  );
}

function cacheFresh<T>(entry: CacheEntry<T>, signature: string): boolean {
  return entry.signature === signature && Date.now() - entry.createdAt < CACHE_TTL_MS;
}

function invalidateVaultCaches() {
  treeCache.signature = "";
  treeCache.value = [];
  treeCache.createdAt = 0;
  graphCache.signature = "";
  graphCache.value = { nodes: [], links: [] };
  graphCache.createdAt = 0;
  statsCache.signature = "";
  statsCache.value = null;
  statsCache.createdAt = 0;
}

/** Resolve a vault-relative path, throwing if it escapes the vault root. */
function safeResolve(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(vaultPaths.root, normalized);
  const root = path.resolve(vaultPaths.root);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Path escapes vault root");
  }
  return resolved;
}

function toRelative(absolute: string): string {
  return path.relative(vaultPaths.root, absolute).split(path.sep).join("/");
}

async function directorySignature(dir: string): Promise<string> {
  const parts: string[] = [];
  async function visit(current: string) {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }

    await Promise.all(
      entries.map(async (entry) => {
        if (IGNORED.has(entry.name) || entry.name.startsWith(".")) return;
        const absolute = path.join(current, entry.name);
        if (entry.isDirectory()) {
          await visit(absolute);
          return;
        }
        if (!entry.isFile()) return;
        try {
          const info = await stat(absolute);
          parts.push(`${toRelative(absolute)}:${info.size}:${info.mtimeMs}`);
        } catch {
          // Ignore files that changed mid-scan.
        }
      }),
    );
  }

  await visit(dir);
  return parts.sort().join("|");
}

async function fileSignature(file: string): Promise<string> {
  try {
    const info = await stat(file);
    return `${toRelative(file)}:${info.size}:${info.mtimeMs}`;
  } catch {
    return `${toRelative(file)}:missing`;
  }
}

async function walk(dir: string): Promise<VaultTreeNode[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const nodes: VaultTreeNode[] = [];
  for (const entry of entries) {
    if (IGNORED.has(entry.name) || entry.name.startsWith(".")) continue;
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: toRelative(absolute),
        type: "dir",
        children: await walk(absolute),
      });
    } else if (entry.isFile()) {
      let size: number | undefined;
      try {
        size = (await stat(absolute)).size;
      } catch {
        size = undefined;
      }
      nodes.push({
        name: entry.name,
        path: toRelative(absolute),
        type: "file",
        size,
      });
    }
  }

  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return nodes;
}

export async function getVaultTree(): Promise<VaultTreeNode[]> {
  const startedAt = Date.now();
  const signature = await directorySignature(vaultPaths.root);
  if (cacheFresh(treeCache, signature)) {
    logMetric("tree", startedAt, { cache: "hit", nodes: treeCache.value.length });
    return treeCache.value;
  }

  const value = await walk(vaultPaths.root);
  treeCache.signature = signature;
  treeCache.value = value;
  treeCache.createdAt = Date.now();
  logMetric("tree", startedAt, { cache: "miss", nodes: value.length });
  return value;
}

export async function getVaultFile(relativePath: string): Promise<VaultFile> {
  const startedAt = Date.now();
  const absolute = safeResolve(relativePath);
  const info = await stat(absolute);
  if (!info.isFile()) throw new Error("Not a file");
  if (info.size > 2_000_000) throw new Error("File too large to preview");
  const content = await readFile(absolute, "utf8");
  const value = {
    path: relativePath.replace(/\\/g, "/"),
    content,
    size: info.size,
    modified: info.mtimeMs,
  };
  logMetric("file", startedAt, { path: value.path, bytes: value.size });
  return value;
}

const WIKILINK_RE = /\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g;
const FRONTMATTER_RE = /^---\s*\n([\s\S]*?)\n---/;

function slugFromFile(file: string): string {
  return path.basename(file, ".md");
}

function parseFrontmatter(content: string): {
  title?: string;
  type?: string;
  tags: string[];
} {
  const match = FRONTMATTER_RE.exec(content);
  const tags: string[] = [];
  let title: string | undefined;
  let type: string | undefined;
  if (match) {
    const block = match[1];
    const titleMatch = /^title:\s*(.+)$/m.exec(block);
    if (titleMatch) title = titleMatch[1].trim().replace(/^["']|["']$/g, "");
    const typeMatch = /^type:\s*(.+)$/m.exec(block);
    if (typeMatch) type = typeMatch[1].trim().split(/\s+/)[0];
    const tagsMatch = /^tags:\s*\[([^\]]*)\]/m.exec(block);
    if (tagsMatch) {
      for (const t of tagsMatch[1].split(",")) {
        const cleaned = t.trim().replace(/^["']|["']$/g, "");
        if (cleaned) tags.push(cleaned);
      }
    }
  }
  return { title, type, tags };
}

async function listPageFiles(): Promise<string[]> {
  const found = new Set<string>();

  async function collectMarkdownFiles(dir: string, recursive: boolean) {
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (IGNORED.has(entry.name) || entry.name.startsWith(".")) continue;
        const absolute = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (recursive) await collectMarkdownFiles(absolute, recursive);
          continue;
        }
        if (entry.isFile() && entry.name.endsWith(".md")) {
          found.add(absolute);
        }
      }
    } catch {
      // directory may not exist yet
    }
  }

  await collectMarkdownFiles(vaultPaths.pages, true);
  await collectMarkdownFiles(vaultPaths.root, false);
  return [...found].sort();
}

async function pageFilesSignature(files: string[]): Promise<string> {
  const signatures = await Promise.all(files.map((file) => fileSignature(file)));
  return signatures.sort().join("|");
}

export async function getVaultGraph(): Promise<VaultGraph> {
  const startedAt = Date.now();
  const files = await listPageFiles();
  const signature = await pageFilesSignature(files);
  if (cacheFresh(graphCache, signature)) {
    logMetric("graph", startedAt, {
      cache: "hit",
      files: files.length,
      nodes: graphCache.value.nodes.length,
      links: graphCache.value.links.length,
    });
    return graphCache.value;
  }

  const nodes = new Map<string, GraphNode>();
  const outgoing = new Map<string, Set<string>>();

  for (const file of files) {
    const id = slugFromFile(file);
    let content = "";
    try {
      content = await readFile(file, "utf8");
    } catch {
      continue;
    }
    const meta = parseFrontmatter(content);
    nodes.set(id, {
      id,
      title: meta.title ?? id,
      type: meta.type ?? "page",
      tags: meta.tags,
      inbound: 0,
      outbound: 0,
      group: meta.type ?? "page",
    });

    const targets = new Set<string>();
    let m: RegExpExecArray | null;
    WIKILINK_RE.lastIndex = 0;
    while ((m = WIKILINK_RE.exec(content)) !== null) {
      const target = m[1].trim().toLowerCase().replace(/\s+/g, "-");
      if (target && target !== id) targets.add(target);
    }
    outgoing.set(id, targets);
  }

  const links: GraphLink[] = [];
  for (const [source, targets] of outgoing) {
    const node = nodes.get(source);
    for (const target of targets) {
      if (!nodes.has(target)) continue;
      links.push({ source, target });
      if (node) node.outbound += 1;
      const targetNode = nodes.get(target);
      if (targetNode) targetNode.inbound += 1;
    }
  }

  const value = { nodes: [...nodes.values()], links };
  graphCache.signature = signature;
  graphCache.value = value;
  graphCache.createdAt = Date.now();
  logMetric("graph", startedAt, {
    cache: "miss",
    files: files.length,
    nodes: value.nodes.length,
    links: value.links.length,
  });
  return value;
}

async function parseLog(limit: number): Promise<LogEntry[]> {
  const candidates = [vaultPaths.log, path.join(vaultPaths.root, "wiki", "log.md")];
  for (const candidate of candidates) {
    try {
      const content = await readFile(candidate, "utf8");
      const entries: LogEntry[] = [];
      const re = /^##\s*\[([^\]]+)\]\s*(.+?)(?:\s*\|\s*(.+))?$/gm;
      let m: RegExpExecArray | null;
      while ((m = re.exec(content)) !== null) {
        entries.push({
          date: m[1].trim(),
          operation: m[2].trim(),
          subject: (m[3] ?? "").trim(),
        });
      }
      return entries.reverse().slice(0, limit);
    } catch {
      // try next candidate
    }
  }
  return [];
}

export async function getVaultStats(): Promise<VaultStats> {
  const startedAt = Date.now();
  const signature = [
    await directorySignature(vaultPaths.pages),
    await directorySignature(vaultPaths.sources),
    await directorySignature(vaultPaths.attachments),
    await fileSignature(vaultPaths.index),
    await fileSignature(vaultPaths.log),
  ].join("|");
  if (statsCache.value && cacheFresh(statsCache, signature)) {
    logMetric("stats", startedAt, { cache: "hit" });
    return statsCache.value;
  }

  const [graph, recent] = await Promise.all([getVaultGraph(), parseLog(8)]);

  const countFiles = async (dir: string): Promise<number> => {
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      return entries.filter((e) => e.isFile() && !e.name.startsWith(".")).length;
    } catch {
      return 0;
    }
  };

  const [sources, attachments] = await Promise.all([
    countFiles(vaultPaths.sources),
    countFiles(vaultPaths.attachments),
  ]);

  const orphans = graph.nodes.filter(
    (n) => n.inbound === 0 && n.type !== "index",
  ).length;

  const topPages = [...graph.nodes]
    .sort((a, b) => b.inbound - a.inbound)
    .slice(0, 5)
    .map((n) => ({ id: n.id, title: n.title, inbound: n.inbound }));

  const value = {
    sources,
    pages: graph.nodes.length,
    attachments,
    links: graph.links.length,
    orphans,
    recent,
    topPages,
  };
  statsCache.signature = signature;
  statsCache.value = value;
  statsCache.createdAt = Date.now();
  logMetric("stats", startedAt, {
    cache: "miss",
    sources,
    pages: value.pages,
    links: value.links,
    orphans,
  });
  return value;
}

const FACTORY_INDEX = `---
title: Vault Index
type: index
updated: DATE
---

# Index

**Summary**: Catalog of every page in the vault. Claude Code updates this file on every ingest, repair, or lint pass.

**Last updated**: DATE.

---

The index is the navigation layer for the wiki. Each page is listed once, under a category, with a one-line description and a link. When answering a question, Claude reads this file first to find relevant pages, then drills into them.

## Sources

> Source summary pages — one per document in \`sources/\`.

_No sources ingested yet. Drop a document into \`vault/sources/\` or paste a URL to begin._

## Concepts

> Reusable concept and entity pages synthesized across multiple sources.

_No concept pages yet._

## Tag Nodes

> Source-derived tags that connect pages through shared topics, entities, capabilities, constraints, and query terms.

_No tag nodes yet._

## Syntheses

> Cross-source analyses, comparisons, and overviews filed back from queries.

_No syntheses yet._
`;

function factoryLog(date: string): string {
  return `# Log

**Summary**: Append-only, chronological record of every operation on the vault.

**Last updated**: ${date}

---

Each entry starts with a consistent prefix so the log stays greppable:

\`\`\`
grep "^## \\[" log.md | tail -5
\`\`\`

Prefix format: \`## [YYYY-MM-DD] <operation> | <subject>\`

---

## [${date}] reset | Vault reset to factory state

All generated pages and attachments were cleared. Source documents in vault/sources/ were preserved.
`;
}

/**
 * Resets the vault to factory state:
 * - Deletes all files in vault/pages/ except README.md
 * - Deletes all files in vault/attachments/ except README.md
 * - Resets vault/index.md to a blank catalog template
 * - Resets vault/log.md with a single "reset" entry
 * Sources in vault/sources/ are never touched.
 */
export async function resetVault(): Promise<void> {
  const startedAt = Date.now();
  const today = new Date().toISOString().slice(0, 10);

  const clearDir = async (dir: string) => {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    await Promise.all(
      entries
        .filter((e) => e.name.toLowerCase() !== "readme.md")
        .map((e) =>
          rm(path.join(dir, e.name), { recursive: true, force: true }),
        ),
    );
  };

  await Promise.all([
    clearDir(vaultPaths.pages),
    clearDir(vaultPaths.attachments),
    writeFile(vaultPaths.index, FACTORY_INDEX.replaceAll("DATE", today), "utf8"),
    writeFile(vaultPaths.log, factoryLog(today), "utf8"),
  ]);
  invalidateVaultCaches();
  logMetric("reset", startedAt);
}
