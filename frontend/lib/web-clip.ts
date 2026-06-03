import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { vaultPaths } from "./vault";

export type WebClipResult = {
  sourceFile: string;
  title: string;
  imageCount: number;
};

export type WebClipProgress = (message: string) => void;

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "web-clip"
  );
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractTitle(html: string, fallback: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeEntities(match[1].trim()) : fallback;
}

/**
 * Very small, dependency-free HTML→markdown converter. It preserves headings,
 * paragraphs, lists, links, images, and inline emphasis, and strips the rest.
 * Claude refines the result during ingest.
 */
function htmlToMarkdown(html: string): string {
  let body = html;
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    body = bodyMatch[1];
  }

  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "");

  body = body
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, "\n#### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)")
    .replace(/<br\s*\/?>(?=)/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<p[^>]*>/gi, "");

  body = body.replace(/<[^>]+>/g, "");
  body = decodeEntities(body);
  body = body.replace(/\n{3,}/g, "\n\n").trim();
  return body;
}

function extractImageUrls(html: string, baseUrl: string): string[] {
  const urls = new Set<string>();
  const regex = /<img[^>]*src=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    try {
      urls.add(new URL(match[1], baseUrl).toString());
    } catch {
      // ignore malformed URLs
    }
  }
  return Array.from(urls);
}

async function downloadImage(url: string, onProgress: WebClipProgress): Promise<string | undefined> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      return undefined;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const ext = path.extname(new URL(url).pathname) || ".img";
    const name = `${createHash("sha1").update(url).digest("hex").slice(0, 16)}${ext}`;
    mkdirSync(vaultPaths.attachments, { recursive: true });
    writeFileSync(path.join(vaultPaths.attachments, name), buffer);
    onProgress(`Saved image ${name}`);
    return name;
  } catch {
    return undefined;
  }
}

/**
 * Fetch a URL, convert it to markdown, save it under vault/sources, and
 * download referenced images into vault/attachments.
 */
export async function clipWebPage(url: string, onProgress: WebClipProgress): Promise<WebClipResult> {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported URL scheme: ${parsed.protocol}`);
  }

  onProgress(`Fetching ${url}`);
  const response = await fetch(url, {
    headers: { "user-agent": "LLM-Wiki-WebClip/1.0" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }
  const html = await response.text();
  const title = extractTitle(html, new URL(url).hostname);
  const markdown = htmlToMarkdown(html);

  onProgress("Downloading referenced images");
  const imageUrls = extractImageUrls(html, url);
  let imageCount = 0;
  const imageLines: string[] = [];
  for (const imageUrl of imageUrls.slice(0, 20)) {
    const name = await downloadImage(imageUrl, onProgress);
    if (name) {
      imageCount += 1;
      imageLines.push(`![${name}](../attachments/${name})`);
    }
  }

  const fileName = `${slugify(title)}.md`;
  const frontmatter = [
    "---",
    `title: ${title}`,
    "type: source",
    `source_url: ${url}`,
    `clipped: ${new Date().toISOString().slice(0, 10)}`,
    "---",
    "",
    `# ${title}`,
    "",
    `Source URL: ${url}`,
    "",
    markdown,
  ];

  if (imageLines.length > 0) {
    frontmatter.push("", "## Clipped images", "", ...imageLines);
  }

  mkdirSync(vaultPaths.sources, { recursive: true });
  writeFileSync(path.join(vaultPaths.sources, fileName), frontmatter.join("\n"), "utf8");
  onProgress(`Saved source sources/${fileName}`);

  return { sourceFile: fileName, title, imageCount };
}
