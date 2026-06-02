import path from "node:path";

/**
 * Single source of truth for every filesystem path the bridge cares about.
 *
 * The workspace root holds the brain rules (CLAUDE.md). The Obsidian vault is a
 * subdirectory of the workspace by default and holds all knowledge content:
 *
 *   vault/
 *     sources/      immutable source documents (was raw/)
 *     pages/        LLM-maintained wiki pages (was wiki/)
 *       nodes/tags/ source-derived tag node pages
 *     attachments/  downloaded images and binary attachments
 *     index.md      catalog of every page
 *     log.md        append-only operation log
 *     .obsidian/    Obsidian app configuration
 */
const WORKSPACE_ROOT = process.env.CLAUDE_WORKSPACE
  ? path.resolve(process.env.CLAUDE_WORKSPACE)
  : path.resolve(process.cwd(), "..");

const VAULT_ROOT = process.env.CLAUDE_VAULT
  ? path.resolve(process.env.CLAUDE_VAULT)
  : path.resolve(WORKSPACE_ROOT, "vault");

export const vaultPaths = {
  /** Directory that contains CLAUDE.md and is used as the Claude Code cwd. */
  workspace: WORKSPACE_ROOT,
  /** Obsidian vault root. */
  root: VAULT_ROOT,
  /** Immutable source documents. */
  sources: path.join(VAULT_ROOT, "sources"),
  /** LLM-maintained wiki pages. */
  pages: path.join(VAULT_ROOT, "pages"),
  /** Downloaded images and binary attachments. */
  attachments: path.join(VAULT_ROOT, "attachments"),
  /** Catalog of every page. */
  index: path.join(VAULT_ROOT, "index.md"),
  /** Append-only operation log. */
  log: path.join(VAULT_ROOT, "log.md"),
  /** Obsidian app configuration. */
  obsidian: path.join(VAULT_ROOT, ".obsidian"),
} as const;

/** Resolve a path relative to the vault root. */
export function resolveVault(...segments: string[]): string {
  return path.join(VAULT_ROOT, ...segments);
}

/** Resolve a path relative to the workspace root. */
export function resolveWorkspace(...segments: string[]): string {
  return path.join(WORKSPACE_ROOT, ...segments);
}
