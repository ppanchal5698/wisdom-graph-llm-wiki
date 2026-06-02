import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import {
    registerPermissionHandler,
    unregisterPermissionHandler,
    type PermissionDecision,
    type PermissionRequest,
} from "./permission-registry";
import { vaultPaths } from "./vault";
import {
    buildVerifiedVaultManifest,
    formatVaultAuditReport,
    runVaultAudit,
} from "./vault-audit";
import type {
    ClaudeClientOptions,
    ImageAttachment,
    PermissionMode,
    ServerEvent,
    ToolEventPayload,
    TraceEventPayload,
} from "./ws-protocol";

type SendServerEvent = (event: ServerEvent) => void;
type UnknownRecord = Record<string, unknown>;
type FileSnapshot = Record<string, string>;
type VaultSnapshot = {
  pages: FileSnapshot;
  index: string | null;
  log: string | null;
};
type IngestChangeSummary = {
  vaultChanged: boolean;
  pagesChanged: boolean;
  indexChanged: boolean;
  logChanged: boolean;
};

const PERMISSION_MODES = new Set<PermissionMode>([
  "default",
  "acceptEdits",
  "plan",
  "bypassPermissions",
]);

const DEFAULT_WORKSPACE = vaultPaths.workspace;
const PAGES_DIR = vaultPaths.pages;
const SOURCES_DIR = vaultPaths.sources;
const INDEX_FILE = vaultPaths.index;
const LOG_FILE = vaultPaths.log;
const DEFAULT_CLAUDE_CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR;
const DEFAULT_OLLAMA_MODEL =
  process.env.OLLAMA_CLAUDE_MODEL ?? process.env.CLAUDE_MODEL ?? "gemma4:latest";
const CLAUDE_RULES_FILE = process.env.CLAUDE_RULES_FILE ?? "CLAUDE.md";
const DEFAULT_MAX_TURNS = readPositiveInteger(process.env.CLAUDE_MAX_TURNS, 60);
const MAX_LOOKUP_RESULTS = readPositiveInteger(process.env.CLAUDE_LOOKUP_RESULTS, 6);
/** Path to the MCP permission server launched by Claude Code for approval prompts. */
const PERMISSION_MCP_SERVER = fileURLToPath(new URL("./permission-mcp-server.ts", import.meta.url));
/** When enabled, route Claude Code tool approvals through the UI via the MCP permission server. */
const PERMISSION_PROMPT_ENABLED = (process.env.CLAUDE_PERMISSION_PROMPT ?? "off").toLowerCase() === "mcp";

type CachedFile = {
  path: string;
  mtimeMs: number;
  content: string;
};

type CachedText = {
  signature: string;
  content: string;
};

type LookupEntry = {
  path: string;
  title: string;
  type: string;
  tags: string[];
  headings: string[];
  summary: string;
  source: string;
  searchText: string;
};

const fileCache = new Map<string, CachedFile>();
const textCache = new Map<string, CachedText>();

export class ClaudeSession {
  private currentProcess: ChildProcessWithoutNullStreams | undefined;
  private closed = false;
  private running = false;
  private stopping = false;
  private sessionId: string | undefined;
  private currentRunResultSent = false;
  private currentRunRequiresVaultChanges = false;
  private vaultSnapshotBeforeRun: VaultSnapshot | undefined;
  private traceSequence = 0;
  private traceStartedAt = Date.now();
  private currentRunStartedAt = Date.now();
  private currentRunFirstTokenSent = false;
  private currentRunPromptBuildMs: number | undefined;
  private currentRunSpawnMs: number | undefined;
  private currentRunFirstTokenMs: number | undefined;
  private resumeRequestId: string | undefined;
  private readonly permissionToken = randomUUID();
  private readonly pendingPermissions = new Map<string, (decision: PermissionDecision) => void>();
  private autoPermission: PermissionDecision | undefined;
  private mcpConfigPath: string | undefined;
  private options: {
    cwd: string;
    model: string;
    permissionMode: PermissionMode;
    systemPrompt: string;
    allowedTools: string[];
    disallowedTools: string[];
  };

  constructor(private readonly send: SendServerEvent) {
    this.options = {
      cwd: DEFAULT_WORKSPACE,
      model: DEFAULT_OLLAMA_MODEL,
      permissionMode: readPermissionMode(process.env.CLAUDE_PERMISSION_MODE),
      systemPrompt: "",
      allowedTools: [],
      disallowedTools: [],
    };

    registerPermissionHandler(this.permissionToken, (request) => this.requestPermission(request));
    this.sendSessionUpdate();
  }

  async sendUserMessage(id: string, text: string, options?: ClaudeClientOptions, images?: ImageAttachment[], resumeSessionId?: string) {
    const trimmed = text.trim();

    if (!trimmed && (!images || images.length === 0)) {
      this.send({ type: "error", message: "Message cannot be empty." });
      return;
    }

    if (this.closed) {
      this.send({ type: "error", message: "Claude session is closed." });
      return;
    }

    if (this.running) {
      this.send({
        type: "error",
        message: "A Claude response is already streaming. Stop it before sending another message.",
      });
      return;
    }

    this.applyOptions(options);
    if (resumeSessionId) {
      this.sessionId = resumeSessionId;
    }
    if (shouldUseDeterministicVaultAudit(trimmed)) {
      await this.sendDeterministicVaultAudit(id);
      return;
    }
    // Short-circuit ingest when there are no new sources to process — avoids
    // spawning a Claude session at all, which is the main bottleneck.
    if (shouldIncludeIngestGuidance(trimmed) && hasIngestibleSources(SOURCES_DIR)) {
      const unprocessed = getUnprocessedSourceFiles(SOURCES_DIR, LOG_FILE);
      if (unprocessed.length === 0) {
        this.traceSequence = 0;
        this.traceStartedAt = Date.now();
        this.currentRunStartedAt = this.traceStartedAt;
        this.currentRunFirstTokenSent = false;
        this.currentRunPromptBuildMs = undefined;
        this.currentRunSpawnMs = undefined;
        this.currentRunFirstTokenMs = undefined;
        this.send({ type: "run_start", id });
        this.sendTrace("bridge", "lifecycle", "Ingest skipped", "All vault/sources files are already represented in vault/log.md.");
        this.send({
          type: "tool_event",
          name: "ingest",
          phase: "status",
          text: "All sources are already ingested — nothing to do.",
        });
        this.send({ type: "done", reason: "completed" });
        return;
      }
    }

    this.running = true;
    this.stopping = false;
    this.currentRunResultSent = false;
    this.autoPermission = undefined;
    // Only enforce vault-content-change verification when this is an ingest request AND
    // there is at least one real source document to ingest. With an empty
    // sources folder (only the placeholder README), a run that makes no page
    // changes is the correct outcome, not an error.
    this.currentRunRequiresVaultChanges =
      shouldIncludeIngestGuidance(trimmed) && hasIngestibleSources(SOURCES_DIR);
    this.vaultSnapshotBeforeRun = this.currentRunRequiresVaultChanges
      ? captureVaultSnapshot(PAGES_DIR, INDEX_FILE, LOG_FILE)
      : undefined;
    this.traceSequence = 0;
    this.traceStartedAt = Date.now();
    this.currentRunStartedAt = this.traceStartedAt;
    this.currentRunFirstTokenSent = false;
    this.currentRunPromptBuildMs = undefined;
    this.currentRunSpawnMs = undefined;
    this.currentRunFirstTokenMs = undefined;
    this.send({ type: "run_start", id });
    this.sendTrace("bridge", "lifecycle", "Run accepted", "Claude Code run accepted by the WebSocket bridge.");
    if (this.currentRunRequiresVaultChanges) {
      this.sendTrace(
        "bridge",
        "status",
        "Ingest verification enabled",
        "The bridge will verify vault pages, index, or log changed before accepting the ingest as successful.",
      );
    }
    this.startOllamaRun(trimmed, images);
  }

  updateOptions(options?: ClaudeClientOptions) {
    this.applyOptions(options);
    this.sendSessionUpdate();
  }

  stop(reason = "Stopped by user.") {
    if (!this.currentProcess) {
      return;
    }

    this.stopping = true;
    this.currentProcess.kill();
    this.running = false;
    this.clearRunVerification();
    this.rejectPendingPermissions("Run stopped.");
    this.send({ type: "tool_event", name: "stop", phase: "status", text: reason });
    this.sendTrace("bridge", "lifecycle", "Stop requested", reason);
  }

  reset() {
    this.currentProcess?.kill();
    this.currentProcess = undefined;
    this.running = false;
    this.stopping = false;
    this.sessionId = undefined;
    this.autoPermission = undefined;
    this.clearRunVerification();
    this.rejectPendingPermissions("Session reset.");
    this.sendTrace("bridge", "lifecycle", "Session reset", "Conversation state was reset from the UI.");
    this.send({ type: "done", reason: "reset" });
    this.sendSessionUpdate();
  }

  close() {
    this.closed = true;
    this.running = false;
    this.currentProcess?.kill();
    this.clearRunVerification();
    this.rejectPendingPermissions("Session closed.");
    unregisterPermissionHandler(this.permissionToken);
  }

  /**
   * Resolve a pending permission request from a UI decision.
   */
  resolvePermission(requestId: string, decision: "allow" | "deny", always?: boolean) {
    const resolve = this.pendingPermissions.get(requestId);
    if (!resolve) {
      return;
    }
    this.pendingPermissions.delete(requestId);
    const result: PermissionDecision =
      decision === "allow"
        ? { behavior: "allow" }
        : { behavior: "deny", message: "Denied by user." };
    if (always) {
      this.autoPermission = result;
    }
    resolve(result);
  }

  private requestPermission(request: PermissionRequest): Promise<PermissionDecision> {
    if (this.autoPermission) {
      return Promise.resolve(this.autoPermission);
    }
    if (this.closed || !this.running) {
      return Promise.resolve({ behavior: "deny", message: "No active run." });
    }
    const requestId = randomUUID();
    return new Promise<PermissionDecision>((resolve) => {
      this.pendingPermissions.set(requestId, resolve);
      this.sendTrace(
        "bridge",
        "status",
        "Permission requested",
        `Claude Code requested approval to use ${request.tool}.`,
      );
      this.send({
        type: "permission_request",
        requestId,
        tool: request.tool,
        input: request.input,
      });
    });
  }

  private rejectPendingPermissions(reason: string) {
    for (const resolve of this.pendingPermissions.values()) {
      resolve({ behavior: "deny", message: reason });
    }
    this.pendingPermissions.clear();
  }

  private clearRunVerification() {
    this.currentRunRequiresVaultChanges = false;
    this.vaultSnapshotBeforeRun = undefined;
  }

  private async sendDeterministicVaultAudit(id: string) {
    this.running = true;
    this.stopping = false;
    this.currentRunResultSent = false;
    this.currentRunRequiresVaultChanges = false;
    this.vaultSnapshotBeforeRun = undefined;
    this.traceSequence = 0;
    this.traceStartedAt = Date.now();
    this.currentRunStartedAt = this.traceStartedAt;
    this.currentRunFirstTokenSent = false;
    this.currentRunPromptBuildMs = 0;
    this.currentRunSpawnMs = 0;
    this.currentRunFirstTokenMs = 0;
    this.send({ type: "run_start", id });
    this.sendTrace(
      "bridge",
      "lifecycle",
      "Deterministic vault audit started",
      "Running local vault lint checks before invoking Claude.",
    );

    try {
      const report = await runVaultAudit();
      const text = formatVaultAuditReport(report);
      const manifest = buildVerifiedVaultManifest(report);
      this.sendTrace(
        "bridge",
        "status",
        "Verified vault manifest",
        `Verified ${report.pages.length} pages and ${report.sources.length} source files.`,
        manifest,
      );
      this.sendTrace(
        "bridge",
        report.findings.length > 0 ? "result" : "status",
        "Deterministic audit completed",
        `Found ${report.findings.length} deterministic issue(s) in ${report.durationMs}ms.`,
        `critical=${report.stats.critical}; medium=${report.stats.medium}; minor=${report.stats.minor}`,
      );
      this.send({ type: "assistant_message", text });
      this.send({
        type: "result",
        subtype: "success",
        result: text,
        durationMs: report.durationMs,
        turns: 0,
        costUsd: 0,
        stopReason: "deterministic_audit",
        latency: {
          deterministicAuditMs: report.durationMs,
          totalBridgeMs: Date.now() - this.currentRunStartedAt,
        },
      });
      this.send({ type: "done", reason: "completed" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Vault audit failed.";
      this.sendTrace("bridge", "error", "Deterministic audit failed", message);
      this.send({ type: "error", message });
      this.send({ type: "done", reason: "error" });
    } finally {
      this.running = false;
      this.currentRunResultSent = true;
      this.clearRunVerification();
    }
  }

  private analyzeIngestChangesDuringRun(): IngestChangeSummary {
    if (!this.currentRunRequiresVaultChanges || !this.vaultSnapshotBeforeRun) {
      return {
        vaultChanged: true,
        pagesChanged: true,
        indexChanged: true,
        logChanged: true,
      };
    }

    const after = captureVaultSnapshot(PAGES_DIR, INDEX_FILE, LOG_FILE);
    const pagesChanged = !snapshotsMatch(this.vaultSnapshotBeforeRun.pages, after.pages);
    const indexChanged = this.vaultSnapshotBeforeRun.index !== after.index;
    const logChanged = this.vaultSnapshotBeforeRun.log !== after.log;

    return {
      vaultChanged: pagesChanged || indexChanged || logChanged,
      pagesChanged,
      indexChanged,
      logChanged,
    };
  }

  private applyOptions(options?: ClaudeClientOptions) {
    if (!options) {
      return;
    }

    if (typeof options.model === "string") {
      this.options.model = options.model.trim();
    }

    if (options.permissionMode && PERMISSION_MODES.has(options.permissionMode)) {
      this.options.permissionMode = options.permissionMode;
    }

    if (typeof options.systemPrompt === "string") {
      this.options.systemPrompt = options.systemPrompt.trim();
    }

    if (Array.isArray(options.allowedTools)) {
      this.options.allowedTools = options.allowedTools.filter((tool) => typeof tool === "string");
    }

    if (Array.isArray(options.disallowedTools)) {
      this.options.disallowedTools = options.disallowedTools.filter((tool) => typeof tool === "string");
    }
  }

  private resolveDisallowedTools(prompt: string): string[] {
    const base = ["AskUserQuestion"];
    const vaultMaintenanceBlocked = [
      "Workflow",
      "Task",
      "TaskCreate",
      "TaskWrite",
      "ExitPlanMode",
      "Subagent",
    ];
    if (shouldIncludeLintGuidance(prompt) || shouldIncludeIngestGuidance(prompt)) {
      base.push(...vaultMaintenanceBlocked);
    }
    const merged = new Set([...base, ...this.options.disallowedTools]);
    return Array.from(merged);
  }

  /**
   * When the MCP permission prompt is enabled and the bridge exposes an
   * internal URL, write an MCP config and append the flags that route tool
   * approvals through the UI. Returns env vars for the spawned process.
   */
  private maybeConfigurePermissionPrompt(claudeArgs: string[]): Record<string, string> {
    const bridgeUrl = process.env.BRIDGE_INTERNAL_URL;
    if (!PERMISSION_PROMPT_ENABLED || !bridgeUrl) {
      return {};
    }

    try {
      const dir = mkdtempSync(path.join(os.tmpdir(), "llm-wiki-mcp-"));
      const configPath = path.join(dir, "mcp.json");
      const config = {
        mcpServers: {
          bridge_perms: {
            command: process.execPath,
            args: ["--import", "tsx", PERMISSION_MCP_SERVER],
            env: {
              BRIDGE_PERMISSION_URL: bridgeUrl,
              BRIDGE_PERMISSION_TOKEN: this.permissionToken,
            },
          },
        },
      };
      writeFileSync(configPath, JSON.stringify(config, null, 2), "utf8");
      this.mcpConfigPath = configPath;
      claudeArgs.push(
        "--mcp-config",
        configPath,
        "--permission-prompt-tool",
        "mcp__bridge_perms__approve",
      );
    } catch (error) {
      this.sendTrace(
        "bridge",
        "error",
        "Permission prompt disabled",
        error instanceof Error ? error.message : "Failed to configure MCP permission server.",
      );
    }

    return {};
  }

  private startOllamaRun(prompt: string, images?: ImageAttachment[]) {
    const promptBuildStartedAt = Date.now();
    const promptWithWorkspaceRules = withWorkspaceRules(prompt, this.options.cwd, images);
    const promptBuildMs = Date.now() - promptBuildStartedAt;
    this.currentRunPromptBuildMs = promptBuildMs;
    const model = this.options.model || DEFAULT_OLLAMA_MODEL;
    const disallowed = this.resolveDisallowedTools(prompt);
    const claudeArgs = [
      "-p",
      promptWithWorkspaceRules,
      "--output-format",
      "stream-json",
      "--verbose",
      "--include-partial-messages",
      "--permission-mode",
      this.options.permissionMode,
      "--max-turns",
      String(DEFAULT_MAX_TURNS),
    ];

    if (disallowed.length > 0) {
      claudeArgs.push("--disallowedTools", disallowed.join(","));
    }

    if (this.options.allowedTools.length > 0) {
      claudeArgs.push("--allowedTools", this.options.allowedTools.join(","));
    }

    if (this.options.systemPrompt) {
      claudeArgs.push("--append-system-prompt", this.options.systemPrompt);
    }

    const permissionEnv = this.maybeConfigurePermissionPrompt(claudeArgs);

    const isResuming = Boolean(this.sessionId);
    if (this.sessionId) {
      claudeArgs.push("--resume", this.sessionId);
    }

    const args = ["launch", "claude", "--model", model, "--", ...claudeArgs];

    const env: NodeJS.ProcessEnv = { ...process.env, ...permissionEnv };
    if (DEFAULT_CLAUDE_CONFIG_DIR) {
      env.CLAUDE_CONFIG_DIR = DEFAULT_CLAUDE_CONFIG_DIR;
    }

    const spawnStartedAt = Date.now();
    const child = spawn("ollama", args, {
      cwd: this.options.cwd,
      env,
      windowsHide: true,
    });
    let completed = false;
    const stdout = readline.createInterface({ input: child.stdout });
    const stderr = readline.createInterface({ input: child.stderr });

    this.currentProcess = child;
    child.stdin.end();
    this.sendTrace(
      "bridge",
      "lifecycle",
      "Started Claude Code process",
      `Running model ${model}${isResuming ? " with session resume" : ""}.`,
      `Command: ollama ${args.join(" ")}`,
    );
    this.sendTrace(
      "bridge",
      "status",
      "Prompt prepared",
      `Built Claude prompt in ${promptBuildMs}ms.`,
      `Prompt size: ${promptWithWorkspaceRules.length.toLocaleString()} chars; max turns: ${DEFAULT_MAX_TURNS}`,
    );
    this.send({
      type: "tool_event",
      name: "ollama",
      phase: "status",
      text: `Running ${model}`,
    });
    this.send({
      type: "session",
      cwd: this.options.cwd,
      model,
      permissionMode: this.options.permissionMode,
    });

    child.on("spawn", () => {
      this.currentRunSpawnMs = Date.now() - spawnStartedAt;
      this.sendTrace(
        "bridge",
        "lifecycle",
        "Process spawned",
        `Ollama process spawned in ${this.currentRunSpawnMs}ms.`,
      );
    });

    stdout.on("line", (line) => {
      this.handleOllamaLine(line);
    });

    stderr.on("line", (line) => {
      const text = line.trim();

      if (text) {
        this.sendTrace("stderr", "status", "Terminal status", text);
        this.send({ type: "tool_event", name: "ollama", phase: "status", text });
      }
    });

    child.on("error", (error) => {
      completed = true;
      this.currentProcess = undefined;
      this.running = false;
      this.clearRunVerification();
      this.rejectPendingPermissions("Process error.");
      this.sendTrace("bridge", "error", "Process error", error.message);
      this.send({ type: "error", message: error.message });
      this.send({ type: "done", reason: "error" });
    });

    child.on("close", (code) => {
      stdout.close();
      stderr.close();

      if (this.currentProcess === child) {
        this.currentProcess = undefined;
      }

      this.running = false;
      this.rejectPendingPermissions("Run finished.");

      if (completed) {
        return;
      }

      if (this.stopping) {
        this.stopping = false;
        this.clearRunVerification();
        this.sendTrace(
          "bridge",
          "lifecycle",
          "Process stopped",
          "Claude Code process was stopped by request.",
          `Elapsed: ${Date.now() - this.currentRunStartedAt}ms`,
        );
        this.send({ type: "done", reason: "stopped" });
        return;
      }

      if (code && code !== 0) {
        this.sendTrace(
          "bridge",
          "error",
          "Process exited with error",
          `Ollama Claude exited with code ${code}.`,
          `Elapsed: ${Date.now() - this.currentRunStartedAt}ms`,
        );
        this.clearRunVerification();
        this.send({
          type: "error",
          message: `Ollama Claude exited with code ${code}.`,
        });
        this.send({ type: "done", reason: "error" });
        return;
      }

      if (!this.currentRunResultSent) {
        const changes = this.analyzeIngestChangesDuringRun();
        if (!changes.vaultChanged) {
          this.sendTrace(
            "bridge",
            "error",
            "Ingest made no vault changes",
            "No vault pages, index, or log entries changed during this ingest run.",
          );
          this.send({
            type: "error",
            message:
              "Ingest finished without modifying vault/pages, vault/index.md, or vault/log.md.",
          });
          this.send({ type: "done", reason: "error" });
        } else {
          if (!changes.pagesChanged) {
            this.sendTrace(
              "bridge",
              "status",
              "Ingest completed without page updates",
              "Ingest updated vault/index.md or vault/log.md but did not modify vault/pages.",
            );
          }
          this.sendTrace(
            "bridge",
            "lifecycle",
            "Process completed",
            "Claude Code process closed after streaming output.",
            `Elapsed: ${Date.now() - this.currentRunStartedAt}ms`,
          );
          this.send({ type: "done", reason: "completed" });
        }
        this.clearRunVerification();
      }
    });
  }

  private handleOllamaLine(line: string) {
    const trimmed = line.trim();

    if (!trimmed) {
      return;
    }

    try {
      const parsed = JSON.parse(trimmed) as UnknownRecord;
      this.handleMessage(parsed);
    } catch {
      this.sendTrace("stdout", "status", "Terminal output", trimmed);
      this.send({
        type: "tool_event",
        name: "ollama",
        phase: "status",
        text: trimmed,
      });
    }
  }

  private handleMessage(sdkMessage: UnknownRecord) {
    if (sdkMessage.type === "system") {
      this.handleSystemMessage(sdkMessage);
      return;
    }

    if (sdkMessage.type === "stream_event") {
      this.handleStreamEvent(sdkMessage.event);
      return;
    }

    if (sdkMessage.type === "assistant") {
      this.handleAssistantMessage(sdkMessage);
      return;
    }

    if (sdkMessage.type === "result") {
      this.handleResultMessage(sdkMessage);
      return;
    }

    if (sdkMessage.type === "status") {
      return;
    }
  }

  private handleSystemMessage(message: UnknownRecord) {
    if (message.subtype !== "init") {
      return;
    }

    this.sessionId = getString(message.session_id) ?? this.sessionId;
    this.sendTrace(
      "stdout",
      "system",
      "Session initialized",
      `Session ${this.sessionId ?? "pending"} initialized.`,
      `Workspace: ${getString(message.cwd) ?? this.options.cwd}`,
    );
    this.send({
      type: "session",
      sessionId: this.sessionId,
      cwd: getString(message.cwd),
      model: getString(message.model),
      permissionMode: getString(message.permissionMode),
      tools: Array.isArray(message.tools)
        ? message.tools.filter((tool): tool is string => typeof tool === "string")
        : undefined,
    });
  }

  private handleStreamEvent(event: unknown) {
    const text = extractTextDelta(event);

    if (text) {
      if (!this.currentRunFirstTokenSent) {
        this.currentRunFirstTokenSent = true;
        this.currentRunFirstTokenMs = Date.now() - this.currentRunStartedAt;
        this.sendTrace(
          "bridge",
          "status",
          "First token received",
          `First response token arrived after ${this.currentRunFirstTokenMs}ms.`,
        );
      }
      this.send({ type: "text_delta", text });
      return;
    }

    const thinking = extractThinkingDelta(event);

    if (thinking) {
      this.send({ type: "thinking_delta", text: thinking });
      return;
    }

    const toolEvent = extractToolEvent(event);

    if (toolEvent) {
      const trace = summarizeToolEvent(toolEvent);
      if (trace) {
        this.sendTrace("stdout", trace.kind, trace.title, trace.text, trace.detail);
      }
      this.send({ type: "tool_event", ...toolEvent });
    }
  }

  private handleAssistantMessage(message: UnknownRecord) {
    const responseText = textFromContent(getRecord(message.message)?.content);

    if (responseText) {
      if (!this.currentRunFirstTokenSent) {
        this.currentRunFirstTokenSent = true;
        this.currentRunFirstTokenMs = Date.now() - this.currentRunStartedAt;
        this.sendTrace(
          "bridge",
          "status",
          "First response received",
          `First assistant message arrived after ${this.currentRunFirstTokenMs}ms.`,
        );
      }
      this.send({ type: "assistant_message", text: responseText });
    }

    const content = getRecord(message.message)?.content;

    if (!Array.isArray(content)) {
      return;
    }

    for (const block of content) {
      const item = getRecord(block);

      if (item?.type === "tool_use") {
        const name = getString(item.name) ?? "tool_use";
        const trace = summarizeToolEvent({
          name,
          phase: "complete",
          input: item.input,
        });
        if (trace) {
          this.sendTrace("stdout", trace.kind, trace.title, trace.text, trace.detail);
        }
        this.send({
          type: "tool_event",
          name,
          phase: "complete",
          input: item.input,
        });
      }
    }
  }

  private handleResultMessage(message: UnknownRecord) {
    const subtype = getString(message.subtype) ?? "unknown";
    const isSuccess = subtype === "success";
    const changes = isSuccess
      ? this.analyzeIngestChangesDuringRun()
      : {
          vaultChanged: true,
          pagesChanged: true,
          indexChanged: true,
          logChanged: true,
        };
    const missingVaultChanges = isSuccess && !changes.vaultChanged;
    const finalSubtype = missingVaultChanges ? "error" : subtype;
    const finalSuccess = isSuccess && !missingVaultChanges;

    this.sessionId = getString(message.session_id) ?? this.sessionId;
    this.running = false;
    this.currentRunResultSent = true;
    if (missingVaultChanges) {
      this.sendTrace(
        "bridge",
        "error",
        "Ingest made no vault changes",
        "No vault pages, index, or log entries changed during this ingest run.",
      );
      this.send({
        type: "error",
        message:
          "Ingest finished without modifying vault/pages, vault/index.md, or vault/log.md.",
      });
    }
    if (isSuccess && changes.vaultChanged && !changes.pagesChanged) {
      this.sendTrace(
        "bridge",
        "status",
        "Ingest completed without page updates",
        "Ingest updated vault/index.md or vault/log.md but did not modify vault/pages.",
      );
    }
    this.sendTrace(
      "stdout",
      finalSuccess ? "result" : "error",
      `Result: ${finalSubtype}`,
      missingVaultChanges
        ? "Ingest finished without modifying vault/pages, vault/index.md, or vault/log.md."
        : getString(message.result) ?? getString(message.stop_reason) ?? subtype,
      `Turns: ${getNumber(message.num_turns) ?? "unknown"}; cost: ${getNumber(message.total_cost_usd) ?? "unknown"}; bridge elapsed: ${Date.now() - this.currentRunStartedAt}ms`,
    );
    this.send({
      type: "result",
      subtype: finalSubtype,
      result: missingVaultChanges
        ? "Ingest finished without modifying vault/pages, vault/index.md, or vault/log.md."
        : getString(message.result),
      errors: Array.isArray(message.errors)
        ? message.errors.filter((error): error is string => typeof error === "string")
        : undefined,
      durationMs: getNumber(message.duration_ms),
      turns: getNumber(message.num_turns),
      costUsd: getNumber(message.total_cost_usd),
      stopReason: getString(message.stop_reason) ?? null,
      latency: {
        promptBuildMs: this.currentRunPromptBuildMs,
        spawnMs: this.currentRunSpawnMs,
        firstTokenMs: this.currentRunFirstTokenMs,
        totalBridgeMs: Date.now() - this.currentRunStartedAt,
      },
    });
    this.send({ type: "done", reason: finalSuccess ? "completed" : "error" });
    this.clearRunVerification();
  }

  private sendSessionUpdate() {
    this.send({
      type: "session",
      cwd: this.options.cwd,
      model: this.options.model || DEFAULT_OLLAMA_MODEL,
      permissionMode: this.options.permissionMode,
    });
  }

  private sendTrace(
    source: TraceEventPayload["source"],
    kind: TraceEventPayload["kind"],
    title: string,
    text?: string,
    detail?: string,
  ) {
    this.traceSequence += 1;
    this.send({
      type: "trace_event",
      sequence: this.traceSequence,
      timestamp: new Date().toISOString(),
      elapsedMs: Date.now() - this.traceStartedAt,
      source,
      kind,
      title,
      text,
      detail,
    });
  }
}

function readPermissionMode(value: string | undefined): PermissionMode {
  return value && PERMISSION_MODES.has(value as PermissionMode)
    ? (value as PermissionMode)
    : "default";
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function withWorkspaceRules(prompt: string, cwd: string, images?: ImageAttachment[]) {
  const rulesPath = path.resolve(cwd, CLAUDE_RULES_FILE);
  const rules = readClaudeRules(rulesPath);
  const sourceInventory = shouldIncludeSourceInventory(prompt)
    ? readSourceInventory(SOURCES_DIR)
    : "";
  const vaultLookup = shouldIncludeVaultLookup(prompt)
    ? buildVaultLookupContext(prompt)
    : "";
  const ingestGuidance = shouldIncludeIngestGuidance(prompt)
    ? buildIngestGuidance()
    : "";
  const lintGuidance = shouldIncludeLintGuidance(prompt)
    ? buildLintGuidance()
    : "";
  const verifiedManifest = shouldIncludeLintGuidance(prompt)
    ? buildVerifiedVaultManifestContext()
    : "";

  const imageNote =
    images && images.length > 0
      ? `The user attached ${images.length} image(s): ${images.map((image) => image.name).join(", ")}. They were saved under vault/attachments/. Read them with the Read tool when relevant.`
      : "";

  if (!rules) {
    return prompt;
  }

  const sections = [
    "You are Claude Code operating inside this workspace.",
    "You must follow the workspace CLAUDE.md instructions exactly for every request.",
    "If the user's request conflicts with CLAUDE.md, follow CLAUDE.md and explain the constraint.",
    "Before answering vault questions, ingesting sources, editing pages, or auditing the vault, apply the relevant workflow from CLAUDE.md.",
    "When the user says they uploaded or added a source document without naming it, inspect/use the vault/sources inventory below. If there is exactly one plausible source, proceed with that source instead of asking for the path. Ask only when multiple sources are genuinely ambiguous.",
    "Paths listed in <vault_source_inventory> are workspace-relative and start with vault/.",
    "",
    "<CLAUDE.md>",
    rules,
    "</CLAUDE.md>",
  ];

  if (sourceInventory) {
    sections.push(
      "",
      "<vault_source_inventory>",
      sourceInventory,
      "</vault_source_inventory>",
    );
  }

  if (vaultLookup) {
    sections.push(
      "",
      "<fast_vault_lookup>",
      vaultLookup,
      "</fast_vault_lookup>",
    );
  }

  if (imageNote) {
    sections.push("", imageNote);
  }

  if (ingestGuidance) {
    sections.push(
      "",
      "<ingest_coverage_requirements>",
      ingestGuidance,
      "</ingest_coverage_requirements>",
    );
  }

  if (lintGuidance) {
    sections.push(
      "",
      "<lint_audit_requirements>",
      lintGuidance,
      "</lint_audit_requirements>",
    );
  }

  if (verifiedManifest) {
    sections.push(
      "",
      "<verified_vault_manifest>",
      verifiedManifest,
      "</verified_vault_manifest>",
    );
  }

  sections.push(
    "",
    "<user_request>",
    prompt,
    "</user_request>",
  );

  return sections.join("\n");
}

function readClaudeRules(rulesPath: string) {
  const cached = readCachedFile(rulesPath);
  if (cached !== undefined) {
    return cached.trim();
  }
  return "";
}

function readCachedFile(filePath: string): string | undefined {
  try {
    const stats = statSync(filePath);
    const cached = fileCache.get(filePath);
    if (cached && cached.mtimeMs === stats.mtimeMs) {
      return cached.content;
    }
    const content = readFileSync(filePath, "utf8");
    fileCache.set(filePath, { path: filePath, mtimeMs: stats.mtimeMs, content });
    return content;
  } catch {
    fileCache.delete(filePath);
    return undefined;
  }
}

function shouldIncludeSourceInventory(prompt: string) {
  return /\b(ingest|uploaded|upload|document|documents|source|sources|new sources|uploaded documents|lint|audit|re-lint|validate vault|check vault|knowledge base|vault|wiki|page|pages)\b/i.test(prompt);
}

function shouldIncludeVaultLookup(prompt: string) {
  return /\b(what|where|which|explain|summari[sz]e|lookup|search|find|query|knowledge|vault|wiki|page|pages|source|sources|rag|qdrant|embedding|semantic|document|documents)\b/i.test(prompt);
}

function shouldIncludeIngestGuidance(prompt: string) {
  return /\b(ingest|uploaded|upload|new source|new sources|source document|source documents|uploaded document|uploaded documents|sources\/|PRD|requirements document)\b/i.test(prompt);
}

function shouldIncludeLintGuidance(prompt: string) {
  return /\b(lint|audit|re-lint|relint|validate vault|check vault|validate wiki|check wiki|check knowledge|validate knowledge|audit knowledge)\b/i.test(prompt);
}

function shouldUseDeterministicVaultAudit(prompt: string) {
  return shouldIncludeLintGuidance(prompt) || /\b(list contradictions|contradictions|broken links|orphan pages|missing citations)\b/i.test(prompt);
}

function buildIngestGuidance() {
  return [
    "This is an execution request. The user already confirmed by pressing the ingest button.",
    "Do not ask whether to proceed. Do not say a workflow/script/plan is required. Do not stop after describing an approach.",
    "Do not create or run workflow scripts for ingestion. Do not use Workflow, Task, TaskCreate, or subagents for ingestion.",
    "Use direct Read/Glob/Grep/Edit/Write-style file operations over vault/sources and vault/pages and continue until the ingest is complete or genuinely impossible.",
    "For source ingestion, preserve all decision-relevant information, not only the most obvious architecture topics.",
    "For one-click ingest requests, inspect vault/sources, vault/index.md, and vault/log.md to identify new or incompletely represented sources.",
    "If vault/sources contains no ingestible documents (only placeholder or README files), do not treat this as a failure: clearly tell the user there are no new sources to ingest and stop without editing pages.",
    "If there is a clear set of new or incomplete sources, proceed through them without asking for another confirmation.",
    "When many sources exist, work in a sensible order and connect related facts to existing pages instead of creating duplicate topic pages.",
    "Every page in vault/pages must start with valid YAML frontmatter and connect to related pages with [[wiki-links]].",
    "During ingest, extract stable source-derived tags for major topics, entities, capabilities, constraints, and likely query terms.",
    "Create or update tag node pages under vault/pages/nodes/tags/ using filenames like tag-vector-search.md and frontmatter type: tag.",
    "Each tag node must cite the source files it draws from, list connected pages with source-backed reasons, and link related tag nodes using [[tag-...]] wiki-links.",
    "Generated or updated source, concept, entity, and synthesis pages should link to their most relevant tag nodes with [[tag-...]] so the graph can connect page-to-tag-to-page.",
    "Before writing pages, build a structured extraction with these fields when present:",
    "- metadata: title, version, date, status, owner/preparer, source filename",
    "- source type, core claims, entities, decisions, constraints, evidence, assumptions, open questions",
    "- executiveSummary and problemStatement",
    "- goals and successMetrics with exact targets",
    "- stakeholders and responsibilities",
    "- architecture, service boundaries, integrations, deployment model",
    "- technologyStack and tool choices",
    "- featureRequirements grouped by functional area",
    "- apiEndpoints, protocols, streaming behavior, and auth boundaries",
    "- dataModels, schemas, identifiers, and persistence ownership",
    "- nfrs: performance, scalability, security, privacy, reliability, portability, storage",
    "- operations: health checks, metrics, migrations, deployment notes",
    "- outOfScope, risks, mitigations, assumptions, openQuestions, timeline",
    "The source summary page must include a Coverage map table from source sections to vault pages.",
    "If a source section is missing from the vault, explicitly flag it before claiming ingestion is complete.",
    "Every factual claim in generated pages must cite the source file, e.g. (source: filename.ext).",
    "After content changes, update vault/index.md, including any new tag nodes, and append an entry to vault/log.md.",
    "To append to vault/log.md: Read its current content first, then Write the complete file back with your new entry added at the end. Never call Write on vault/log.md without reading it first.",
    "To update vault/index.md: Read its current content first, then Write the complete file back with your changes. Never call Write on vault/index.md without reading it first.",
    "Do not invent details. Mark unsupported interpretations as needs verification.",
  ].join("\n");
}

function buildLintGuidance() {
  return [
    "This is a vault lint/audit execution request, not a planning request.",
    "Do not create a plan file. Do not use Exit Plan Mode. Do not use a Workflow tool. Do not write a workflow or audit script. Do not ask for approval unless the user explicitly asks for a plan.",
    "All vault file paths start with vault/: use vault/sources/, vault/pages/, vault/index.md, vault/log.md.",
    "Use direct file reads and searches over vault/sources and vault/pages to gather evidence.",
    "Read source files needed for the audit.",
    "Read vault/index.md and every relevant page before forming findings.",
    "Compare major source headings against vault coverage.",
    "Check citations, page frontmatter/format, index links, [[wiki-links]], related-page links, unsupported claims, contradictions, orphan pages, and stale generated content.",
    "Use the verified vault manifest and deterministic audit context injected by the bridge as authoritative for file existence and link resolution.",
    "Return numbered findings ordered by severity with affected page names and suggested fixes.",
    "If there are no findings, say that clearly and list any residual risks.",
  ].join("\n");
}

function isIngestibleSourceFile(file: string) {
  const base = path.basename(file).toLowerCase();
  return base !== "readme.md" && !base.startsWith(".");
}

function hasIngestibleSources(sourcesPath: string) {
  try {
    return listFiles(sourcesPath).some(isIngestibleSourceFile);
  } catch {
    return false;
  }
}

/**
 * Parse vault/log.md for all source filenames that have already been ingested.
 * Looks for `(source: filename.ext)` patterns in log entries.
 */
function getIngestedSourceFilenames(logPath: string): Set<string> {
  try {
    const log = readFileSync(logPath, "utf8");
    const matches = log.matchAll(/\(source:\s*([^)]+)\)/gi);
    return new Set(Array.from(matches, (m) => m[1].trim().toLowerCase()));
  } catch {
    return new Set();
  }
}

/**
 * Returns the list of source files that have NOT yet been ingested (not
 * present in vault/log.md as `(source: ...)` entries).
 */
function getUnprocessedSourceFiles(sourcesPath: string, logPath: string): string[] {
  const ingested = getIngestedSourceFilenames(logPath);
  try {
    return listFiles(sourcesPath)
      .filter(isIngestibleSourceFile)
      .filter((file) => !ingested.has(path.basename(file).toLowerCase()));
  } catch {
    return [];
  }
}

function readSourceInventory(sourcesPath: string) {
  const signature = `sources:${directorySignature(sourcesPath)}|log:${singleFileSignature(LOG_FILE)}`;
  const cached = textCache.get("sourceInventory");
  if (cached?.signature === signature) {
    return cached.content;
  }

  const ingested = getIngestedSourceFilenames(LOG_FILE);
  try {
    const content = listFiles(sourcesPath)
      .filter(isIngestibleSourceFile)
      .map((file) => {
        const stats = statSync(path.join(sourcesPath, file));
        const isNew = !ingested.has(path.basename(file).toLowerCase());
        const tag = isNew ? "[NEW — ingest this]" : "[already ingested — skip]";
        return `- vault/sources/${file.replace(/\\/g, "/")} (${stats.size} bytes, modified ${stats.mtime.toISOString()}) ${tag}`;
      })
      .join("\n");
    textCache.set("sourceInventory", { signature, content });
    return content;
  } catch {
    return "";
  }
}

function buildVaultLookupContext(prompt: string) {
  const terms = tokenizeForLookup(prompt);
  if (terms.length === 0) {
    return "";
  }

  const signature = [
    `pages:${directorySignature(PAGES_DIR)}`,
    `sources:${directorySignature(SOURCES_DIR)}`,
    `index:${singleFileSignature(INDEX_FILE)}`,
  ].join("|");
  const cacheKey = `vaultLookup:${terms.join(",")}`;
  const cached = textCache.get(cacheKey);
  if (cached?.signature === signature) {
    return cached.content;
  }

  const entries = buildLookupEntries();
  const scored = entries
    .map((entry) => ({ entry, score: scoreLookupEntry(entry, terms) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_LOOKUP_RESULTS)
    .map(({ entry, score }) => formatLookupEntry(entry, score));

  const content = scored.length > 0
    ? [
        "Likely relevant vault pages/sources selected by local lexical lookup. Read these files before broader scanning when they fit the user request:",
        ...scored,
      ].join("\n")
    : "";
  textCache.set(cacheKey, { signature, content });
  return content;
}

function buildVerifiedVaultManifestContext() {
  const pages = buildLookupEntries()
    .filter((entry) => entry.path.startsWith("vault/pages/"))
    .sort((a, b) => a.path.localeCompare(b.path));
  const sources = buildLookupEntries()
    .filter((entry) => entry.path.startsWith("vault/sources/"))
    .sort((a, b) => a.path.localeCompare(b.path));

  return [
    `Verified pages (${pages.length}):`,
    ...pages.map((page) => `- ${page.path} slug=${path.basename(page.path, ".md")} title="${page.title}" type=${page.type}`),
    "",
    `Verified sources (${sources.length}):`,
    ...(sources.length > 0 ? sources.map((source) => `- ${source.path}`) : ["- none"]),
  ].join("\n");
}

function buildLookupEntries(): LookupEntry[] {
  const entries: LookupEntry[] = [];

  try {
    for (const file of listFiles(PAGES_DIR).filter((item) => item.toLowerCase().endsWith(".md"))) {
      const absolute = path.join(PAGES_DIR, file);
      const content = readCachedFile(absolute) ?? "";
      const title = extractFrontmatterValue(content, "title") ?? path.basename(file, ".md");
      const type = extractFrontmatterValue(content, "type") ?? "page";
      const tags = extractFrontmatterList(content, "tags");
      const headings = extractHeadings(content).slice(0, 8);
      const summary = extractSummary(content);
      const source = extractFrontmatterList(content, "sources").join(", ");
      entries.push({
        path: `vault/pages/${file.replace(/\\/g, "/")}`,
        title,
        type,
        tags,
        headings,
        summary,
        source,
        searchText: [file, title, type, tags.join(" "), headings.join(" "), summary, source].join(" ").toLowerCase(),
      });
    }
  } catch {
    // Empty or missing vault pages should not block chat startup.
  }

  try {
    for (const file of listFiles(SOURCES_DIR).filter(isIngestibleSourceFile)) {
      entries.push({
        path: `vault/sources/${file.replace(/\\/g, "/")}`,
        title: path.basename(file),
        type: "source",
        tags: [],
        headings: [],
        summary: "",
        source: path.basename(file),
        searchText: file.toLowerCase(),
      });
    }
  } catch {
    // Missing sources directory is valid for a fresh vault.
  }

  return entries;
}

function tokenizeForLookup(text: string): string[] {
  const stop = new Set([
    "about",
    "also",
    "based",
    "code",
    "data",
    "does",
    "find",
    "from",
    "have",
    "into",
    "more",
    "need",
    "this",
    "that",
    "than",
    "the",
    "with",
    "what",
    "when",
    "where",
    "which",
    "will",
    "your",
  ]);
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9-]+/)
        .map((term) => term.trim())
        .filter((term) => term.length >= 3 && !stop.has(term)),
    ),
  ).slice(0, 24);
}

function scoreLookupEntry(entry: LookupEntry, terms: string[]) {
  let score = 0;
  const title = entry.title.toLowerCase();
  const pathText = entry.path.toLowerCase();
  for (const term of terms) {
    if (title.includes(term)) score += 8;
    if (entry.tags.some((tag) => tag.toLowerCase().includes(term))) score += 6;
    if (entry.headings.some((heading) => heading.toLowerCase().includes(term))) score += 4;
    if (pathText.includes(term)) score += 3;
    if (entry.searchText.includes(term)) score += 1;
  }
  return score;
}

function formatLookupEntry(entry: LookupEntry, score: number) {
  const bits = [
    `- ${entry.path}`,
    `title="${entry.title}"`,
    `type=${entry.type}`,
    `score=${score}`,
  ];
  if (entry.tags.length > 0) bits.push(`tags=${entry.tags.join(",")}`);
  if (entry.source) bits.push(`sources=${entry.source}`);
  if (entry.summary) bits.push(`summary=${truncateText(entry.summary, 180)}`);
  if (entry.headings.length > 0) bits.push(`headings=${entry.headings.slice(0, 5).join(" | ")}`);
  return bits.join(" ");
}

function extractFrontmatterValue(content: string, key: string): string | undefined {
  const match = new RegExp(`^${key}:\\s*(.+)$`, "m").exec(content);
  return match?.[1]?.trim().replace(/^["']|["']$/g, "");
}

function extractFrontmatterList(content: string, key: string): string[] {
  const match = new RegExp(`^${key}:\\s*\\[([^\\]]*)\\]`, "m").exec(content);
  if (!match) {
    return [];
  }
  return match[1]
    .split(",")
    .map((item) => item.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

function extractHeadings(content: string): string[] {
  return Array.from(content.matchAll(/^#{1,3}\s+(.+)$/gm), (match) => match[1].trim());
}

function extractSummary(content: string): string {
  const summary = /\*\*Summary\*\*:\s*(.+)/i.exec(content)?.[1]?.trim();
  if (summary) return summary;
  const paragraph = content
    .replace(/^---[\s\S]*?---/, "")
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .find((part) => part && !part.startsWith("#"));
  return paragraph ?? "";
}

function singleFileSignature(filePath: string): string {
  try {
    const stats = statSync(filePath);
    return `${stats.size}:${stats.mtimeMs}`;
  } catch {
    return "missing";
  }
}

function directorySignature(directory: string): string {
  try {
    return listFiles(directory)
      .map((file) => {
        const stats = statSync(path.join(directory, file));
        return `${file}:${stats.size}:${stats.mtimeMs}`;
      })
      .join("|");
  } catch {
    return "missing";
  }
}

function listFiles(directory: string, prefix = ""): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const relativePath = path.join(prefix, entry.name);
      const absolutePath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        return listFiles(absolutePath, relativePath);
      }

      return entry.isFile() ? [relativePath] : [];
    })
    .sort();
}

function captureVaultSnapshot(pagesPath: string, indexPath: string, logPath: string): VaultSnapshot {
  return {
    pages: captureMarkdownSnapshot(pagesPath),
    index: captureSingleFileSnapshot(indexPath),
    log: captureSingleFileSnapshot(logPath),
  };
}

function captureMarkdownSnapshot(directoryPath: string): FileSnapshot {
  try {
    return Object.fromEntries(
      listFiles(directoryPath)
        .filter((file) => file.toLowerCase().endsWith(".md"))
        .map((file) => {
          const stats = statSync(path.join(directoryPath, file));
          return [file, `${stats.size}:${stats.mtimeMs}`];
        }),
    );
  } catch {
    return {};
  }
}

function captureSingleFileSnapshot(filePath: string): string | null {
  try {
    const stats = statSync(filePath);
    return `${stats.size}:${stats.mtimeMs}`;
  } catch {
    return null;
  }
}

function snapshotsMatch(before: FileSnapshot, after: FileSnapshot) {
  const beforeFiles = Object.keys(before);
  const afterFiles = Object.keys(after);

  if (beforeFiles.length !== afterFiles.length) {
    return false;
  }

  return beforeFiles.every((file) => before[file] === after[file]);
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

function getRecord(value: unknown) {
  return isRecord(value) ? value : undefined;
}

function getString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function getNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function summarizeToolEvent(toolEvent: ToolEventPayload): Pick<TraceEventPayload, "kind" | "title" | "text" | "detail"> | undefined {
  const input = getRecord(toolEvent.input);
  const target = summarizeToolTarget(toolEvent.name, input);
  const detail = toolEvent.input !== undefined ? stringifyForDetail(toolEvent.input) : toolEvent.text;
  const verb = toolVerb(toolEvent.name, toolEvent.phase);

  if (toolEvent.phase === "start" && !target) {
    return undefined;
  }

  return {
    kind: "tool",
    title: target ? `${verb} ${target}` : `${verb} ${toolEvent.name}`,
    text: toolEvent.phase === "start" ? "Claude Code started this action." : "Claude Code prepared this action.",
    detail,
  };
}

function summarizeToolTarget(toolName: string, input: UnknownRecord | undefined) {
  if (!input) {
    return "";
  }

  const filePath = getString(input.file_path) ?? getString(input.path);
  const command = getString(input.command);
  const pattern = getString(input.pattern);
  const glob = getString(input.glob);
  const query = getString(input.query) ?? getString(input.search_term);

  switch (toolName.toLowerCase()) {
    case "read":
      return filePath;
    case "write":
      return filePath;
    case "edit":
    case "multiedit":
      return filePath;
    case "glob":
      return glob ?? pattern;
    case "grep":
    case "rg":
      return [pattern, glob].filter(Boolean).join(" in ");
    case "bash":
    case "shell":
      return command ? truncateText(command, 80) : "";
    case "todowrite":
      return "task list";
    case "websearch":
      return query ? `"${truncateText(query, 80)}"` : "";
    default:
      return filePath ?? pattern ?? glob ?? query ?? "";
  }
}

function toolVerb(toolName: string, phase: ToolEventPayload["phase"]) {
  const lowerName = toolName.toLowerCase();
  const isStarting = phase === "start";

  if (lowerName === "read") return isStarting ? "Opening" : "Reading";
  if (lowerName === "write") return isStarting ? "Preparing write to" : "Updating";
  if (lowerName === "edit" || lowerName === "multiedit") return isStarting ? "Preparing edit for" : "Editing";
  if (lowerName === "glob") return isStarting ? "Starting file search for" : "Finding files matching";
  if (lowerName === "grep" || lowerName === "rg") return isStarting ? "Starting content search for" : "Searching";
  if (lowerName === "bash" || lowerName === "shell") return isStarting ? "Starting command" : "Running command";
  if (lowerName === "todowrite") return isStarting ? "Preparing update to" : "Updating";
  if (lowerName === "websearch") return isStarting ? "Starting web search for" : "Searching web for";
  return isStarting ? "Starting" : "Using";
}

function truncateText(text: string, maxLength: number) {
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function stringifyForDetail(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function textFromContent(content: unknown) {
  if (typeof content === "string") {
    return content;
  }

  if (!Array.isArray(content)) {
    return "";
  }

  return content
    .map((block) => {
      const item = getRecord(block);
      return item?.type === "text" ? getString(item.text) ?? "" : "";
    })
    .filter(Boolean)
    .join("");
}

function extractTextDelta(event: unknown) {
  const item = getRecord(event);

  if (item?.type !== "content_block_delta") {
    return "";
  }

  const delta = getRecord(item.delta);

  if (delta?.type !== "text_delta") {
    return "";
  }

  return getString(delta.text) ?? "";
}

function extractThinkingDelta(event: unknown): string {
  const item = getRecord(event);

  if (item?.type !== "content_block_delta") {
    return "";
  }

  const delta = getRecord(item.delta);

  if (delta?.type !== "thinking_delta") {
    return "";
  }

  return getString(delta.thinking) ?? "";
}

function extractToolEvent(event: unknown): ToolEventPayload | undefined {
  const item = getRecord(event);

  if (!item) {
    return undefined;
  }

  if (item.type === "content_block_start") {
    const block = getRecord(item.content_block);

    if (block?.type === "tool_use") {
      return {
        name: getString(block.name) ?? "tool_use",
        phase: "start",
        input: block.input,
      };
    }
  }

  return undefined;
}
