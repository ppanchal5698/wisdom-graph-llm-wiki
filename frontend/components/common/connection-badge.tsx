"use client";

import { RefreshCw } from "lucide-react";

import { useConsole } from "@/hooks/use-console-store";
import type { ConnectionStatus } from "@/lib/console-store";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  ConnectionStatus,
  { label: string; dot: string; text: string }
> = {
  connecting: {
    label: "Connecting",
    dot: "bg-warning",
    text: "text-warning",
  },
  open: {
    label: "Live",
    dot: "bg-success",
    text: "text-success",
  },
  closed: {
    label: "Offline",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
  },
  error: {
    label: "Error",
    dot: "bg-destructive",
    text: "text-destructive",
  },
};

export function ConnectionBadge({ compact = false }: { compact?: boolean }) {
  const { state, bridge } = useConsole();
  const meta = STATUS_META[state.connection];
  const showReconnect =
    state.connection === "closed" || state.connection === "error";

  return (
    <div className="flex items-center gap-2">
      <span className="relative flex size-2.5 items-center justify-center">
        <span
          className={cn(
            "absolute inline-flex size-2.5 rounded-full opacity-60",
            meta.dot,
            state.connection === "open" && "animate-ping",
          )}
        />
        <span className={cn("relative inline-flex size-2 rounded-full", meta.dot)} />
      </span>
      {!compact && (
        <span className={cn("text-xs font-medium tracking-wide", meta.text)}>
          {meta.label}
        </span>
      )}
      {showReconnect && (
        <button
          type="button"
          onClick={() => bridge.reconnect()}
          className="text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Reconnect"
          title="Reconnect"
        >
          <RefreshCw className="size-3.5" />
        </button>
      )}
    </div>
  );
}
