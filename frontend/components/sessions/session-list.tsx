"use client";

import { ArrowUpRight, FolderGit2, History, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useConsole } from "@/hooks/use-console-store";
import { formatRelativeTime, truncate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function SessionList({ compact = false }: { compact?: boolean }) {
  const { state, dispatch, bridge } = useConsole();
  const sessions = state.sessions;

  const resume = (id: string) => {
    dispatch({ type: "set_resume", sessionId: id });
    dispatch({ type: "set_view", view: "chat" });
    toast.message("Resuming session", { description: id.slice(0, 12) });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <span className="text-muted-foreground text-xs font-medium">
          {sessions.length} session{sessions.length === 1 ? "" : "s"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs"
          onClick={() => bridge.listSessions()}
        >
          <RefreshCw className="size-3.5" />
          Refresh
        </Button>
      </div>

      {sessions.length === 0 ? (
        <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs">
          <History className="size-6 opacity-50" />
          No resumable sessions found.
        </div>
      ) : (
        <ul className="flex flex-col gap-2 overflow-y-auto">
          {sessions.map((session) => {
            const active = state.pendingResumeSessionId === session.id;
            return (
              <li key={session.id}>
                <button
                  type="button"
                  onClick={() => resume(session.id)}
                  className={cn(
                    "hover:border-primary/40 hover:bg-accent/40 group w-full rounded-xl border p-3 text-left transition-colors",
                    active && "border-primary/50 bg-primary/5",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-medium">
                      {session.id.slice(0, 8)}
                    </span>
                    <span className="text-muted-foreground ml-auto text-[11px]">
                      {formatRelativeTime(session.updated)}
                    </span>
                    <ArrowUpRight className="text-muted-foreground group-hover:text-primary size-3.5" />
                  </div>
                  {session.preview && !compact && (
                    <p className="text-muted-foreground mt-1 text-xs">
                      {truncate(session.preview, 120)}
                    </p>
                  )}
                  {session.cwd && !compact && (
                    <p className="text-muted-foreground/70 mt-1 flex items-center gap-1 text-[10px]">
                      <FolderGit2 className="size-3" />
                      {truncate(session.cwd, 48)}
                    </p>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
