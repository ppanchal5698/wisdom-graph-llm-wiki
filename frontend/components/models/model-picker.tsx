"use client";

import { Check, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useConsole } from "@/hooks/use-console-store";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ModelPicker() {
  const { state, bridge } = useConsole();
  const models = state.models;
  const current = state.options.model ?? state.session?.model;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <span className="text-muted-foreground text-xs font-medium">
          {models.length} model{models.length === 1 ? "" : "s"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs"
          onClick={() => bridge.listModels()}
        >
          <RefreshCw className="size-3.5" />
          Refresh
        </Button>
      </div>

      {models.length === 0 ? (
        <p className="text-muted-foreground p-4 text-center text-xs">
          No local models reported by Ollama.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5 overflow-y-auto">
          {models.map((model) => {
            const active = model.name === current;
            return (
              <li key={model.name}>
                <button
                  type="button"
                  onClick={() => bridge.setOptions({ model: model.name })}
                  className={cn(
                    "hover:border-primary/40 hover:bg-accent/40 flex w-full items-center gap-2 rounded-lg border p-2.5 text-left transition-colors",
                    active && "border-primary/50 bg-primary/5",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs font-medium">
                      {model.name}
                    </p>
                    <p className="text-muted-foreground text-[10px]">
                      {model.size ?? "—"}
                      {model.modified
                        ? ` · ${formatRelativeTime(model.modified)}`
                        : ""}
                    </p>
                  </div>
                  {active && <Check className="text-primary size-4 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
