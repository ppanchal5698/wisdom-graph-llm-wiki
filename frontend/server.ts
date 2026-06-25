import { loadEnvConfig } from "@next/env";
import next from "next";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, watch, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import WebSocket, { WebSocketServer } from "ws";
import type { ClientEvent, ImageAttachment, ServerEvent, SourceUpload } from "./lib/ws-protocol";

loadEnvConfig(process.cwd());

const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOSTNAME ?? "0.0.0.0";
const dev = process.env.NODE_ENV !== "production" && !process.argv.includes("--prod");
const MAX_SOURCE_UPLOAD_BYTES = 50 * 1024 * 1024;
const ALLOWED_SOURCE_EXTENSIONS = new Set([
  ".pdf",
  ".xlsx",
  ".xls",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".tiff",
  ".tif",
  ".webp",
  ".docx",
  ".doc",
  ".txt",
  ".md",
]);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

void app.prepare().then(async () => {
  // Imported after env is loaded so module-level env reads see .env values.
  const { ClaudeSession } = await import("./lib/claude-session");
  const { vaultPaths } = await import("./lib/vault");
  const vaultApi = await import("./lib/vault-api");
  const { resolvePermissionRequest } = await import("./lib/permission-registry");
  const { listOllamaModels } = await import("./lib/ollama");
  const { listClaudeSessions } = await import("./lib/sessions");
  const { clipWebPage } = await import("./lib/web-clip");

  process.env.BRIDGE_INTERNAL_URL = `http://127.0.0.1:${port}/__permission`;

  const handleUpgrade = app.getUpgradeHandler();

  async function handlePermissionEndpoint(req: IncomingMessage, res: ServerResponse) {
    try {
      const body = await readRequestBody(req);
      const parsed = JSON.parse(body) as { token?: string; tool?: string; input?: unknown };
      if (!parsed.token || !parsed.tool) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ behavior: "deny", message: "Malformed request." }));
        return;
      }
      const decision = await resolvePermissionRequest(parsed.token, {
        tool: parsed.tool,
        input: parsed.input,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(decision));
    } catch (error) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          behavior: "deny",
          message: error instanceof Error ? error.message : "Permission endpoint error.",
        }),
      );
    }
  }

  async function handleVaultApi(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
  ): Promise<boolean> {
    if (req.method !== "GET" || !url.pathname.startsWith("/api/vault/")) {
      return false;
    }
    const startedAt = Date.now();
    const sendJson = (status: number, payload: unknown) => {
      const durationMs = Date.now() - startedAt;
      res.setHeader("server-timing", `vault;dur=${durationMs}`);
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(payload));
      console.info(
        JSON.stringify({
          source: "bridge",
          metric: "vault_api_request",
          path: url.pathname,
          status,
          durationMs,
        }),
      );
    };
    try {
      const segment = url.pathname.slice("/api/vault/".length);
      switch (segment) {
        case "tree":
          sendJson(200, { tree: await vaultApi.getVaultTree() });
          return true;
        case "graph":
          sendJson(200, await vaultApi.getVaultGraph());
          return true;
        case "stats":
          sendJson(200, await vaultApi.getVaultStats());
          return true;
        case "file": {
          const relativePath = url.searchParams.get("path");
          if (!relativePath) {
            sendJson(400, { error: "Missing path parameter" });
            return true;
          }
          sendJson(200, await vaultApi.getVaultFile(relativePath));
          return true;
        }
        default:
          sendJson(404, { error: "Unknown vault endpoint" });
          return true;
      }
    } catch (error) {
      sendJson(400, {
        error: error instanceof Error ? error.message : "Vault API error",
      });
      return true;
    }
  }

  const server = createServer((req, res) => {
    if (req.method === "POST" && (req.url ?? "").startsWith("/__permission")) {
      void handlePermissionEndpoint(req, res);
      return;
    }
    const url = new URL(
      req.url ?? "/",
      `http://${req.headers.host ?? "localhost"}`,
    );
    if (url.pathname.startsWith("/api/vault/")) {
      void handleVaultApi(req, res, url).then((handled) => {
        if (!handled) void handle(req, res);
      });
      return;
    }
    void handle(req, res);
  });
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

    if (url.pathname !== "/ws") {
      void handleUpgrade(req, socket, head);
      return;
    }

    // Security: Validate WebSocket Origin (CSWSH Protection)
    const origin = req.headers.origin;
    if (origin) {
      try {
        const originUrl = new URL(origin);
        let expectedHost = req.headers.host ?? "localhost";

        // Handle x-forwarded-host if behind a proxy
        const forwardedHost = req.headers["x-forwarded-host"];
        if (typeof forwardedHost === "string") {
          expectedHost = forwardedHost.split(",")[0].trim();
        } else if (Array.isArray(forwardedHost) && forwardedHost.length > 0) {
          expectedHost = forwardedHost[0].split(",")[0].trim();
        }

        if (originUrl.host !== expectedHost) {
          console.warn(`[Security] Blocked WebSocket upgrade from unexpected origin: ${origin} (expected host: ${expectedHost})`);
          socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
          socket.destroy();
          return;
        }
      } catch (_err) {
        console.warn(`[Security] Blocked WebSocket upgrade with malformed origin: ${origin}`);
        socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
        socket.destroy();
        return;
      }
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (ws) => {
    const send = (event: ServerEvent) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(event));
      }
    };
    const claude = new ClaudeSession(send);

    const automation = {
      watcherEnabled: false,
      scheduledLintMinutes: 0,
    };
    let watcher: ReturnType<typeof watch> | undefined;
    let lintTimer: ReturnType<typeof setInterval> | undefined;
    let watcherDebounce: ReturnType<typeof setTimeout> | undefined;

    const sendAutomationState = () => {
      send({
        type: "automation_state",
        watcherEnabled: automation.watcherEnabled,
        scheduledLintMinutes: automation.scheduledLintMinutes,
        sourcesPath: vaultPaths.sources,
      });
    };

    const stopWatcher = () => {
      watcher?.close();
      watcher = undefined;
    };

    const startWatcher = () => {
      stopWatcher();
      try {
        mkdirSync(vaultPaths.sources, { recursive: true });
        watcher = watch(vaultPaths.sources, (eventType, filename) => {
          if (eventType !== "rename" || !filename) {
            return;
          }
          if (watcherDebounce) {
            clearTimeout(watcherDebounce);
          }
          watcherDebounce = setTimeout(() => {
            send({
              type: "tool_event",
              name: "watcher",
              phase: "status",
              text: `New source detected (${filename}). Ingesting.`,
            });
            claude.sendUserMessage(
              randomUUID(),
              "Ingest new or unprocessed sources from vault/sources following the CLAUDE.md ingest workflow.",
            );
          }, 1500);
        });
      } catch {
        // ignore watcher failures
      }
    };

    const stopLintTimer = () => {
      if (lintTimer) {
        clearInterval(lintTimer);
        lintTimer = undefined;
      }
    };

    const startLintTimer = (minutes: number) => {
      stopLintTimer();
      if (minutes <= 0) {
        return;
      }
      lintTimer = setInterval(() => {
        claude.sendUserMessage(
          randomUUID(),
          "Run the scheduled vault lint audit following the CLAUDE.md lint workflow and report findings.",
        );
      }, minutes * 60_000);
    };

    send({ type: "connected", message: "Connected to Claude Code bridge." });
    sendAutomationState();

    ws.on("message", (raw) => {
      const event = parseClientEvent(raw.toString(), send);

      if (!event) {
        return;
      }

      switch (event.type) {
        case "message": {
          const images = saveImages(event.images, vaultPaths.attachments, send);
          claude.sendUserMessage(event.id, event.text, event.options, images, event.resumeSessionId);
          return;
        }
        case "stop": {
          void claude.stop(event.reason);
          return;
        }
        case "reset": {
          claude.reset();
          return;
        }
        case "setOptions": {
          void claude.updateOptions(event.options);
          return;
        }
        case "permission_response": {
          claude.resolvePermission(event.requestId, event.decision, event.always);
          return;
        }
        case "list_models": {
          void listOllamaModels().then((models) => send({ type: "models", models }));
          return;
        }
        case "list_sessions": {
          const sessions = listClaudeSessions(vaultPaths.workspace);
          send({ type: "sessions", sessions });
          return;
        }
        case "set_automation": {
          if (typeof event.watcherEnabled === "boolean") {
            automation.watcherEnabled = event.watcherEnabled;
            if (automation.watcherEnabled) {
              startWatcher();
            } else {
              stopWatcher();
            }
          }
          if (typeof event.scheduledLintMinutes === "number") {
            automation.scheduledLintMinutes = Math.max(0, Math.floor(event.scheduledLintMinutes));
            startLintTimer(automation.scheduledLintMinutes);
          }
          sendAutomationState();
          return;
        }
        case "web_clip": {
          send({ type: "clip_status", id: event.id, phase: "start", message: `Clipping ${event.url}` });
          void clipWebPage(event.url, (message) =>
            send({ type: "clip_status", id: event.id, phase: "progress", message }),
          )
            .then((result) => {
              send({
                type: "clip_status",
                id: event.id,
                phase: "done",
                message: `Saved sources/${result.sourceFile} (${result.imageCount} images).`,
              });
              if (event.autoIngest) {
                claude.sendUserMessage(
                  randomUUID(),
                  `Ingest the newly clipped source vault/sources/${result.sourceFile} following the CLAUDE.md ingest workflow.`,
                );
              }
            })
            .catch((error: unknown) => {
              send({
                type: "clip_status",
                id: event.id,
                phase: "error",
                message: error instanceof Error ? error.message : "Web clip failed.",
              });
            });
          return;
        }
        case "document_upload": {
          send({
            type: "upload_status",
            id: event.id,
            phase: "start",
            message: `Uploading ${event.files.length} file${event.files.length === 1 ? "" : "s"}.`,
          });
          const saved = saveSourceDocuments(event.files, vaultPaths.sources, send, event.id);
          if (saved.length > 0) {
            send({
              type: "upload_status",
              id: event.id,
              phase: "done",
              message: `Saved ${saved.length} file${saved.length === 1 ? "" : "s"} to vault/sources.`,
              files: saved,
            });
            if (event.autoIngest) {
              const fileList = saved.map((file) => `vault/sources/${file}`).join(", ");
              void claude.sendUserMessage(
                randomUUID(),
                `Ingest the newly uploaded source document(s): ${fileList}. Follow the CLAUDE.md ingest workflow.`,
              );
            }
          } else {
            send({
              type: "upload_status",
              id: event.id,
              phase: "error",
              message: "No files were saved. Check file type and size limits.",
            });
          }
          return;
        }
        case "reset_vault": {
          void vaultApi.resetVault()
            .then(() => send({ type: "vault_reset" }))
            .catch((error: unknown) => {
              send({
                type: "vault_reset",
                error: error instanceof Error ? error.message : "Vault reset failed.",
              });
            });
          return;
        }
        default:
          return;
      }
    });

    ws.on("close", () => {
      stopWatcher();
      stopLintTimer();
      claude.close();
    });

    ws.on("error", () => {
      stopWatcher();
      stopLintTimer();
      claude.close();
    });
  });

  server.listen(port, hostname, () => {
    console.log(`> LLM Wiki frontend ready on http://${hostname}:${port}`);
    console.log(`> WebSocket bridge listening on ws://${hostname}:${port}/ws`);
  });
});

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error("Request body too large."));
        req.destroy();
      }
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function saveImages(
  images: ImageAttachment[] | undefined,
  attachmentsDir: string,
  send: (event: ServerEvent) => void,
): ImageAttachment[] | undefined {
  if (!images || images.length === 0) {
    return undefined;
  }
  try {
    mkdirSync(attachmentsDir, { recursive: true });
  } catch {
    return undefined;
  }
  const saved: ImageAttachment[] = [];
  for (const image of images) {
    try {
      const safeName = sanitizeFileName(image.name);
      writeFileSync(path.join(attachmentsDir, safeName), Buffer.from(image.dataBase64, "base64"));
      saved.push({ ...image, name: safeName });
    } catch (error) {
      send({
        type: "tool_event",
        name: "attachment",
        phase: "status",
        text: `Failed to save ${image.name}: ${error instanceof Error ? error.message : "unknown error"}`,
      });
    }
  }
  return saved.length > 0 ? saved : undefined;
}

function saveSourceDocuments(
  files: SourceUpload[],
  sourcesDir: string,
  send: (event: ServerEvent) => void,
  uploadId: string,
): string[] {
  if (!files || files.length === 0) {
    return [];
  }
  try {
    mkdirSync(sourcesDir, { recursive: true });
  } catch {
    return [];
  }

  const saved: string[] = [];
  for (const file of files) {
    try {
      const ext = path.extname(file.name).toLowerCase();
      if (!ALLOWED_SOURCE_EXTENSIONS.has(ext)) {
        send({
          type: "upload_status",
          id: uploadId,
          phase: "progress",
          message: `Skipped ${file.name}: unsupported file type.`,
        });
        continue;
      }

      const bytes = Buffer.from(file.dataBase64, "base64");
      if (bytes.byteLength === 0) {
        send({
          type: "upload_status",
          id: uploadId,
          phase: "progress",
          message: `Skipped ${file.name}: empty file.`,
        });
        continue;
      }
      if (bytes.byteLength > MAX_SOURCE_UPLOAD_BYTES) {
        send({
          type: "upload_status",
          id: uploadId,
          phase: "progress",
          message: `Skipped ${file.name}: file exceeds 50 MB.`,
        });
        continue;
      }

      const safeName = uniqueFileName(sourcesDir, sanitizeFileName(file.name));
      writeFileSync(path.join(sourcesDir, safeName), bytes);
      saved.push(safeName);
      send({
        type: "upload_status",
        id: uploadId,
        phase: "progress",
        message: `Saved ${safeName}.`,
        files: [...saved],
      });
    } catch (error) {
      send({
        type: "upload_status",
        id: uploadId,
        phase: "progress",
        message: `Failed to save ${file.name}: ${error instanceof Error ? error.message : "unknown error"}`,
      });
    }
  }

  return saved;
}

function uniqueFileName(directory: string, name: string): string {
  const parsed = path.parse(name);
  let candidate = name;
  let counter = 1;
  while (existsSync(path.join(directory, candidate))) {
    candidate = `${parsed.name}-${counter}${parsed.ext}`;
    counter += 1;
  }
  return candidate;
}

function sanitizeFileName(name: string): string {
  const base = name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return base || `attachment-${randomUUID().slice(0, 8)}`;
}

function parseClientEvent(
  raw: string,
  send: (event: ServerEvent) => void,
): ClientEvent | undefined {
  try {
    const event = JSON.parse(raw) as ClientEvent;

    if (!event || typeof event !== "object" || !("type" in event)) {
      send({ type: "error", message: "Invalid WebSocket event." });
      return undefined;
    }

    return event;
  } catch {
    send({ type: "error", message: "Invalid JSON sent to WebSocket bridge." });
    return undefined;
  }
}
