import type {
    AutomationState,
    ClaudeClientOptions,
    ImageAttachment,
    OllamaModel,
    PermissionMode,
    PermissionRequestPayload,
    ResultPayload,
    ServerEvent,
    SessionPayload,
    SessionSummary,
    ToolEventPayload,
    TraceEventPayload,
} from "@/lib/ws-protocol";

/* ------------------------------------------------------------------ */
/*  View + UI model                                                    */
/* ------------------------------------------------------------------ */
export type ConsoleView =
  | "chat"
  | "dashboard"
  | "vault"
  | "graph"
  | "sessions"
  | "automations"
  | "settings";

export type InspectorTab = "session" | "options" | "events" | "trace";

export type ConnectionStatus = "connecting" | "open" | "closed" | "error";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  images?: ImageAttachment[];
  createdAt: number;
  runId?: string;
  streaming?: boolean;
  result?: ResultPayload;
  traceEvents?: TraceEventPayload[];
  /** Raw thinking/reasoning tokens emitted by the model, accumulated during streaming. */
  thinkingText?: string;
  resumeSessionId?: string;
}

export interface ClipStatus {
  id: string;
  phase: "start" | "progress" | "done" | "error";
  message: string;
  updatedAt: number;
}

export interface UploadStatus {
  id: string;
  phase: "start" | "progress" | "done" | "error";
  message: string;
  files?: string[];
  updatedAt: number;
}

export interface RunStats {
  runs: number;
  totalCostUsd: number;
  totalTurns: number;
  lastDurationMs: number | null;
}

export interface ConsoleUiState {
  activeView: ConsoleView;
  inspectorTab: InspectorTab;
  leftRailOpen: boolean;
  rightRailOpen: boolean;
  commandBarOpen: boolean;
}

export interface ConsoleState {
  connection: ConnectionStatus;
  connectionMessage: string | null;
  running: boolean;
  currentRunId: string | null;
  messages: ChatMessage[];
  traceEvents: TraceEventPayload[];
  toolEvents: ToolEventPayload[];
  session: SessionPayload | null;
  permission: PermissionRequestPayload | null;
  models: OllamaModel[];
  sessions: SessionSummary[];
  automation: AutomationState | null;
  lastResult: ResultPayload | null;
  options: ClaudeClientOptions;
  attachments: ImageAttachment[];
  clips: Record<string, ClipStatus>;
  uploads: Record<string, UploadStatus>;
  stats: RunStats;
  error: string | null;
  /** Last vault reset outcome — null until first reset attempt. */
  vaultLastReset: { error?: string; at: number } | null;
  /** Session id to resume on the next message, if any. */
  pendingResumeSessionId: string | null;
  ui: ConsoleUiState;
}

export const DEFAULT_OPTIONS: ClaudeClientOptions = {
  permissionMode: "default" as PermissionMode,
};

export const MAX_TRACE_EVENTS = 600;
export const MAX_TOOL_EVENTS = 400;

export const initialConsoleState: ConsoleState = {
  connection: "connecting",
  connectionMessage: null,
  running: false,
  currentRunId: null,
  messages: [],
  traceEvents: [],
  toolEvents: [],
  session: null,
  permission: null,
  models: [],
  sessions: [],
  automation: null,
  lastResult: null,
  options: { ...DEFAULT_OPTIONS },
  attachments: [],
  clips: {},
  uploads: {},
  stats: { runs: 0, totalCostUsd: 0, totalTurns: 0, lastDurationMs: null },
  error: null,
  vaultLastReset: null,
  pendingResumeSessionId: null,
  ui: {
    activeView: "chat",
    inspectorTab: "session",
    leftRailOpen: true,
    rightRailOpen: true,
    commandBarOpen: false,
  },
};

/* ------------------------------------------------------------------ */
/*  Actions                                                            */
/* ------------------------------------------------------------------ */
export type ConsoleAction =
  | { type: "server_event"; event: ServerEvent }
  | { type: "connection"; status: ConnectionStatus }
  | { type: "send_user_message"; message: ChatMessage }
  | { type: "set_options"; options: ClaudeClientOptions }
  | { type: "set_attachments"; attachments: ImageAttachment[] }
  | { type: "add_attachment"; attachment: ImageAttachment }
  | { type: "remove_attachment"; name: string }
  | { type: "reset_conversation" }
  | { type: "clear_error" }
  | { type: "dismiss_permission" }
  | { type: "set_resume"; sessionId: string | null }
  | { type: "set_view"; view: ConsoleView }
  | { type: "set_inspector_tab"; tab: InspectorTab }
  | { type: "set_left_rail"; open: boolean }
  | { type: "set_right_rail"; open: boolean }
  | { type: "set_command_bar"; open: boolean };

/* ------------------------------------------------------------------ */
/*  Reducer                                                            */
/* ------------------------------------------------------------------ */
export function consoleReducer(
  state: ConsoleState,
  action: ConsoleAction,
): ConsoleState {
  switch (action.type) {
    case "connection":
      return { ...state, connection: action.status };

    case "send_user_message":
      return {
        ...state,
        messages: [...state.messages, action.message],
        attachments: [],
        pendingResumeSessionId: null,
        error: null,
      };

    case "set_options":
      return { ...state, options: { ...state.options, ...action.options } };

    case "set_attachments":
      return { ...state, attachments: action.attachments };

    case "add_attachment":
      return {
        ...state,
        attachments: [
          ...state.attachments.filter((a) => a.name !== action.attachment.name),
          action.attachment,
        ],
      };

    case "remove_attachment":
      return {
        ...state,
        attachments: state.attachments.filter((a) => a.name !== action.name),
      };

    case "reset_conversation":
      return {
        ...state,
        messages: [],
        traceEvents: [],
        toolEvents: [],
        lastResult: null,
        currentRunId: null,
        running: false,
        error: null,
      };

    case "clear_error":
      return { ...state, error: null };

    case "dismiss_permission":
      return { ...state, permission: null };

    case "set_resume":
      return { ...state, pendingResumeSessionId: action.sessionId };

    case "set_view":
      return { ...state, ui: { ...state.ui, activeView: action.view } };

    case "set_inspector_tab":
      return { ...state, ui: { ...state.ui, inspectorTab: action.tab } };

    case "set_left_rail":
      return { ...state, ui: { ...state.ui, leftRailOpen: action.open } };

    case "set_right_rail":
      return { ...state, ui: { ...state.ui, rightRailOpen: action.open } };

    case "set_command_bar":
      return { ...state, ui: { ...state.ui, commandBarOpen: action.open } };

    case "server_event":
      return reduceServerEvent(state, action.event);

    default:
      return state;
  }
}

function reduceServerEvent(state: ConsoleState, event: ServerEvent): ConsoleState {
  switch (event.type) {
    case "connected":
      return {
        ...state,
        connection: "open",
        connectionMessage: event.message,
        error: null,
      };

    case "session": {
      const { type: _t, ...payload } = event;
      const nextOptions: ClaudeClientOptions = { ...state.options };
      if (payload.model) nextOptions.model = payload.model;
      if (payload.permissionMode) {
        nextOptions.permissionMode = payload.permissionMode as PermissionMode;
      }
      return { ...state, session: payload, options: nextOptions };
    }

    case "run_start": {
      const assistant: ChatMessage = {
        id: event.id,
        role: "assistant",
        text: "",
        createdAt: Date.now(),
        runId: event.id,
        streaming: true,
        traceEvents: [],
      };
      return {
        ...state,
        running: true,
        currentRunId: event.id,
        messages: [...state.messages, assistant],
        error: null,
      };
    }

    case "text_delta":
      return appendToActiveAssistant(state, event.text);

    case "thinking_delta":
      return appendThinkingToActiveAssistant(state, event.text);

    case "assistant_message":
      return setActiveAssistantText(state, event.text);

    case "tool_event": {
      const { type: _t, ...payload } = event;
      const toolEvents = clampTail(
        [...state.toolEvents, payload as ToolEventPayload],
        MAX_TOOL_EVENTS,
      );
      return { ...state, toolEvents };
    }

    case "result": {
      const { type: _t, ...payload } = event;
      const result = payload as ResultPayload;
      return {
        ...state,
        lastResult: result,
        messages: attachResultToActive(state.messages, state.currentRunId, result),
        stats: {
          runs: state.stats.runs + 1,
          totalCostUsd: state.stats.totalCostUsd + (result.costUsd ?? 0),
          totalTurns: state.stats.totalTurns + (result.turns ?? 0),
          lastDurationMs: result.durationMs ?? state.stats.lastDurationMs,
        },
      };
    }

    case "trace_event": {
      const { type: _t, ...payload } = event;
      const tracePayload = payload as TraceEventPayload;
      const traceEvents = clampTail(
        [...state.traceEvents, tracePayload],
        MAX_TRACE_EVENTS,
      );
      return {
        ...state,
        traceEvents,
        messages: attachTraceToActive(state.messages, state.currentRunId, tracePayload),
      };
    }

    case "permission_request": {
      const { type: _t, ...payload } = event;
      return { ...state, permission: payload as PermissionRequestPayload };
    }

    case "models":
      return { ...state, models: event.models };

    case "sessions":
      return { ...state, sessions: event.sessions };

    case "automation_state": {
      const { type: _t, ...payload } = event;
      return { ...state, automation: payload as AutomationState };
    }

    case "clip_status":
      return {
        ...state,
        clips: {
          ...state.clips,
          [event.id]: {
            id: event.id,
            phase: event.phase,
            message: event.message,
            updatedAt: Date.now(),
          },
        },
      };

    case "upload_status":
      return {
        ...state,
        uploads: {
          ...state.uploads,
          [event.id]: {
            id: event.id,
            phase: event.phase,
            message: event.message,
            files: event.files,
            updatedAt: Date.now(),
          },
        },
      };

    case "error":
      return { ...state, error: event.message };

    case "vault_reset":
      return {
        ...state,
        error: event.error ?? null,
        vaultLastReset: { error: event.error, at: Date.now() },
      };

    case "done":
      return {
        ...state,
        running: false,
        currentRunId: null,
        messages: finalizeStreaming(state.messages),
      };

    default:
      return state;
  }
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
function clampTail<T>(items: T[], max: number): T[] {
  return items.length > max ? items.slice(items.length - max) : items;
}

function appendToActiveAssistant(state: ConsoleState, delta: string): ConsoleState {
  const idx = activeAssistantIndex(state);
  if (idx < 0) return state;
  const messages = state.messages.slice();
  const msg = messages[idx];
  messages[idx] = { ...msg, text: msg.text + delta };
  return { ...state, messages };
}

function setActiveAssistantText(state: ConsoleState, text: string): ConsoleState {
  const idx = activeAssistantIndex(state);
  if (idx < 0) return state;
  const messages = state.messages.slice();
  messages[idx] = { ...messages[idx], text };
  return { ...state, messages };
}

function appendThinkingToActiveAssistant(state: ConsoleState, delta: string): ConsoleState {
  const idx = activeAssistantIndex(state);
  if (idx < 0) return state;
  const messages = state.messages.slice();
  const msg = messages[idx];
  messages[idx] = { ...msg, thinkingText: (msg.thinkingText ?? "") + delta };
  return { ...state, messages };
}

function activeAssistantIndex(state: ConsoleState): number {
  for (let i = state.messages.length - 1; i >= 0; i -= 1) {
    const msg = state.messages[i];
    if (msg.role === "assistant" && msg.streaming) return i;
  }
  return -1;
}

function attachResultToActive(
  messages: ChatMessage[],
  runId: string | null,
  result: ResultPayload,
): ChatMessage[] {
  if (!runId) return messages;
  return messages.map((msg) =>
    msg.runId === runId && msg.role === "assistant" ? { ...msg, result } : msg,
  );
}

function attachTraceToActive(
  messages: ChatMessage[],
  runId: string | null,
  trace: TraceEventPayload,
): ChatMessage[] {
  if (!runId) return messages;
  return messages.map((msg) => {
    if (msg.runId !== runId || msg.role !== "assistant") {
      return msg;
    }
    const traceEvents = [...(msg.traceEvents ?? []), trace];
    return { ...msg, traceEvents };
  });
}

function finalizeStreaming(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((msg) =>
    msg.streaming ? { ...msg, streaming: false } : msg,
  );
}
