"use client";

import type { LucideIcon } from "lucide-react";
import {
    AlertCircle,
    ChevronRight,
    CircleDot,
    Cog,
    FileText,
    Flag,
    Terminal,
    Wrench,
} from "lucide-react";
import { useState } from "react";

import { useConsole } from "@/hooks/use-console-store";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TraceEventPayload } from "@/lib/ws-protocol";

const KIND_META: Record<
  TraceEventPayload["kind"],
  { icon: LucideIcon; color: string }
> = {
  lifecycle: { icon: Flag, color: "text-primary" },
  system: { icon: Cog, color: "text-muted-foreground" },
  status: { icon: CircleDot, color: "text-warning" },
  tool: { icon: Wrench, color: "text-chart-2" },
  result: { icon: FileText, color: "text-success" },
  error: { icon: AlertCircle, color: "text-destructive" },
};

const SOURCE_ICON: Record<TraceEventPayload["source"], LucideIcon> = {
  bridge: Cog,
  stdout: Terminal,
  stderr: AlertCircle,
};

function TraceRow({ event }: { event: TraceEventPayload }) {
  const [open, setOpen] = useState(false);
  const meta = KIND_META[event.kind];
  const Icon = meta.icon;
  const SourceIcon = SOURCE_ICON[event.source];
  const hasDetail = Boolean(event.detail || event.text);

  return (
    <li className="border-border/60 border-b last:border-0">
      <button
        type="button"
        disabled={!hasDetail}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex w-full items-start gap-2 px-3 py-2 text-left text-xs",
          hasDetail && "hover:bg-accent/40",
        )}
      >
        <Icon className={cn("mt-0.5 size-3.5 shrink-0", meta.color)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{event.title}</span>
            <span className="text-muted-foreground ml-auto shrink-0 tabular-nums">
              {formatDuration(event.elapsedMs)}
            </span>
          </div>
          {event.text && !open && (
            <p className="text-muted-foreground truncate">{event.text}</p>
          )}
          {open && (
            <div className="text-muted-foreground mt-1 space-y-1">
              {event.text && <p className="whitespace-pre-wrap">{event.text}</p>}
              {event.detail && (
                <pre className="bg-muted/50 overflow-x-auto rounded-md p-2 text-[11px]">
                  {event.detail}
                </pre>
              )}
            </div>
          )}
        </div>
        <span className="text-muted-foreground/60 flex shrink-0 items-center gap-1">
          <SourceIcon className="size-3" />
          {hasDetail && (
            <ChevronRight
              className={cn("size-3 transition-transform", open && "rotate-90")}
            />
          )}
        </span>
      </button>
    </li>
  );
}

export function TraceFeed() {
  const events = useConsole().state.traceEvents;

  if (events.length === 0) {
    return (
      <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-xs">
        Trace events from the bridge will stream here during a run.
      </div>
    );
  }

  return (
    <ul className="flex flex-col">
      {events.map((event, index) => (
        <TraceRow
          key={`${event.timestamp}-${event.sequence}-${event.source}-${event.kind}-${index}`}
          event={event}
        />
      ))}
    </ul>
  );
}
