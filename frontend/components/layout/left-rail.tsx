"use client";

import {
    Compass,
    MessageSquarePlus,
    Plus,
    RefreshCw,
    Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { SessionList } from "@/components/sessions/session-list";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useConsole } from "@/hooks/use-console-store";
import { formatCost, formatCount } from "@/lib/format";

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Plus;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="hover:border-primary/40 hover:bg-accent/40 flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors"
    >
      <Icon className="text-primary size-3.5" />
      <span>{label}</span>
    </button>
  );
}

export function LeftRail() {
  const { state, dispatch, bridge } = useConsole();

  const newConversation = () => {
    bridge.reset();
    dispatch({ type: "reset_conversation" });
    dispatch({ type: "set_view", view: "chat" });
    toast.message("Started a new conversation");
  };

  return (
    <aside className="bg-sidebar/40 flex h-full flex-col">
      <div className="flex h-10 items-center gap-2 border-b px-3">
        <Compass className="text-muted-foreground size-3.5" />
        <span className="text-xs font-medium tracking-wide">Context</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto size-6"
              aria-label="Refresh sessions and models"
              onClick={() => {
                bridge.listSessions();
                bridge.listModels();
              }}
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Refresh</TooltipContent>
        </Tooltip>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
        <section className="grid gap-2">
          <QuickAction
            icon={MessageSquarePlus}
            label="New conversation"
            onClick={newConversation}
          />
          <QuickAction
            icon={Sparkles}
            label="Open automations"
            onClick={() => dispatch({ type: "set_view", view: "automations" })}
          />
        </section>

        <section className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border p-2 text-center">
            <p className="text-sm font-semibold tabular-nums">
              {formatCount(state.stats.runs)}
            </p>
            <p className="text-muted-foreground text-[10px]">runs</p>
          </div>
          <div className="rounded-lg border p-2 text-center">
            <p className="text-sm font-semibold tabular-nums">
              {formatCount(state.stats.totalTurns)}
            </p>
            <p className="text-muted-foreground text-[10px]">turns</p>
          </div>
          <div className="rounded-lg border p-2 text-center">
            <p className="text-sm font-semibold tabular-nums">
              {formatCost(state.stats.totalCostUsd)}
            </p>
            <p className="text-muted-foreground text-[10px]">cost</p>
          </div>
        </section>

        <section className="flex min-h-0 flex-1 flex-col">
          <h4 className="text-muted-foreground mb-2 px-1 text-[11px] font-semibold tracking-wider uppercase">
            Recent sessions
          </h4>
          <div className="min-h-0 flex-1">
            <SessionList compact />
          </div>
        </section>
      </div>
    </aside>
  );
}
