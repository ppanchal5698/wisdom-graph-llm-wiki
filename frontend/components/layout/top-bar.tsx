"use client";

import { PanelLeft, PanelRight, Search, Square } from "lucide-react";

import { ConnectionBadge } from "@/components/common/connection-badge";
import { SkinSwitcher } from "@/components/common/skin-switcher";
import { ThemeSwitcher } from "@/components/common/theme-switcher";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useConsole } from "@/hooks/use-console-store";
import type { ConsoleView } from "@/lib/console-store";
import { cn } from "@/lib/utils";

const VIEW_TITLES: Record<ConsoleView, { title: string; subtitle: string }> = {
  chat: { title: "Command Console", subtitle: "Source-grounded Claude Code" },
  dashboard: { title: "Dashboard", subtitle: "Vault activity & health" },
  vault: { title: "Vault Browser", subtitle: "Sources, pages & attachments" },
  graph: { title: "Knowledge Graph", subtitle: "Page link topology" },
  sessions: { title: "Sessions", subtitle: "Resume past conversations" },
  automations: { title: "Automations", subtitle: "Watcher, lint & web-clip" },
  settings: { title: "Settings", subtitle: "Model, tools & permissions" },
};

export function TopBar() {
  const { state, dispatch, bridge } = useConsole();
  const meta = VIEW_TITLES[state.ui.activeView];

  return (
    <header className="glass-strong relative flex h-14 shrink-0 items-center gap-3 border-b px-3">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Toggle left panel"
            onClick={() =>
              dispatch({ type: "set_left_rail", open: !state.ui.leftRailOpen })
            }
          >
            <PanelLeft className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Toggle context panel · ⌘B</TooltipContent>
      </Tooltip>

      <div className="min-w-0">
        <h1 className="text-gradient truncate text-sm font-semibold tracking-tight">
          {meta.title}
        </h1>
        <p className="text-muted-foreground truncate text-[11px] leading-none">
          {meta.subtitle}
        </p>
      </div>

      {state.running && (
        <span className="border-primary/30 bg-primary/10 text-primary ml-1 flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium">
          <span className="bg-primary size-1.5 animate-pulse rounded-full" />
          Running
        </span>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => dispatch({ type: "set_command_bar", open: true })}
          className="text-muted-foreground hover:text-foreground hover:border-primary/40 hidden items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors sm:flex"
        >
          <Search className="size-3.5" />
          <span>Search & commands</span>
          <kbd className="bg-muted rounded px-1 text-[10px]">⌘K</kbd>
        </button>

        {state.running && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
            onClick={() => bridge.stop("user")}
          >
            <Square className="size-3.5" />
            Stop
          </Button>
        )}

        <ConnectionBadge />
        <div className="bg-border mx-1 h-5 w-px" />
        <SkinSwitcher />
        <ThemeSwitcher />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn("size-8", state.ui.rightRailOpen && "text-primary")}
              aria-label="Toggle inspector"
              onClick={() =>
                dispatch({ type: "set_right_rail", open: !state.ui.rightRailOpen })
              }
            >
              <PanelRight className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Toggle inspector · ⌘I</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
