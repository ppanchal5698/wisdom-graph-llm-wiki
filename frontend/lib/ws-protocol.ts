export type PermissionMode = "default" | "acceptEdits" | "plan" | "bypassPermissions";

export type ClaudeClientOptions = {
  model?: string;
  permissionMode?: PermissionMode;
  /** Extra instructions appended to the system prompt (--append-system-prompt). */
  systemPrompt?: string;
  /** Allow-list of tools (--allowedTools). */
  allowedTools?: string[];
  /** Deny-list of tools (--disallowedTools). */
  disallowedTools?: string[];
};

export type ImageAttachment = {
  name: string;
  /** e.g. "image/png" */
  mediaType: string;
  /** Base64-encoded image bytes (no data: prefix). */
  dataBase64: string;
};

export type SourceUpload = {
  name: string;
  /** e.g. "application/pdf" */
  mediaType: string;
  /** Base64-encoded file bytes (no data: prefix). */
  dataBase64: string;
};

export type ClientEvent =
  | {
      type: "message";
      id: string;
      text: string;
      options?: ClaudeClientOptions;
      images?: ImageAttachment[];
      /** Resume a previous Claude Code session by id. */
      resumeSessionId?: string;
    }
  | {
      type: "stop";
      reason?: string;
    }
  | {
      type: "reset";
    }
  | {
      type: "setOptions";
      options: ClaudeClientOptions;
    }
  | {
      /** Response to a permission_request server event. */
      type: "permission_response";
      requestId: string;
      decision: "allow" | "deny";
      /** Remember this decision for the rest of the run. */
      always?: boolean;
    }
  | {
      /** Web-clip a URL into the vault, then optionally ingest it. */
      type: "web_clip";
      id: string;
      url: string;
      autoIngest?: boolean;
    }
  | {
      /** Upload one or more source documents into the vault, then optionally ingest them. */
      type: "document_upload";
      id: string;
      files: SourceUpload[];
      autoIngest?: boolean;
    }
  | {
      /** Request the list of locally installed Ollama models. */
      type: "list_models";
    }
  | {
      /** Request the list of resumable Claude Code sessions. */
      type: "list_sessions";
    }
  | {
      /** Configure background automations. */
      type: "set_automation";
      watcherEnabled?: boolean;
      scheduledLintMinutes?: number;
    }
  | {
      /** Reset the vault to factory state (clears pages, attachments, index, log). */
      type: "reset_vault";
    };

export type SessionPayload = {
  sessionId?: string;
  cwd?: string;
  model?: string;
  permissionMode?: string;
  tools?: string[];
};

export type ToolEventPayload = {
  name: string;
  phase: "start" | "delta" | "complete" | "status";
  input?: unknown;
  text?: string;
};

export type ResultPayload = {
  subtype: string;
  result?: string;
  errors?: string[];
  durationMs?: number;
  turns?: number;
  costUsd?: number;
  stopReason?: string | null;
  latency?: {
    promptBuildMs?: number;
    spawnMs?: number;
    firstTokenMs?: number;
    totalBridgeMs?: number;
    deterministicAuditMs?: number;
  };
};

export type TraceEventPayload = {
  sequence: number;
  timestamp: string;
  elapsedMs: number;
  source: "bridge" | "stdout" | "stderr";
  kind: "lifecycle" | "system" | "status" | "tool" | "result" | "error";
  title: string;
  text?: string;
  detail?: string;
};

export type PermissionRequestPayload = {
  requestId: string;
  tool: string;
  input?: unknown;
};

export type OllamaModel = {
  name: string;
  size?: string;
  modified?: string;
};

export type SessionSummary = {
  id: string;
  updated: string;
  preview?: string;
  cwd?: string;
};

export type AutomationState = {
  watcherEnabled: boolean;
  scheduledLintMinutes: number;
  sourcesPath: string;
};

export type ServerEvent =
  | {
      type: "connected";
      message: string;
    }
  | ({
      type: "session";
    } & SessionPayload)
  | {
      type: "run_start";
      id: string;
    }
  | {
      type: "text_delta";
      text: string;
    }
  | {
      /** Raw thinking/reasoning token streamed by the model before its response. */
      type: "thinking_delta";
      text: string;
    }
  | {
      type: "assistant_message";
      text: string;
    }
  | ({
      type: "tool_event";
    } & ToolEventPayload)
  | ({
      type: "result";
    } & ResultPayload)
  | ({
      type: "trace_event";
    } & TraceEventPayload)
  | ({
      type: "permission_request";
    } & PermissionRequestPayload)
  | {
      type: "models";
      models: OllamaModel[];
    }
  | {
      type: "sessions";
      sessions: SessionSummary[];
    }
  | ({
      type: "automation_state";
    } & AutomationState)
  | {
      type: "clip_status";
      id: string;
      phase: "start" | "progress" | "done" | "error";
      message: string;
    }
  | {
      type: "upload_status";
      id: string;
      phase: "start" | "progress" | "done" | "error";
      message: string;
      files?: string[];
    }
  | {
      type: "error";
      message: string;
    }
  | {
      type: "done";
      reason?: "completed" | "stopped" | "reset" | "closed" | "error";
    }
  | {
      /** Vault was reset to factory state. */
      type: "vault_reset";
      error?: string;
    };
