"use client";

import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useConsole } from "@/hooks/use-console-store";
import type { PermissionMode } from "@/lib/ws-protocol";

const PERMISSION_MODES: { value: PermissionMode; label: string; hint: string }[] = [
  { value: "default", label: "Default", hint: "Prompt for risky actions" },
  { value: "acceptEdits", label: "Accept edits", hint: "Auto-approve file edits" },
  { value: "plan", label: "Plan", hint: "Plan only, no execution" },
  { value: "bypassPermissions", label: "Bypass", hint: "Approve everything" },
];

function parseList(value: string): string[] | undefined {
  const items = value
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}

export function OptionsPanel() {
  const { state, bridge } = useConsole();
  const options = state.options;

  const [systemPrompt, setSystemPrompt] = useState(options.systemPrompt ?? "");
  const [allowed, setAllowed] = useState((options.allowedTools ?? []).join("\n"));
  const [disallowed, setDisallowed] = useState(
    (options.disallowedTools ?? []).join("\n"),
  );

  useEffect(() => {
    setSystemPrompt(options.systemPrompt ?? "");
    setAllowed((options.allowedTools ?? []).join("\n"));
    setDisallowed((options.disallowedTools ?? []).join("\n"));
  }, [options.systemPrompt, options.allowedTools, options.disallowedTools]);

  const setMode = (mode: PermissionMode) =>
    bridge.setOptions({ permissionMode: mode });

  const save = () => {
    bridge.setOptions({
      systemPrompt: systemPrompt.trim() || undefined,
      allowedTools: parseList(allowed),
      disallowedTools: parseList(disallowed),
    });
    toast.success("Agent options updated");
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <section className="space-y-3">
        <h3 className="text-sm font-medium">Permission mode</h3>
        <div className="grid grid-cols-2 gap-2">
          {PERMISSION_MODES.map((mode) => {
            const active = (options.permissionMode ?? "default") === mode.value;
            return (
              <button
                key={mode.value}
                type="button"
                onClick={() => setMode(mode.value)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  active
                    ? "border-primary/50 bg-primary/5"
                    : "hover:border-primary/40 hover:bg-accent/40"
                }`}
              >
                <p className="text-sm font-medium">{mode.label}</p>
                <p className="text-muted-foreground text-xs">{mode.hint}</p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <Label htmlFor="system-prompt" className="text-sm font-medium">
          System prompt append
        </Label>
        <Textarea
          id="system-prompt"
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
          placeholder="Additional instructions appended to the agent's system prompt…"
          className="min-h-24 text-sm"
        />
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="space-y-2">
          <Label htmlFor="allowed-tools" className="text-sm font-medium">
            Allowed tools
          </Label>
          <Textarea
            id="allowed-tools"
            value={allowed}
            onChange={(e) => setAllowed(e.target.value)}
            placeholder="One per line, e.g. Read, Edit"
            className="min-h-24 font-mono text-xs"
          />
        </section>
        <section className="space-y-2">
          <Label htmlFor="disallowed-tools" className="text-sm font-medium">
            Disallowed tools
          </Label>
          <Textarea
            id="disallowed-tools"
            value={disallowed}
            onChange={(e) => setDisallowed(e.target.value)}
            placeholder="One per line, e.g. Bash"
            className="min-h-24 font-mono text-xs"
          />
        </section>
      </div>

      <div className="flex justify-end">
        <Button onClick={save} className="gap-2">
          <Save className="size-4" />
          Save options
        </Button>
      </div>
    </div>
  );
}
