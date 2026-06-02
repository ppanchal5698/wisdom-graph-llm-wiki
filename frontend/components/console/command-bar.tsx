"use client";

import {
    FolderTree,
    History,
    LayoutDashboard,
    Link2,
    MessagesSquare,
    Network,
    PanelLeft,
    PanelRight,
    RefreshCw,
    RotateCcw,
    Settings2,
    Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import {
    CommandDialog,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from "@/components/ui/command";
import { useConsole } from "@/hooks/use-console-store";
import type { ConsoleView } from "@/lib/console-store";

const VIEWS: { view: ConsoleView; label: string; icon: typeof MessagesSquare }[] = [
  { view: "chat", label: "Go to Console", icon: MessagesSquare },
  { view: "dashboard", label: "Go to Dashboard", icon: LayoutDashboard },
  { view: "vault", label: "Go to Vault", icon: FolderTree },
  { view: "graph", label: "Go to Knowledge Graph", icon: Network },
  { view: "sessions", label: "Go to Sessions", icon: History },
  { view: "automations", label: "Go to Automations", icon: Sparkles },
  { view: "settings", label: "Go to Settings", icon: Settings2 },
];

export function CommandBar() {
  const { state, dispatch, bridge } = useConsole();
  const open = state.ui.commandBarOpen;

  const close = () => dispatch({ type: "set_command_bar", open: false });

  const run = (fn: () => void) => {
    fn();
    close();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => dispatch({ type: "set_command_bar", open: next })}
      className="max-w-xl"
    >
      <CommandInput placeholder="Search commands…" />
      <CommandList>
        <CommandEmpty>No matching commands.</CommandEmpty>

        <CommandGroup heading="Navigate">
          {VIEWS.map(({ view, label, icon: Icon }) => (
            <CommandItem
              key={view}
              onSelect={() => run(() => dispatch({ type: "set_view", view }))}
            >
              <Icon className="size-4" />
              {label}
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Actions">
          <CommandItem
            onSelect={() =>
              run(() => {
                bridge.reset();
                dispatch({ type: "reset_conversation" });
                toast.success("Conversation reset");
              })
            }
          >
            <RotateCcw className="size-4" />
            Reset conversation
          </CommandItem>
          <CommandItem onSelect={() => run(() => bridge.reconnect())}>
            <RefreshCw className="size-4" />
            Reconnect bridge
          </CommandItem>
          <CommandItem
            onSelect={() =>
              run(() => {
                bridge.listModels();
                bridge.listSessions();
                toast.message("Refreshing models & sessions");
              })
            }
          >
            <Sparkles className="size-4" />
            Refresh models & sessions
          </CommandItem>
          <CommandItem
            onSelect={() => {
              const url = window.prompt("URL to web-clip into the vault:");
              if (url) {
                bridge.webClip(url, true);
                toast.message("Web-clip queued", { description: url });
              }
              close();
            }}
          >
            <Link2 className="size-4" />
            Web-clip a URL…
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Layout">
          <CommandItem
            onSelect={() =>
              run(() =>
                dispatch({ type: "set_left_rail", open: !state.ui.leftRailOpen }),
              )
            }
          >
            <PanelLeft className="size-4" />
            Toggle context panel
          </CommandItem>
          <CommandItem
            onSelect={() =>
              run(() =>
                dispatch({ type: "set_right_rail", open: !state.ui.rightRailOpen }),
              )
            }
          >
            <PanelRight className="size-4" />
            Toggle inspector
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
