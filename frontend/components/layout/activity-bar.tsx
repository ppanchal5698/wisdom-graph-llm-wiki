"use client";

import type { LucideIcon } from "lucide-react";
import {
    FolderTree,
    History,
    LayoutDashboard,
    MessagesSquare,
    Network,
    Settings2,
    Sparkles,
} from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useConsole } from "@/hooks/use-console-store";
import type { ConsoleView } from "@/lib/console-store";
import { cn } from "@/lib/utils";

interface NavItem {
  view: ConsoleView;
  label: string;
  icon: LucideIcon;
  hint: string;
}

const NAV: NavItem[] = [
  { view: "chat", label: "Console", icon: MessagesSquare, hint: "⌘1" },
  { view: "dashboard", label: "Dashboard", icon: LayoutDashboard, hint: "⌘2" },
  { view: "vault", label: "Vault", icon: FolderTree, hint: "⌘3" },
  { view: "graph", label: "Graph", icon: Network, hint: "⌘4" },
  { view: "sessions", label: "Sessions", icon: History, hint: "⌘5" },
  { view: "automations", label: "Automations", icon: Sparkles, hint: "⌘6" },
  { view: "settings", label: "Settings", icon: Settings2, hint: "⌘7" },
];

export function ActivityBar() {
  const { state, dispatch } = useConsole();
  const active = state.ui.activeView;

  return (
    <nav
      aria-label="Primary"
      className="bg-sidebar/60 flex h-full w-14 shrink-0 flex-col items-center gap-1 border-r py-3"
    >
      <div className="text-primary glow-text mb-2 flex size-9 items-center justify-center">
        <Sparkles className="size-5" />
      </div>
      {NAV.map(({ view, label, icon: Icon, hint }) => {
        const isActive = active === view;
        return (
          <Tooltip key={view}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => dispatch({ type: "set_view", view })}
                aria-current={isActive ? "page" : undefined}
                aria-label={label}
                className={cn(
                  "group relative flex size-10 items-center justify-center rounded-xl transition-all",
                  isActive
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
                )}
              >
                <span
                  className={cn(
                    "bg-primary absolute left-0 h-5 w-0.5 rounded-r-full transition-all",
                    isActive ? "opacity-100" : "opacity-0 group-hover:opacity-40",
                  )}
                />
                <Icon className="size-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="flex items-center gap-2">
              <span>{label}</span>
              <kbd className="bg-muted text-muted-foreground rounded px-1 text-[10px]">
                {hint}
              </kbd>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}
