import { runVaultAudit } from "../lib/vault-audit";

async function main() {
  const report = await runVaultAudit();
  const hasOllamaPage = report.pages.some((page) => page.slug === "ollama-embedding-model");
  const falseBrokenOllamaLink = report.findings.some(
    (finding) =>
      finding.category === "broken-link" &&
      finding.message.includes("[[ollama-embedding-model]]"),
  );

  if (!hasOllamaPage) {
    throw new Error("Regression check failed: ollama-embedding-model page was not found.");
  }

  if (falseBrokenOllamaLink) {
    throw new Error("Regression check failed: ollama-embedding-model was reported as a broken link.");
  }

  console.log(
    `vault audit regression ok: ${report.pages.length} pages, ${report.findings.length} finding(s), ${report.durationMs}ms`,
  );
}

void main();
