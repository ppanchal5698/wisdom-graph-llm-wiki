"use client";

import { Check, ChevronRight, Loader2, Wrench } from "lucide-react";
import { useState } from "react";

import { useConsole } from "@/hooks/use-console-store";
import { cn } from "@/lib/utils";
import type { ToolEventPayload } from "@/lib/ws-protocol";

function previewInput(input: unknown): string | null {
  if (input == null) return null;
  try {
    const json = JSON.stringify(input);
    return json.length > 240 ? `${json.slice(0, 240)}…` : json;
  } catch {
    return null;
  }
}

const PHASE_META: Record<
  ToolEventPayload["phase"],
  { label: string; className: string }
> = {
  start: { label: "running", className: "text-warning" },
  delta: { label: "streaming", className: "text-chart-2" },
  status: { label: "status", className: "text-muted-foreground" },
  complete: { label: "done", className: "text-success" },
};

function ToolRow({ event }: { event: ToolEventPayload }) {
  const [open, setOpen] = useState(false);
  const meta = PHASE_META[event.phase];
  const input = previewInput(event.input);
  const expandable = Boolean(input || event.text);

  return (
    <li className="border-border/60 border-b last:border-0">
      <button
        type="button"
        disabled={!expandable}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex w-full items-center gap-2 px-3 py-2 text-left text-xs",
          expandable && "hover:bg-accent/40",
        )}
      >
        {event.phase === "complete" ? (
          <Check className="size-3.5 shrink-0 text-success" />
        ) : event.phase === "start" || event.phase === "delta" ? (
          <Loader2 className="text-primary size-3.5 shrink-0 animate-spin" />
        ) : (
          <Wrench className="text-muted-foreground size-3.5 shrink-0" />
        )}
        <span className="truncate font-mono font-medium">{event.name}</span>
        <span className={cn("ml-auto shrink-0", meta.className)}>{meta.label}</span>
        {expandable && (
          <ChevronRight
            className={cn(
              "text-muted-foreground size-3 shrink-0 transition-transform",
              open && "rotate-90",
            )}
          />
        )}
      </button>
      {open && (
        <div className="text-muted-foreground space-y-1 px-3 pb-2 text-[11px]">
          {input && (
            <pre className="bg-muted/50 overflow-x-auto rounded-md p-2">{input}</pre>
          )}
          {event.text && <p className="whitespace-pre-wrap">{event.text}</p>}
        </div>
      )}
    </li>
  );
}

export function AgentTimeline() {
  const { state } = useConsole();
  const events = state.toolEvents;

  if (events.length === 0) {
    return (
      <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-xs">
        Tool activity will appear here while the agent works.
      </div>
    );
  }

  return (
    <ul className="flex flex-col">
      {events.map((event, i) => (
        <ToolRow key={`${event.name}-${i}`} event={event} />
      ))}
    </ul>
  );
}
