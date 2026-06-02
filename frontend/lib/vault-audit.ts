import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { vaultPaths } from "./vault";

export type VaultAuditSeverity = "critical" | "medium" | "minor";
export type VaultAuditCategory =
  | "broken-link"
  | "index"
  | "frontmatter"
  | "citation"
  | "orphan"
  | "coverage"
  | "contradiction";

export interface VaultAuditFinding {
  severity: VaultAuditSeverity;
  category: VaultAuditCategory;
  file: string;
  message: string;
  evidence?: string;
  suggestion: string;
}

export interface VaultAuditPage {
  slug: string;
  path: string;
  title: string;
  type: string;
  tags: string[];
  sources: string[];
  status?: string;
  content: string;
  links: string[];
}

export interface VaultAuditReport {
  generatedAt: string;
  durationMs: number;
  pages: VaultAuditPage[];
  sources: string[];
  findings: VaultAuditFinding[];
  stats: {
    pages: number;
    sources: number;
    links: number;
    critical: number;
    medium: number;
    minor: number;
  };
}

const WIKILINK_RE = /\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g;
const SOURCE_CITATION_RE = /\(source:\s*[^)]+\)/i;
const FRONTMATTER_RE = /^---\s*\n([\s\S]*?)\n---/;
const REQUIRED_FRONTMATTER = ["title", "type", "tags", "sources", "status", "created", "updated"];

const ENDPOINT_RE = /\b(?:GET|POST|PUT|PATCH|DELETE)\s+(\/[a-zA-Z0-9_./{}:-]+)/g;
const MODEL_RE = /\b(?:qwen|gemma|llama|mistral|phi|nomic)[a-zA-Z0-9_.:-]*/gi;
const TARGET_RE = /\b(?:P50|P95|P99|latency|response time|query latency|index(?:ing)? time|precision|recall|uptime|coverage)\b[^|\n]*?\|\s*([<>]=?\s*[\w.%+-]+|[0-9.]+\s*(?:ms|s|seconds|%))/gi;

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\.md$/i, "")
    .replace(/\s+/g, "-");
}

async function listFiles(dir: string, prefix = ""): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const files = await Promise.all(
    entries.map(async (entry) => {
      if (entry.name.startsWith(".") || entry.name === ".obsidian") return [];
      const relative = path.join(prefix, entry.name);
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) return listFiles(absolute, relative);
      return entry.isFile() ? [relative] : [];
    }),
  );

  return files.flat().sort();
}

function parseScalar(frontmatter: string, key: string): string | undefined {
  const match = new RegExp(`^${key}:\\s*(.+)$`, "m").exec(frontmatter);
  return match?.[1]?.trim().replace(/^["']|["']$/g, "");
}

function parseList(frontmatter: string, key: string): string[] {
  const inline = new RegExp(`^${key}:\\s*\\[([^\\]]*)\\]`, "m").exec(frontmatter);
  if (inline) {
    return inline[1]
      .split(",")
      .map((item) => item.trim().replace(/^["']|["']$/g, ""))
      .filter(Boolean);
  }
  return [];
}

function parseLinks(content: string): string[] {
  WIKILINK_RE.lastIndex = 0;
  const links = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = WIKILINK_RE.exec(content)) !== null) {
    const target = slugify(match[1]);
    if (target) links.add(target);
  }
  return [...links];
}

async function readPages(): Promise<VaultAuditPage[]> {
  const files = (await listFiles(vaultPaths.pages)).filter((file) => file.toLowerCase().endsWith(".md"));
  const pages: VaultAuditPage[] = [];

  for (const file of files) {
    const absolute = path.join(vaultPaths.pages, file);
    const content = await readFile(absolute, "utf8").catch(() => "");
    const frontmatter = FRONTMATTER_RE.exec(content)?.[1] ?? "";
    const slug = slugify(path.basename(file));
    pages.push({
      slug,
      path: `vault/pages/${file.split(path.sep).join("/")}`,
      title: parseScalar(frontmatter, "title") ?? slug,
      type: parseScalar(frontmatter, "type") ?? "",
      tags: parseList(frontmatter, "tags"),
      sources: parseList(frontmatter, "sources"),
      status: parseScalar(frontmatter, "status"),
      content,
      links: parseLinks(content),
    });
  }

  return pages;
}

async function readSources(): Promise<string[]> {
  return (await listFiles(vaultPaths.sources))
    .filter((file) => path.basename(file).toLowerCase() !== "readme.md")
    .map((file) => file.split(path.sep).join("/"));
}

function addFinding(findings: VaultAuditFinding[], finding: VaultAuditFinding) {
  findings.push(finding);
}

function collectLinkAndIndexFindings(
  pages: VaultAuditPage[],
  indexContent: string,
  findings: VaultAuditFinding[],
) {
  const pageSlugs = new Set(pages.map((page) => page.slug));
  const inbound = new Map<string, number>();
  for (const page of pages) inbound.set(page.slug, 0);

  for (const page of pages) {
    for (const link of page.links) {
      if (!pageSlugs.has(link)) {
        addFinding(findings, {
          severity: "critical",
          category: "broken-link",
          file: page.path,
          message: `Broken wiki-link [[${link}]] does not resolve to a page in vault/pages.`,
          evidence: `Known pages include: ${[...pageSlugs].sort().slice(0, 12).join(", ")}`,
          suggestion: `Create vault/pages/${link}.md or update the wiki-link target.`,
        });
      } else if (link !== page.slug) {
        inbound.set(link, (inbound.get(link) ?? 0) + 1);
      }
    }
  }

  for (const page of pages) {
    if (page.slug === "readme") continue;
    if (!indexContent.includes(`[[${page.slug}]]`)) {
      addFinding(findings, {
        severity: "medium",
        category: "index",
        file: "vault/index.md",
        message: `${page.path} is missing from the vault index.`,
        suggestion: `Add [[${page.slug}]] with a one-line description to vault/index.md.`,
      });
    }
  }

  for (const page of pages) {
    if (page.type === "index" || page.slug === "readme") continue;
    if ((inbound.get(page.slug) ?? 0) === 0 && !indexContent.includes(`[[${page.slug}]]`)) {
      addFinding(findings, {
        severity: "minor",
        category: "orphan",
        file: page.path,
        message: "Page has no inbound wiki-links and is not indexed.",
        suggestion: "Link this page from related pages and add it to vault/index.md.",
      });
    }
  }
}

function collectFrontmatterFindings(pages: VaultAuditPage[], findings: VaultAuditFinding[]) {
  for (const page of pages) {
    const frontmatter = FRONTMATTER_RE.exec(page.content)?.[1];
    if (!frontmatter) {
      addFinding(findings, {
        severity: "medium",
        category: "frontmatter",
        file: page.path,
        message: "Page is missing YAML frontmatter.",
        suggestion: "Add the required title/type/tags/sources/status/created/updated frontmatter block.",
      });
      continue;
    }
    for (const key of REQUIRED_FRONTMATTER) {
      if (!new RegExp(`^${key}:`, "m").test(frontmatter)) {
        addFinding(findings, {
          severity: "minor",
          category: "frontmatter",
          file: page.path,
          message: `Frontmatter is missing required field '${key}'.`,
          suggestion: `Add '${key}' to the YAML frontmatter.`,
        });
      }
    }
  }
}

function collectCitationFindings(pages: VaultAuditPage[], findings: VaultAuditFinding[]) {
  for (const page of pages) {
    if (page.slug === "readme") continue;
    const body = page.content.replace(FRONTMATTER_RE, "").trim();
    if (body && !SOURCE_CITATION_RE.test(body) && page.type !== "index") {
      addFinding(findings, {
        severity: "medium",
        category: "citation",
        file: page.path,
        message: "Page body has no `(source: ...)` citation.",
        suggestion: "Add source citations to factual claims or mark unsupported claims as needs verification.",
      });
    }
  }
}

function collectCoverageFindings(pages: VaultAuditPage[], sources: string[], findings: VaultAuditFinding[]) {
  const allContent = pages.map((page) => page.content.toLowerCase()).join("\n");
  const pageBySourceStem = new Set(pages.flatMap((page) => page.sources.map((source) => slugify(source))));

  for (const source of sources) {
    const base = path.basename(source);
    const stem = slugify(base);
    if (!pageBySourceStem.has(stem) && !allContent.includes(base.toLowerCase())) {
      addFinding(findings, {
        severity: "medium",
        category: "coverage",
        file: `vault/sources/${source}`,
        message: "Source file is not clearly represented by any page metadata or citation.",
        suggestion: "Ingest this source or add it to the appropriate page's sources frontmatter and citations.",
      });
    }
  }
}

function collectContradictionFindings(pages: VaultAuditPage[], findings: VaultAuditFinding[]) {
  const modelClaims = new Map<string, Set<string>>();
  const endpointClaims = new Map<string, Set<string>>();
  const targetClaims = new Map<string, Set<string>>();

  for (const page of pages) {
    for (const model of page.content.matchAll(MODEL_RE)) {
      const normalized = model[0].toLowerCase();
      const family = normalized.split(/[:._-]/)[0];
      if (!modelClaims.has(family)) modelClaims.set(family, new Set());
      modelClaims.get(family)?.add(`${normalized} (${page.path})`);
    }

    for (const endpoint of page.content.matchAll(ENDPOINT_RE)) {
      const method = endpoint[0].split(/\s+/)[0];
      const endpointPath = endpoint[1].replace(/\/api\/v1\//, "/");
      const key = `${method} ${endpointPath}`;
      if (!endpointClaims.has(key)) endpointClaims.set(key, new Set());
      endpointClaims.get(key)?.add(`${endpoint[0]} (${page.path})`);
    }

    for (const target of page.content.matchAll(TARGET_RE)) {
      const metric = target[0].split("|")[0].trim().toLowerCase();
      if (!targetClaims.has(metric)) targetClaims.set(metric, new Set());
      targetClaims.get(metric)?.add(`${target[1].trim()} (${page.path})`);
    }
  }

  for (const [family, claims] of modelClaims) {
    if (claims.size > 1 && family !== "qwen3") {
      addFinding(findings, {
        severity: "minor",
        category: "contradiction",
        file: "vault/pages",
        message: `Multiple model identifiers found for '${family}'.`,
        evidence: [...claims].join("; "),
        suggestion: "Confirm whether these are intentional alternatives or stale model references.",
      });
    }
  }

  for (const [endpoint, claims] of endpointClaims) {
    if (claims.size > 1) {
      const variants = new Set([...claims].map((claim) => claim.split(" (")[0]));
      if (variants.size > 1) {
        addFinding(findings, {
          severity: "minor",
          category: "contradiction",
          file: "vault/pages",
          message: `Endpoint appears with inconsistent prefixes for ${endpoint}.`,
          evidence: [...claims].join("; "),
          suggestion: "Normalize endpoint naming or document versioned/unversioned API aliases explicitly.",
        });
      }
    }
  }

  for (const [metric, claims] of targetClaims) {
    const targetValues = new Set([...claims].map((claim) => claim.split(" (")[0]));
    if (targetValues.size > 1) {
      addFinding(findings, {
        severity: "minor",
        category: "contradiction",
        file: "vault/pages",
        message: `Metric target may be inconsistent for '${metric}'.`,
        evidence: [...claims].join("; "),
        suggestion: "Verify which target is authoritative and mark older values as stale if needed.",
      });
    }
  }
}

function sortFindings(findings: VaultAuditFinding[]): VaultAuditFinding[] {
  const weight: Record<VaultAuditSeverity, number> = { critical: 0, medium: 1, minor: 2 };
  return findings.sort((a, b) => weight[a.severity] - weight[b.severity] || a.file.localeCompare(b.file));
}

export async function runVaultAudit(): Promise<VaultAuditReport> {
  const startedAt = Date.now();
  const [pages, sources, indexContent] = await Promise.all([
    readPages(),
    readSources(),
    readFile(vaultPaths.index, "utf8").catch(() => ""),
  ]);
  const findings: VaultAuditFinding[] = [];

  collectLinkAndIndexFindings(pages, indexContent, findings);
  collectFrontmatterFindings(pages, findings);
  collectCitationFindings(pages, findings);
  collectCoverageFindings(pages, sources, findings);
  collectContradictionFindings(pages, findings);

  const sorted = sortFindings(findings);
  return {
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    pages,
    sources,
    findings: sorted,
    stats: {
      pages: pages.length,
      sources: sources.length,
      links: pages.reduce((sum, page) => sum + page.links.length, 0),
      critical: sorted.filter((finding) => finding.severity === "critical").length,
      medium: sorted.filter((finding) => finding.severity === "medium").length,
      minor: sorted.filter((finding) => finding.severity === "minor").length,
    },
  };
}

export function buildVerifiedVaultManifest(report: VaultAuditReport): string {
  const pageLines = report.pages
    .map((page) => `- ${page.path} slug=${page.slug} title="${page.title}" type=${page.type || "unknown"}`)
    .join("\n");
  const sourceLines = report.sources.map((source) => `- vault/sources/${source}`).join("\n");
  return [
    `Verified vault manifest generated ${report.generatedAt}`,
    `Pages: ${report.pages.length}`,
    pageLines,
    "",
    `Sources: ${report.sources.length}`,
    sourceLines || "- none",
  ].join("\n");
}

export function formatVaultAuditReport(report: VaultAuditReport): string {
  const header = [
    "## Vault Lint Report",
    "",
    `Scanned ${report.stats.pages} pages, ${report.stats.sources} sources, and ${report.stats.links} wiki-links in ${report.durationMs}ms.`,
    `Findings: ${report.stats.critical} critical, ${report.stats.medium} medium, ${report.stats.minor} minor.`,
    "",
  ];

  if (report.findings.length === 0) {
    return [
      ...header,
      "No deterministic vault lint issues found.",
      "",
      "Residual risk: semantic contradictions that require source interpretation may still need manual review.",
    ].join("\n");
  }

  const lines = report.findings.map((finding, index) => {
    const parts = [
      `${index + 1}. **${finding.severity.toUpperCase()} ${finding.category}** in \`${finding.file}\`: ${finding.message}`,
    ];
    if (finding.evidence) parts.push(`   Evidence: ${finding.evidence}`);
    parts.push(`   Suggested fix: ${finding.suggestion}`);
    return parts.join("\n");
  });

  return [...header, ...lines].join("\n\n");
}

export async function getVerifiedVaultManifest(): Promise<string> {
  return buildVerifiedVaultManifest(await runVaultAudit());
}
