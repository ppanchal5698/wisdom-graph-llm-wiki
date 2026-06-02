"use client";

import {
    Activity,
    CircleDollarSign,
    Cpu,
    GitBranch,
    Repeat,
    ShieldCheck,
} from "lucide-react";

import { useConsole } from "@/hooks/use-console-store";
import { formatCost, formatCount, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

function Stat({
  icon: Icon,
  children,
  className,
  title,
}: {
  icon: typeof Activity;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "flex items-center gap-1.5 whitespace-nowrap tabular-nums",
        className,
      )}
    >
      <Icon className="size-3" />
      {children}
    </span>
  );
}

export function StatusBar() {
  const { state } = useConsole();
  const model = state.options.model ?? state.session?.model ?? "default model";
  const permission = state.options.permissionMode ?? "default";
  const automation = state.automation;

  return (
    <footer className="glass text-muted-foreground flex h-7 shrink-0 items-center gap-4 border-t px-3 text-[11px]">
      <Stat
        icon={Activity}
        className={cn(state.running ? "text-primary" : "text-muted-foreground")}
      >
        {state.running ? "Streaming" : "Idle"}
      </Stat>

      <Stat icon={Cpu} title="Active model">
        {model}
      </Stat>

      <Stat icon={ShieldCheck} title="Permission mode">
        {permission}
      </Stat>

      <div className="ml-auto flex items-center gap-4">
        {state.session?.sessionId && (
          <Stat icon={GitBranch} title="Session id" className="max-w-40 truncate">
            {state.session.sessionId.slice(0, 8)}
          </Stat>
        )}
        <Stat icon={Repeat} title="Total turns this connection">
          {formatCount(state.stats.totalTurns)}
        </Stat>
        <Stat icon={CircleDollarSign} title="Estimated cost">
          {formatCost(state.stats.totalCostUsd)}
        </Stat>
        {state.stats.lastDurationMs != null && (
          <span className="tabular-nums">{formatDuration(state.stats.lastDurationMs)}</span>
        )}
        {automation && (
          <span
            className={cn(
              "flex items-center gap-1.5",
              automation.watcherEnabled ? "text-success" : "text-muted-foreground",
            )}
            title="Source watcher"
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                automation.watcherEnabled ? "bg-success" : "bg-muted-foreground",
              )}
            />
            watcher
          </span>
        )}
      </div>
    </footer>
  );
}
