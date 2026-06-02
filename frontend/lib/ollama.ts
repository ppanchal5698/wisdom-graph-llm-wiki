import { spawn } from "node:child_process";
import type { OllamaModel } from "./ws-protocol";

/**
 * List locally installed Ollama models by shelling out to `ollama list`.
 * Returns an empty array if Ollama is not installed or the call fails.
 */
export function listOllamaModels(): Promise<OllamaModel[]> {
  return new Promise((resolve) => {
    let stdout = "";
    let settled = false;

    const finish = (models: OllamaModel[]) => {
      if (!settled) {
        settled = true;
        resolve(models);
      }
    };

    try {
      const child = spawn("ollama", ["list"], { windowsHide: true });
      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
      });
      child.on("error", () => finish([]));
      child.on("close", () => finish(parseOllamaList(stdout)));
    } catch {
      finish([]);
    }
  });
}

/**
 * Parse the tabular output of `ollama list`:
 *
 *   NAME            ID            SIZE      MODIFIED
 *   gemma3:latest   a1b2c3d4e5f6  3.3 GB    2 days ago
 */
export function parseOllamaList(output: string): OllamaModel[] {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return [];
  }

  const body = lines[0].toUpperCase().startsWith("NAME") ? lines.slice(1) : lines;

  return body
    .map((line) => {
      const columns = line.split(/\s{2,}/).map((column) => column.trim());
      const name = columns[0];
      if (!name) {
        return undefined;
      }
      const model: OllamaModel = {
        name,
        size: columns[2] || undefined,
        modified: columns[3] || undefined,
      };
      return model;
    })
    .filter((model): model is OllamaModel => model !== undefined);
}
