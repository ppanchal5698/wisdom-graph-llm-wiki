"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import type { ConsoleAction } from "@/lib/console-store";
import type {
    ClaudeClientOptions,
    ClientEvent,
    ImageAttachment,
    ServerEvent,
    SourceUpload,
} from "@/lib/ws-protocol";

const RECONNECT_BASE_MS = 600;
const RECONNECT_MAX_MS = 8000;
const STREAM_FLUSH_MS = 50;

export interface BridgeApi {
  /** Send a chat message to Claude Code. Returns the generated message id. */
  sendMessage: (input: {
    text: string;
    options?: ClaudeClientOptions;
    images?: ImageAttachment[];
    resumeSessionId?: string;
  }) => string;
  stop: (reason?: string) => void;
  reset: () => void;
  setOptions: (options: ClaudeClientOptions) => void;
  respondPermission: (
    requestId: string,
    decision: "allow" | "deny",
    always?: boolean,
  ) => void;
  webClip: (url: string, autoIngest?: boolean) => string;
  uploadDocuments: (files: SourceUpload[], autoIngest?: boolean) => string;
  listModels: () => void;
  listSessions: () => void;
  setAutomation: (input: {
    watcherEnabled?: boolean;
    scheduledLintMinutes?: number;
  }) => void;
  resetVault: () => void;
  reconnect: () => void;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveWsUrl(): string {
  if (typeof window === "undefined") return "";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

/**
 * Owns the WebSocket connection to the bridge. Parses incoming {@link ServerEvent}s
 * into store actions and exposes a stable API for sending {@link ClientEvent}s.
 * Handles automatic reconnection with exponential backoff.
 */
export function useBridge(dispatch: (action: ConsoleAction) => void): BridgeApi {
  const socketRef = useRef<WebSocket | null>(null);
  const dispatchRef = useRef(dispatch);
  const reconnectAttempts = useRef(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamFlushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamBuffer = useRef({ text: "", thinking: "" });
  const manualCloseRef = useRef(false);
  const connectRef = useRef<() => void>(() => {});

  useEffect(() => {
    dispatchRef.current = dispatch;
  }, [dispatch]);

  const send = useCallback((event: ClientEvent) => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(event));
    }
  }, []);

  const flushStreamBuffer = useCallback(() => {
    if (streamFlushTimer.current) {
      clearTimeout(streamFlushTimer.current);
      streamFlushTimer.current = null;
    }
    const { text, thinking } = streamBuffer.current;
    streamBuffer.current = { text: "", thinking: "" };
    if (text) {
      dispatchRef.current({
        type: "server_event",
        event: { type: "text_delta", text },
      });
    }
    if (thinking) {
      dispatchRef.current({
        type: "server_event",
        event: { type: "thinking_delta", text: thinking },
      });
    }
  }, []);

  const scheduleStreamFlush = useCallback(() => {
    if (streamFlushTimer.current) return;
    streamFlushTimer.current = setTimeout(flushStreamBuffer, STREAM_FLUSH_MS);
  }, [flushStreamBuffer]);

  const connect = useCallback(() => {
    if (typeof window === "undefined") return;
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }

    const existing = socketRef.current;
    if (
      existing &&
      (existing.readyState === WebSocket.OPEN ||
        existing.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    manualCloseRef.current = false;
    dispatchRef.current({ type: "connection", status: "connecting" });

    const socket = new WebSocket(resolveWsUrl());
    socketRef.current = socket;

    socket.onopen = () => {
      reconnectAttempts.current = 0;
      dispatchRef.current({ type: "connection", status: "open" });
      socket.send(JSON.stringify({ type: "list_models" } satisfies ClientEvent));
      socket.send(JSON.stringify({ type: "list_sessions" } satisfies ClientEvent));
    };

    socket.onmessage = (raw) => {
      let event: ServerEvent;
      try {
        event = JSON.parse(raw.data as string) as ServerEvent;
      } catch {
        return;
      }
      if (event.type === "text_delta") {
        streamBuffer.current.text += event.text;
        scheduleStreamFlush();
        return;
      }
      if (event.type === "thinking_delta") {
        streamBuffer.current.thinking += event.text;
        scheduleStreamFlush();
        return;
      }
      flushStreamBuffer();
      dispatchRef.current({ type: "server_event", event });
    };

    socket.onerror = () => {
      dispatchRef.current({ type: "connection", status: "error" });
    };

    socket.onclose = () => {
      flushStreamBuffer();
      socketRef.current = null;
      dispatchRef.current({ type: "connection", status: "closed" });
      if (manualCloseRef.current) return;
      const attempt = reconnectAttempts.current + 1;
      reconnectAttempts.current = attempt;
      const delay = Math.min(
        RECONNECT_BASE_MS * 2 ** (attempt - 1),
        RECONNECT_MAX_MS,
      );
      reconnectTimer.current = setTimeout(() => connectRef.current(), delay);
    };
  }, [flushStreamBuffer, scheduleStreamFlush]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    connect();
    return () => {
      manualCloseRef.current = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (streamFlushTimer.current) clearTimeout(streamFlushTimer.current);
      streamBuffer.current = { text: "", thinking: "" };
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [connect]);

  return useMemo<BridgeApi>(
    () => ({
      sendMessage: ({ text, options, images, resumeSessionId }) => {
        const id = newId();
        send({ type: "message", id, text, options, images, resumeSessionId });
        return id;
      },
      stop: (reason) => send({ type: "stop", reason }),
      reset: () => send({ type: "reset" }),
      setOptions: (options) => send({ type: "setOptions", options }),
      respondPermission: (requestId, decision, always) =>
        send({ type: "permission_response", requestId, decision, always }),
      webClip: (url, autoIngest) => {
        const id = newId();
        send({ type: "web_clip", id, url, autoIngest });
        return id;
      },
      uploadDocuments: (files, autoIngest) => {
        const id = newId();
        send({ type: "document_upload", id, files, autoIngest });
        return id;
      },
      listModels: () => send({ type: "list_models" }),
      listSessions: () => send({ type: "list_sessions" }),
      setAutomation: ({ watcherEnabled, scheduledLintMinutes }) =>
        send({ type: "set_automation", watcherEnabled, scheduledLintMinutes }),
      resetVault: () => send({ type: "reset_vault" }),
      reconnect: () => {
        manualCloseRef.current = false;
        reconnectAttempts.current = 0;
        socketRef.current?.close();
        socketRef.current = null;
        connect();
      },
    }),
    [send, connect],
  );
}
